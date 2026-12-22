/* La Vitrina, the front page.

   Two choices live here, each in one plain object, and everything on the page is drawn from them:
     tray   what the visitor took from the case, for today
     box    a box or a cake for another morning
   Nothing else remembers a choice, so changing one can not leave a piece of the old one behind.

   The last two functions, startOrder and startBooking, get the finished choice. The payment step begins there.

   Order of this file
     1. small things     3. the case              5. the tray     7. today's bakes, hours
     2. bread            4. taking a piece        6. a box        8. what the page follows   9. the payment step */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const MOST_DRAWN = 16;             // more than this is said in words
  const MOST_GAPS = 6;               // on a shelf with more than is drawn, this many places can stand empty
  const STALE = 2 * 60 * 60000;      // a count older than this is not called a count any more
  const TURN = [-4, 5, 11, -7, 3, -10, 8, -2];     // how the pieces lie on the tray, in degrees
  // For showing the rare days: ?show=empty, full, counting, offline, again, problem. In a demo only.
  const show = core.shop.demo ? new URLSearchParams(location.search).get("show") : null;

  const tray = { pieces: [], pickup: "asap", code: "", giftCode: "" };          // pieces: ids, in the order they were taken
  const box = { id: "box-dozen", qty: 1, out: [], date: null, start: null };
  let stock = null;                  // { id: { left, soldOut, nextAt, countedAt } } once it was counted
  let isBare = false;                // every shelf is empty
  let fresh = "";                    // the bake that has just landed

  // ---------------------------------------------------------------- 1. small things

  const byId = function (id) { return document.getElementById(id); };
  const all = function (query, from) { return Array.from((from || document).querySelectorAll(query)); };
  const quiet = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wide = window.matchMedia("(min-width: 1200px)");

  /* An element with its words. Words only ever go on the page as text. */
  function make(tag, look, words) {
    const node = document.createElement(tag);
    if (look) node.className = look;
    if (words !== undefined && words !== null) node.textContent = words;
    return node;
  }

  function button(look, words, press) {
    const node = make("button", look, words);
    node.type = "button";
    node.addEventListener("click", press);
    return node;
  }

  const money = function (cents) { return core.moneyExact(cents); };
  const itemOf = function (id) { return core.shop.items.find(function (item) { return item.id === id; }); };
  const serviceOf = function (id) { return core.shop.services.find(function (service) { return service.id === id; }); };
  const some = function (n, item) { return n + " " + (n === 1 ? item.one : item.many); };
  const lower = function (words) { return words.charAt(0).toLowerCase() + words.slice(1); };
  const listed = function (names) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]; };

  /* "3:00", the way a time is said at the counter. The morning says AM only where it could be mistaken. */
  function clock(ms, full) {
    const words = core.time.label(ms, "time");
    return full ? words.replace(":00", "") : words.replace(/ [AP]M$/, "");
  }

  function minutesOf(time) {
    const parts = time.split(":").map(Number);
    return parts[0] * 60 + parts[1];
  }

  let saying = 0;
  function say(words) {              // one sentence for a screen reader, the last one when several come at once
    clearTimeout(saying);
    saying = setTimeout(function () { byId("say").textContent = words; }, 250);
  }

  // ---------------------------------------------------------------- 2. bread

  const FACES = [0, 3, 1, 4, 2, 5];  // the order of the six drawings of a kind, so that no two neighbours match
  const SVG = "http://www.w3.org/2000/svg";

  function face(n) { return FACES[(n + Math.floor(n / 6) * 2) % 6]; }

  function piece(item, n) {
    const node = make("i", "pc");
    node.style.setProperty("--k", item.drawing);
    node.style.setProperty("--v", face(n));
    const flat = document.createElementNS(SVG, "svg");
    const use = document.createElementNS(SVG, "use");
    use.setAttribute("href", "#b" + item.drawing);
    flat.setAttribute("viewBox", "0 0 100 100");
    flat.append(use);
    node.append(flat);
    return node;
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
    shelf.append(tag, what, make("div", "bread"), make("span", "steel"));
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

    // the bread: one for one, up to sixteen
    bread.hidden = isGone;
    if (!isGone) {
      let full = 3, gaps = 0;                       // closed, or made to order: a sample, and no count
      if (!closed && left !== null) {
        gaps = left + mine > MOST_DRAWN ? Math.min(mine, Math.max(MOST_GAPS, MOST_DRAWN - left)) : mine;
        full = Math.min(MOST_DRAWN - gaps, left);
      }
      const cells = [];
      for (let i = 0; i < full; i += 1) cells.push(piece(item, i));
      for (let i = 0; i < gaps; i += 1) cells.push(make("span", "gap"));
      bread.replaceChildren.apply(bread, cells);
    }

    // the buttons
    const free = room(item.id);
    let take = at("take");
    if (free > 0 && !isOffline()) {
      if (!take) {
        take = button("take", null, function () { takeFrom(item.id, 1); });
        shelf.prepend(take);
      }
      take.setAttribute("aria-label", "Take one " + item.one + ", " + money(priceNow(item)) + ", " + words);
    } else if (take) {
      const had = document.activeElement === take;
      take.remove();
      if (had) { const back = shelf.querySelector(".back"); if (back) back.focus(); }
    }
    let extras = at("extras");
    const bag = item.byTheBag && free >= item.byTheBag && !isOffline();
    if (bag || mine) {
      if (!extras) { extras = make("div", "extras"); shelf.insertBefore(extras, at("steel")); }
      keep(extras, "six", bag, function () {
        return button("link six", "Take " + item.byTheBag, function () { takeFrom(item.id, item.byTheBag); });
      });
      keep(extras, "back", mine > 0, function () { return button("link back", "Put one back", function () { putBack(item.id); }); });
      all("button", extras).forEach(function (one) { one.setAttribute("aria-label", one.textContent + ", " + item.many); });
      const over = bread.children.length % columns();
      extras.classList.toggle("tuck", !bag && over > 0 && columns() - over > 2);
    } else if (extras) extras.remove();
  }

  /* How many pieces stand in a row. style.css decides, by the width of the page. */
  function columns() { return Number(getComputedStyle(document.documentElement).getPropertyValue("--cols")) || 8; }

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
    shelf.insertBefore(out, shelf.querySelector(".steel"));
    if (!sellsToday(item)) return;
    const ask = button("link", "Email me when they're out", function () {
      const form = make("form"), field = make("p", "field"), label = make("label", "", "Your email"), input = make("input");
      const problem = make("p", "problem");
      problem.hidden = true;
      problem.setAttribute("role", "alert");
      form.noValidate = true;
      input.type = "email";
      input.id = "tell-" + item.id;
      input.autocomplete = "email";
      input.enterKeyHint = "send";
      label.htmlFor = input.id;
      field.append(label, input);
      const send = make("button", "link", "Send");
      form.append(field, send);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        problem.hidden = true;
        input.removeAttribute("aria-invalid");
        if (!isEmail(input.value)) return refuse("Check the email address. It needs an @ and a dot.");
        send.textContent = "One moment";
        const answer = await core.stockWait(item.id, { email: input.value.trim() });
        send.textContent = "Send";
        if (!answer.ok) return refuse(answer.error.message);
        const done = make("p", "", "We'll email you once, when the " + item.many + " are out.");
        done.tabIndex = -1;
        done.style.padding = "4px 0 6px";
        form.replaceWith(done);
        problem.remove();
        done.focus({ preventScroll: true });
      });
      function refuse(words) {
        problem.textContent = words;
        problem.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.focus();
      }
      ask.remove();
      out.append(form, problem);
      input.focus();
    });
    ask.setAttribute("aria-label", "Email me when the " + item.many + " are out");
    row.append(ask);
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
      line.append("We're closed until " + (isTomorrow ? when : at) + ". You can order a box for another morning. ", pick);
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
      line.textContent = "Last counted at " + clock(counted) + ". Call if you're coming for one thing.";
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

  /* The choice changes at once. The flight is only on top of it, and can be cut short at any moment. */
  function takeFrom(id, howMany) {
    const item = itemOf(id);
    const limit = core.shop.order.maxQty;
    if (tray.pieces.length + howMany > limit) {
      note("That's more than one bag can hold. For over " + limit + " pieces, order boxes for another morning.", "Pick a morning", function () {
        closeTray();
        byId("morning").scrollIntoView();
      });
      return;
    }
    if (room(id) < howMany) return;
    const shelf = byId("s-" + id);
    const lying = all(".bread .pc", shelf);
    const from = lying.slice(room(id) === Infinity ? -1 : -Math.min(howMany, 3)).reverse().map(function (node) { return node.getBoundingClientRect(); });
    for (let i = 0; i < howMany; i += 1) tray.pieces.push(id);
    note("");
    paintShelf(item);
    paintTray();
    const landed = landing().slice(-Math.min(howMany, 3));
    from.forEach(function (box, i) { fly(item, tray.pieces.length - 1 - i, box, landed[landed.length - 1 - i] || byId("strip-words"), i * 45); });
    const now = countWords(item, room(id) === Infinity ? null : room(id), 0);
    say("Took " + (howMany === 1 ? "one " + item.one : some(howMany, item)) + ". " + (now === "All day" ? "" : (now || "None left") + ". ") + "Tray: " + pieces(tray.pieces.length) + ", " + money(total()) + ".");
  }

  function putBack(id) {
    const at = tray.pieces.lastIndexOf(id);
    if (at < 0) return;
    const item = itemOf(id);
    const on = landing()[at];
    const from = on ? on.getBoundingClientRect() : null;
    tray.pieces.splice(at, 1);
    note("");
    paintShelf(item);
    paintTray();
    const home = all(".bread .pc", byId("s-" + id)).pop();
    if (from && home && !byId("sheet").open) fly(item, at, from, home, 0);
    say("Put one " + item.one + " back. Tray: " + pieces(tray.pieces.length) + ", " + money(total()) + ".");
  }

  /* The pieces as they lie on the tray that is in sight now. */
  function landing() { return all(".pc", byId(wide.matches || byId("sheet").open ? "on-tray" : "strip-pieces")); }

  function fly(item, n, from, target, wait) {
    if (quiet.matches || !target || !document.body.animate || !from.width || byId("sheet").open) return;
    if (from.bottom < 0 || from.top > window.innerHeight) return;
    while (flying.length > 2) flying[0]();
    const to = target.getBoundingClientRect();
    if (!to.width || to.bottom < 0 || to.top > window.innerHeight) return;
    const body = piece(item, n);
    const size = from.width;
    const isPiece = target.classList.contains("pc");
    const goal = isPiece ? to.width : 30;
    const x = to.left + to.width / 2 - from.left - from.width / 2;
    const y = to.top + to.height / 2 - from.top - from.height / 2;
    body.classList.add("fly");
    body.style.cssText += ";width:" + size + "px;left:" + from.left + "px;top:" + (from.top + from.height / 2 - size / 2) + "px";
    document.body.append(body);
    if (isPiece) target.classList.add("landing");
    const lift = "translate(" + x * .05 + "px," + (y * .02 - 24) + "px) rotate(5deg) scale(1.1)";
    const move = body.animate([
      { transform: "none", easing: "cubic-bezier(.3, 0, .6, 1)" },
      { transform: lift, offset: .3, easing: "cubic-bezier(.45, 0, .3, 1)" },
      { transform: "translate(" + x + "px," + y + "px) rotate(12deg) scale(" + goal / size + ")", opacity: isPiece ? 1 : 0 }
    ], { duration: 260, delay: wait, fill: "both" });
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

  function pieces(n) { return n + (n === 1 ? " piece" : " pieces"); }

  function request() {
    const asked = { kind: "order", lines: lines() };
    if (tray.code) asked.code = tray.code;
    if (tray.giftCode) asked.giftCode = tray.giftCode;
    return asked;
  }

  function quoteNow() {
    if (!tray.pieces.length) return null;
    const asked = request();
    delete asked.giftCode;
    const quote = core.local.quote(asked);
    if (quote.ok) return quote;
    delete asked.code;                          // a code that no longer fits must not take the total away
    return core.local.quote(asked);
  }

  function total() {
    const quote = quoteNow();
    return quote && quote.ok ? quote.dueNowCents : 0;
  }

  function lay(place, ids) {
    const have = all(".pc", place);
    const same = have.length <= ids.length && have.every(function (node, i) { return node.dataset.id === ids[i]; });
    if (!same) place.replaceChildren();
    ids.slice(same ? have.length : 0).forEach(function (id, i) {
      const n = (same ? have.length : 0) + i;
      const node = piece(itemOf(id), n);
      node.dataset.id = id;
      node.style.setProperty("--lie", TURN[n % TURN.length] + "deg");
      place.append(node);
    });
  }

  function paintTray() {
    landAll();
    const n = tray.pieces.length;
    const quote = quoteNow();
    const strip = byId("strip");
    const words = byId("strip-words");
    if (stock) core.remember("tray", tray.pieces);         // not before the last visit's tray is back

    // closed: the strip along the bottom of a phone
    const more = strip.querySelector(".rest");
    if (more) more.remove();
    lay(byId("strip-pieces"), tray.pieces.slice(0, 5));
    byId("strip-pieces").classList.toggle("crowd", n > 5);
    if (n > 5) byId("strip-pieces").append(make("span", "rest", "+" + (n - 5)));
    strip.classList.toggle("is-empty", !n);
    words.replaceChildren();
    if (isOffline()) words.textContent = "You're offline. You can't order yet.";
    else if (!n) words.textContent = isBare ? "Nothing to take right now." : isOpen() ? "Your tray is empty. Tap a shelf." : "The case opens at " + clock(core.open().next, true) + ".";
    else words.append(make("b", "", money(quote.dueNowCents)), "Pay for " + n);
    strip.setAttribute("aria-label", n ? "Your tray: " + pieces(n) + ", " + money(quote.dueNowCents) + ". Open it to pay" : words.textContent);

    // open: the sheet, or the side of a wide page
    const big = byId("on-tray");
    big.style.setProperty("--size", wide.matches ? (n <= 9 ? "88px" : n <= 16 ? "72px" : "56px") : n <= 12 ? "72px" : "56px");
    lay(big, tray.pieces);
    byId("tray").classList.toggle("has-bread", n > 0);
    byId("tray-none").hidden = n > 0;
    byId("tray-none").textContent = isBare ? "Nothing to take right now." : isOpen() ? "Your tray is empty. Tap a shelf." : "We're closed. The case opens at " + clock(core.open().next, true) + ".";
    byId("tray-form").hidden = n === 0;
    if (n) { paintLines(quote); paintSums(quote); }
    if (wide.matches || byId("sheet").open) refreshTimes();
    if (wide.matches && n) byId("tray").style.setProperty("--deep", big.offsetTop + big.offsetHeight + "px");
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
    const have = taken(id);
    const goal = Number.isFinite(wanted) ? Math.max(0, Math.min(Math.round(wanted), have + room(id))) : have;
    if (goal < wanted) say("There are no more than " + goal + ".");
    if (goal > have) { takeFrom(id, goal - have); paintLines(quoteNow()); return; }
    const row = all("#tray-lines li").find(function (one) { return one.dataset.id === id; });
    const next = row && (row.nextElementSibling || row.previousElementSibling);
    for (let i = goal; i < have; i += 1) tray.pieces.splice(tray.pieces.lastIndexOf(id), 1);
    paintShelf(itemOf(id));
    paintTray();
    if (goal === 0) (next && next.isConnected ? next.querySelector("input") : byId("tray")).focus({ preventScroll: true });
  }

  function paintSums(quote) {
    const sums = byId("tray-sums");
    const rows = [];
    const row = function (name, cents, look) { rows.push(make("dt", look, name), make("dd", look, cents < 0 ? "\u2212" + money(-cents) : money(cents))); };
    if (quote.discountCents || quote.taxCents || tray.giftCode) row(pieces(tray.pieces.length), quote.subtotalCents);
    quote.discounts.forEach(function (one) { row(one.kind === "code" ? tray.code.toUpperCase() : one.label, -one.cents); });
    if (quote.taxCents) row("Tax", quote.taxCents);
    if (tray.gift) row("Gift card", -Math.min(tray.gift, quote.totalCents));
    const due = Math.max(0, quote.dueNowCents - (tray.gift || 0));
    row("Total", due, "whole");
    sums.replaceChildren.apply(sums, rows);
    paintPay();
    byId("tray-pay").textContent = isOffline() ? "You can't order while offline" : due ? "Continue to payment, " + money(due) : "Place the order";
    const deal = quote.discounts.find(function (one) { return one.kind === "deal"; });
    if (tray.code && deal && !quote.discountCode) byId("code-note").textContent = deal.label + " is the better deal, so we used that.";
  }

  /* When it can be picked up. The answer is only used when the tray is still the same. */
  let timesFor = "";
  let isTooLate = false;

  function paintPay() { rest(byId("tray-pay"), isTooLate || isOffline()); }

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
      problem("tray", answer.error.code === "closed" ? "It's too late to order for today. You can still come in until we close, or order a box for another morning." : answer.error.message);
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
      else { tray.pickup = "asap"; paintPickup(); }
    }
  }

  function paintPickup() {
    const isLater = tray.pickup !== "asap";
    all("input[name=pickup]").forEach(function (one) { one.checked = (one.value === "later") === isLater; });
    byId("later-field").hidden = !isLater;
  }

  /* A code or a gift card in one field. The shop knows which it is. */
  async function applyCode() {
    const typed = byId("tray-code").value.trim();
    const words = byId("code-note");
    tray.code = tray.giftCode = "";
    tray.gift = 0;
    words.textContent = "";
    paintTray();
    if (!typed) return;
    const press = byId("use-code");
    press.textContent = "One moment";
    const asked = Object.assign(request(), { code: typed });
    const answer = await core.quote(asked);
    let gift = null;
    if (!answer.ok && answer.error.code === "code_invalid") gift = await core.gift.check(typed);
    press.textContent = "Use it";
    if (byId("tray-code").value.trim() !== typed) return;
    if (answer.ok) { tray.code = typed; words.textContent = answer.discountCode ? "Your code is used." : ""; }
    else if (gift && gift.ok) { tray.giftCode = typed; tray.gift = gift.balanceCents || 0; words.textContent = money(tray.gift) + " on this gift card."; }
    else words.textContent = answer.error.code === "code_invalid" ? "We don't know that code. Check the letters, or leave it out." : answer.error.message;
    paintTray();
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

  const phone = function () { return core.shop.phoneLabel.replace(" ", "\u00a0"); };

  function problem(where, words) {
    const node = byId(where + "-problem");
    node.textContent = words;
    node.hidden = !words;
  }

  // ---- the sheet on a phone

  function placeTray() {
    const isWide = wide.matches;
    const sheet = byId("sheet");
    if (isWide && sheet.open) closeTray();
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
    byId("tray").focus({ preventScroll: true });
    if (!quiet.matches) sheet.animate([{ transform: "translateY(60%)" }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, .7, .2, 1)" });
    refreshTimes();
  }

  function closeTray() {
    if (byId("sheet").open) history.back();      // the same way out as the phone's own Back button
  }

  window.addEventListener("popstate", function () {
    const sheet = byId("sheet");
    if (!sheet.open) return;
    sheet.close();
    note("");
    byId("strip").focus({ preventScroll: true });
  });

  const isEmail = function (text) { return /^\S+@\S+\.\S{2,}$/.test(text.trim()); };

  /* Marks the first empty or wrong field, says why under it, and puts the keyboard there. */
  function checkFields(fields) {
    let first = null;
    fields.forEach(function (one) {
      const input = byId(one[0]);
      const old = input.parentNode.querySelector(".wrong");
      if (old) old.remove();
      input.removeAttribute("aria-invalid");
      if (one[1](input.value)) return;
      const words = make("span", "wrong", one[2]);
      words.id = one[0] + "-wrong";
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", words.id);
      input.after(words);
      first = first || input;
    });
    if (first) first.focus();
    return !first;
  }

  const hasName = function (text) { return text.trim().length > 0; };

  function sendTray(event) {
    event.preventDefault();
    if (byId("tray-pay").getAttribute("aria-disabled") === "true" || isOffline()) return;
    if (!checkFields([
      ["tray-name", hasName, "We write it on the bag. A first name is enough."],
      ["tray-email", isEmail, "We need an email for the receipt, like maria@example.com."]
    ])) return;
    const quote = quoteNow();
    startOrder({
      lines: lines(), pickup: tray.pickup, code: tray.code || null, giftCode: tray.giftCode || null,
      client: { name: byId("tray-name").value.trim(), email: byId("tray-email").value.trim() },
      remember: byId("tray-remember").checked, expectCents: Math.max(0, quote.dueNowCents - (tray.gift || 0))
    });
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
      paintCase();
      paintTray();
      openTray();
      if (gone.length) note(gone.join(" "));
    });
    place.replaceChildren(make("p", "", "Last time: " + words.join(", ") + "."), again);
    place.hidden = false;
  }

  // ---------------------------------------------------------------- 6. a box for another morning

  const PLACES = [0, 5, 6, 3, 9, 1, 4, 10, 2, 11, 0, 6];        // the picture of a dozen, by drawing
  const WITHOUT = { "no-lard": [5, 10], "no-chocolate": [1, 10], "no-nuts": [] };

  function boxLines() {
    const line = { id: box.id, qty: box.qty };
    if (box.id === "box-dozen" && box.out.length) line.options = box.out.slice();
    return [line];
  }

  function paintCarton() {
    const place = byId("carton");
    const base = make("div", "base");
    const drawn = function (k, i) { return piece({ drawing: k }, i + (i > 5 ? 1 : 0)); };
    if (box.id === "box-dozen") {
      const no = box.out.reduce(function (every, id) { return every.concat(WITHOUT[id] || []); }, []);
      const yes = PLACES.filter(function (k) { return !no.includes(k); });
      PLACES.forEach(function (k, i) { base.append(drawn(no.includes(k) ? yes[(i * 2 + 1) % yes.length] : k, i)); });
    } else if (box.id === "box-bolillos") {
      base.classList.add("dense");
      for (let i = 0; i < 24; i += 1) base.append(drawn(7, i));
    } else {
      base.classList.add("cake");
      base.append(cake(byId("writing").value.trim()));
    }
    place.replaceChildren(make("div", "lid"), base);
  }

  /* The quarter sheet: cream, a piped edge, cinnamon, and the words as they are typed. */
  function cake(words) {
    const draw = function (tag, more) {
      const node = document.createElementNS(SVG, tag);
      Object.keys(more).forEach(function (name) { node.setAttribute(name, more[name]); });
      return node;
    };
    const svg = draw("svg", { viewBox: "0 0 360 250" });
    svg.append(draw("rect", { x: 4, y: 12, width: 352, height: 236, fill: "#D9A95E" }), draw("rect", { x: 4, y: 4, width: 352, height: 232, fill: "#FCF3E5" }));
    for (let i = 0; i < 70; i += 1) {                    // cinnamon, thicker toward the middle
      const a = i * 2.4, r = Math.sqrt(i / 70) * 98;
      svg.append(draw("circle", { cx: 180 + Math.cos(a) * r * 1.35, cy: 120 + Math.sin(a) * r * .8, r: 1 + (i * 7 % 5) * .32, fill: "#C99A72", opacity: words ? .35 : .8 }));
    }
    const dot = function (x, y) {
      svg.append(draw("circle", { cx: x + 1, cy: y + 3, r: 9, fill: "#D8C0A4" }), draw("circle", { cx: x, cy: y, r: 9, fill: "#FFFEFB" }),
        draw("path", { d: "M" + (x - 5) + " " + (y + 1) + "a5 5 0 0 0 10-1a3.4 3.4 0 0 0-6.6-.6", fill: "none", stroke: "#DCC8B0", "stroke-width": 1.5 }));
    };
    for (let i = 0; i <= 22; i += 1) { dot(15 + i * 15, 16); }
    for (let i = 1; i <= 13; i += 1) { dot(15, 16 + i * 14.9); dot(345, 16 + i * 14.9); }
    for (let i = 0; i <= 22; i += 1) { dot(15 + i * 15, 224); }
    if (words) {
      const rows = [];
      words.split(/\s+/).forEach(function (word) {
        const at = rows.length - 1;
        if (at >= 0 && (rows[at] + " " + word).length <= 15) rows[at] += " " + word; else rows.push(word);
      });
      const most = Math.max.apply(null, rows.map(function (row) { return row.length; }));
      const size = Math.min(44, 520 / most, 150 / rows.length);
      rows.forEach(function (row, i) {
        const text = draw("text", { x: 180, y: 120 + size * .34 + (i - (rows.length - 1) / 2) * size * 1.05, "text-anchor": "middle" });
        text.style.fontSize = size + "px";
        text.textContent = row;
        svg.append(text);
      });
    }
    return svg;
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
    const quote = core.local.quote({ kind: "booking", lines: boxLines(), slot: box.start ? { start: box.start } : undefined });
    const pay = byId("box-pay"), terms = byId("box-terms");
    terms.replaceChildren();
    if (!quote.ok) { pay.textContent = "Continue to payment"; return; }
    const words = quote.policy.sentences;
    pay.textContent = "Continue to payment, " + core.money(quote.dueNowCents);
    if (box.start) {
      const when = core.time.label(box.start, "full");
      terms.append(make("p", "", (box.qty > 1 ? box.qty + " x " : "") + serviceOf(box.id).name + ", " + when + "."));
      [words.now, words.later, words.cancel].filter(Boolean).forEach(function (one) { terms.append(make("p", "", one)); });
    } else terms.append(make("p", "", words.now + " Pick a morning and we'll show until when you can cancel."));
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
    if (box.date && !(chosen && chosen.open)) { box.date = box.start = null; }
    paintDays(days);
    paintRule(days.find(function (day) { return day.open; }));
    byId("day-note").replaceChildren();
    if (!days.some(function (day) { return day.open; })) byId("day-note").append("Every morning is full for the next 30 days. Call ", make("span", "phone", core.shop.phoneLabel), " and we'll see what we can do.");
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
    if (!slots.some(function (slot) { return slot.start === box.start; })) box.start = null;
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
    Object.assign(box, change);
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
    if (!checkFields([
      ["box-name", hasName, "We need a name for the order."],
      ["box-email", isEmail, "We need an email for the receipt, like maria@example.com."]
    ])) return;
    if (!byId("box-agree").checked) { problem("box", "Read when you can cancel, and tick the box."); byId("box-agree").focus(); return; }
    const answers = { "name-on-box": byId("box-name").value.trim() };
    if (box.id === "cake-tres-leches" && byId("writing").value.trim()) answers.writing = byId("writing").value.trim();
    const quote = core.local.quote({ kind: "booking", lines: boxLines(), slot: { start: box.start } });
    startBooking({
      lines: boxLines(), slot: { start: box.start }, answers: answers, agreed: true, expectCents: quote.dueNowCents,
      client: { name: byId("box-name").value.trim(), email: byId("box-email").value.trim() }
    });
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

  // ---------------------------------------------------------------- 8. what the page follows

  function readStock(answer) {
    const next = {};
    core.shop.items.forEach(function (item) {
      const row = answer.stock[item.id] || {};
      const isCounted = typeof row.left === "number" || row.soldOut;
      next[item.id] = { left: isCounted ? row.left || 0 : null, soldOut: row.soldOut === true, nextAt: row.nextAt || null, countedAt: row.countedAt || null };
      if (show === "empty" && isCounted) Object.assign(next[item.id], { left: 0, soldOut: true });
    });
    return next;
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
      if (before && (stock[item.id].left || 0) >= (before[item.id].left || 0) + 4) landed.push(item);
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

  /* Name and email, only for someone who asked to be remembered. Once it is paid, the payment step keeps them:
     core.remember("contact", { name, email }, { personal: true }), and the order as "lastOrder" { lines }. */
  function restoreContact() {
    const known = core.recall("contact");
    if (!known) return;
    ["tray", "box"].forEach(function (form) {
      byId(form + "-name").value = known.name || "";
      byId(form + "-email").value = known.email || "";
    });
    byId("tray-remember").checked = true;
  }

  function restore() {
    const saved = core.recall("tray");
    if (!Array.isArray(saved) || !isOpen()) return;
    saved.forEach(function (id) { if (itemOf(id) && room(id) > 0 && tray.pieces.length < core.shop.order.maxQty) tray.pieces.push(id); });
  }

  // first, everything shop.js already knows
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

  // then, what is in the case
  core.ready().then(async function () {
    const answer = await core.catalog();
    if (answer.ok && show !== "counting") stock = readStock(answer);
    if (stock) restore();
    paintCase();
    paintTray();
    paintAgain();
    refreshDays();
    refreshTimes();
    if (show === "problem") note("Someone took the last two cuernitos while you were choosing. We took them off your tray.");
    window.Pan.light(function (address) {
      document.documentElement.style.setProperty("--bread", "url(" + address + ")");
      document.documentElement.classList.add("lit");
    });
  }).catch(function (error) {
    byId("count").textContent = "We couldn't get today's count. Call " + phone() + " and we'll tell you what's in the case.";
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
    if (!wasOpen) tray.pieces = [];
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
    if (tray.pieces.length && !isOffline()) openTray();
    else byId("case").scrollIntoView();
  });
  byId("tray-close").addEventListener("click", closeTray);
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
  byId("use-code").addEventListener("click", applyCode);
  byId("have-code").addEventListener("click", function () {
    byId("have-code").hidden = true;
    byId("code").hidden = false;
    byId("tray-code").focus();
  });
  byId("tray-code").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); applyCode(); } });

  all("input[name=box]").forEach(function (one) { one.addEventListener("change", function () { setBox({ id: one.value, out: [], qty: 1 }); }); });
  all("input[name=out]").forEach(function (one) {
    one.addEventListener("change", function () { setBox({ out: all("input[name=out]:checked").map(function (tick) { return tick.value; }) }); });
  });
  byId("fewer").addEventListener("click", function () { setBox({ qty: box.qty - 1 }); });
  byId("more").addEventListener("click", function () { setBox({ qty: box.qty + 1 }); });
  byId("many").addEventListener("change", function () { setBox({ qty: Math.round(Number(byId("many").value)) || 1 }); });
  byId("writing").addEventListener("input", paintCarton);
  byId("box-form").addEventListener("submit", sendBox);

  // ---------------------------------------------------------------- 9. the payment step

  /* choice: { lines, pickup: "asap" or ms, code, giftCode, client: { name, email }, remember, expectCents } */
  async function startOrder(choice) {
    problem("tray", notYet());
    return choice;
  }

  /* choice: { lines, slot: { start }, answers, agreed, client: { name, email }, expectCents } */
  async function startBooking(choice) {
    problem("box", notYet());
    return choice;
  }

  function notYet() { return "Paying online isn't switched on yet. Call " + phone() + " and we'll set it aside."; }
})();
