/* The page: the board, the order you build from it, and when it will be ready.

   Everything the customer chose is in one object, `choice`. What the counter says is in `counter`. paint() draws the
   page from those two and from nothing else, so an answer to an earlier choice has nowhere to stay.

     1. small things     2. what we know     3. the wall     4. the board     5. the order     6. choosing
     7. your usual       8. the page around it               9. paying, and what comes after

   ticket.js is the other half: your number, once it is paid. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit, Line = window.Line;
  const { make, put, press, isEmail } = window.Bits;
  const { DAYS, plain, dollars, clock, dayOf, isToday, minutes: minutesWords } = window.Bits.words(core);
  const $ = function (id) { return document.getElementById(id); };
  const wide = window.matchMedia("(min-width: 1000px)");

  const choice = {
    taken: false,             // the tab is off the machine
    lines: [],                // { key, id, qty, variants, options }
    pickup: "asap",           // or a time in milliseconds
    name: "", email: "", phone: "", remember: false,
    tip: 0,                   // a percent, or "other" with otherCents
    otherCents: 0,
    code: null                // { kind: "gift" | "code", value }
  };
  const counter = { line: null, stock: {}, sign: null, mine: null, checked: null, trouble: null, refused: null, isOffline: !navigator.onLine };
  let editing = null;         // { key, all, piece, more }: the line whose changes are open
  let undo = null;            // the last thing taken off
  let lastKey = 0;
  const AWAY = "now-serving:away";      // a ticket that is over and was put away: a reload leaves it there
  let sending = false;        // the order is on its way to the counter
  let paying = null;          // the payment step, while it is open
  let front = "ticket";       // on a wide screen the wall has room for one: "ticket" or "order"
  const ticket = window.Ticket.make(core, $("ticket"), function (isNews) { paint(); if (isNews) say($("says").textContent); });

  // ---------------------------------------------------------------- 1. small things

  function icon(d) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", "0 0 18 18");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  }
  const CHECK = "M2.5 9.5 7 14 15.5 4.5", MINUS = "M2 9h14", PLUS = "M2 9h14M9 2v14";

  const spoken = function (cents) { return Math.floor(cents / 100) + " dollars" + (cents % 100 ? " " + String(cents % 100).padStart(2, "0") : ""); };
  const rangesWords = function (ranges) { return ranges.length ? ranges.map(function (r) { return minutesWords(r[0]) + " to " + minutesWords(r[1]); }).join(", ") : "Closed"; };
  const pieces = function () { return choice.lines.reduce(function (n, line) { return n + line.qty; }, 0); };
  const itemOf = function (id) { return core.shop.items.find(function (item) { return item.id === id; }); };
  const optionOf = function (id) { return core.shop.options.find(function (option) { return option.id === id; }); };

  function say(words) {
    const node = $("say");
    node.textContent = "";
    window.setTimeout(function () { node.textContent = words; }, 60);
  }

  // ---------------------------------------------------------------- 2. what we know

  /* The choices of an item, with the price of each: small and large, or one price. */
  function pricesOf(item) {
    const variant = (item.variants || []).length ? core.shop.variants.find(function (v) { return v.id === item.variants[0]; }) : null;
    if (!variant) return [{ id: "", name: "Add", cents: item.priceCents }];
    return variant.choices.map(function (c) {
      const own = item.variantAdds && item.variantAdds[c.id];
      return { id: c.id, name: c.name, cents: item.priceCents + (own && typeof own.addCents === "number" ? own.addCents : c.addCents) };
    });
  }
  function nameOf(line) {
    const item = itemOf(line.id), pick = pricesOf(item).find(function (p) { return p.id && p.id === line.variants[item.variants[0]]; });
    return item.name + (pick ? ", " + pick.name.toLowerCase() : "");
  }

  /* What the core is asked. The page's own keys stay here. */
  const forCore = function (lines) { return lines.map(function (l) { return { id: l.id, qty: l.qty, variants: l.variants, options: l.options }; }); };
  function request() {
    const ask = { kind: "order", lines: forCore(choice.lines) };
    if (choice.tip === "other") ask.tipCents = choice.otherCents; else if (choice.tip) ask.tipPercent = choice.tip;
    if (choice.code) ask[choice.code.kind === "gift" ? "giftCode" : "code"] = choice.code.value;
    return ask;
  }

  /* The total, at once. A code or a gift card is only known to the counter, so then its answer counts, but only if
     it was given for exactly what is in the order now. */
  function total() {
    if (!choice.lines.length) return null;
    const ask = request(), text = JSON.stringify(ask);
    if (counter.checked && counter.checked.text === text) return counter.checked.quote;
    const quick = core.local.quote(ask);
    if (quick.ok || !choice.code) return quick;
    delete ask.code; delete ask.giftCode;
    return core.local.quote(ask);
  }

  /* When it is ready: one question for the wall (one small thing, ordered now) and one for this order. */
  let asked = 0;
  async function refresh() {
    const mine = ++asked, lines = forCore(choice.lines), ask = choice.lines.length ? request() : null;
    const probe = core.shop.items.find(function (i) { return !i.pool && !i.days && !i.prepMinutes && i.stock === null; }) || core.shop.items[0];
    const one = { id: probe.id, qty: 1, variants: {}, options: [] };
    if (probe.variants && probe.variants.length) one.variants[probe.variants[0]] = pricesOf(probe)[0].id;
    const all = await Promise.all([core.catalog(), core.pickup({ lines: [one] }), lines.length ? core.pickup({ lines: lines }) : null, core.line(),
      ask && (ask.code || ask.giftCode) ? core.quote(ask) : null]);
    if (mine !== asked) return;                              // something changed while we waited. The newer question has its own answer
    const open = all[0].ok ? all[0] : null;
    counter.trouble = open ? null : all[0].error;
    if (open) { counter.stock = open.stock || {}; counter.line = all[3] && all[3].ok !== false ? all[3] : open.line; }
    counter.sign = read(all[1]);
    // While you pay, the order you pay for already has its place. Asked again, it would stand behind itself.
    if (!paying) counter.mine = all[2] ? read(all[2]) : counter.sign;
    if (all[4] && all[4].ok) counter.checked = { text: JSON.stringify(ask), quote: all[4] };
    if (!paying && !sending && counter.mine && counter.mine.mode === "short") takeOff(counter.mine.items);
    settle();
    paint();
  }

  /* One answer about time, in the few shapes the page can show. */
  function read(r) {
    if (r.ok) return { mode: "now", at: r.readyAt, slots: r.slots };
    const e = r.error, slots = e.slots || [];
    if (e.code === "paused") return { mode: "paused", until: e.until || null, slots: slots };
    if (e.code === "sold_out") return { mode: "short", items: e.items || [], message: e.message, slots: slots };
    if (slots.length) return { mode: "ahead", at: slots[0].start, slots: slots, isFull: e.code === "slot_taken" };
    return { mode: e.code === "server" ? "down" : "shut", message: e.message, slots: slots };
  }

  /* A time that is gone is not kept. */
  function settle() {
    if (paying || sending || choice.pickup === "asap" || !counter.mine || counter.mine.mode === "down") return;
    if (counter.mine.slots.some(function (s) { return s.start === choice.pickup; })) return;
    if (counter.mine.mode === "short") return;
    const old = choice.pickup;
    choice.pickup = "asap";
    counter.moved = clock(old) + " just filled up, so we moved you to the next time there is.";
  }

  /* When this order is ready, or null while nobody can say. */
  function readyAt() {
    if (choice.pickup !== "asap") return choice.pickup;
    return counter.mine && counter.mine.at ? counter.mine.at : null;
  }
  const isAhead = function (ms) { return ms !== null && !isToday(ms); };
  const serviceDay = function () { const at = readyAt(); return at ? core.time.parts(at) : core.time.parts(core.time.now()); };

  const leftOf = function (id) { const row = counter.stock[id]; return !row ? null : row.soldOut ? 0 : typeof row.left === "number" ? row.left : null; };
  function rollsLeft() {
    const one = core.shop.items.find(function (i) { return i.pool === "rolls"; });
    return one ? leftOf(one.id) : null;
  }

  // ---------------------------------------------------------------- 3. the wall

  /* The ticket and the order share the wall on a wide screen. On a phone the order has its own strip and sheet. */
  const atTicket = function () { return ticket.on && (!wide.matches || !choice.taken || front === "ticket"); };

  let heardAt = 0;
  function paintWall() {
    const sign = counter.sign, line = counter.line || {}, open = core.open(), isTicket = atTicket();
    $("wall").classList.toggle("busy", choice.taken && !isTicket);
    $("wall").classList.toggle("mine", isTicket);
    $("more").hidden = !isTicket;
    $("ticket").classList.toggle("away", !isTicket);
    $("back-to").hidden = !(ticket.on && !isTicket) && !(isTicket && wide.matches && choice.taken);
    put($("back-to"), isTicket ? "Go back to the order you started" : ticket.number ? "Your number " + ticket.number + " is still in the line" : "Your last order");
    const isDown = counter.trouble || (sign && (sign.mode === "down" || sign.mode === "shut"));
    if (isDown && !isTicket) return paintDown(sign);
    if (!isTicket && !sign) return;
    const day = sign && sign.mode === "ahead" ? sign.at : null;
    paintSign(day, line, open, isTicket, !!isDown || (isTicket && !sign && !line.next));
    if (isTicket) return paintTicket();
    const isClosed = !open.open;

    let sentence, button = "Order for pickup", href = "#menu";
    if (sign.mode === "paused") {
      sentence = "Online orders are paused" + (sign.until ? " until " + clock(sign.until) : "") + "." + (line.reason ? " " + line.reason : "");
      button = "Call the counter"; href = "tel:" + core.shop.phone;
    } else if (day === null) sentence = "Order now and you’re number " + line.next + ", ready about " + clock(sign.at) + ".";
    else {
      const when = isToday(day) ? "today" : dayOf(day);
      button = "Order for " + when;
      if (isClosed) sentence = "You can order ahead for " + when + ". The first pickup is at " + clock(day) + ".";
      else sentence = (sign.isFull ? "Every pickup time left today is taken." : "Online orders are done for today.") + " Come in until " + clock(open.until) + ", or order ahead for " + when + ".";
    }
    if (pieces() && sign.mode === "now" && !isAhead(readyAt())) sentence = line.next + " is yours when you pay. " + line.ahead + " ahead of you, ready about " + clock(readyAt()) + ".";
    $("usual").hidden = sign.mode === "paused";
    put($("usual"), pieces() ? "Start over" : undo && undo.all ? "Put the order back" : "Been in before? Order your usual");
    if ($("usual").hidden || pieces()) $("usual-ask").hidden = true;
    if (pieces()) { button = "See your order, " + dollars(total().totalCents || 0); href = "#order"; }
    $("says").classList.remove("zero");
    put($("says"), sentence);
    goes(button, href);
  }
  function goes(words, href) { put($("go"), words); $("go").setAttribute("href", href); }

  /* The big number and what hangs beside it. */
  function paintSign(day, line, open, isTicket, isUnknown) {
    const sheet = $("sign"), isYours = isTicket && !ticket.isOver, isCalled = isYours && ticket.isReady;
    const isClosed = !open.open, showsClock = !isCalled && isClosed && day !== null, isOther = day !== null && !isToday(day);
    const serving = isCalled ? ticket.number : line.serving || (isYours && !ticket.day && ticket.number) || line.next || 1;
    sheet.hidden = isUnknown;
    put($("label"), isUnknown ? "" : isCalled ? "Ready now" : showsClock ? (isToday(day) ? "We open at" : "We open " + dayOf(day)) : line.serving ? "Now serving" : "No line right now");
    put($("open"), isUnknown ? "" : isClosed ? "Closed now" : "Open till " + clock(open.until));
    $("open").classList.toggle("isopen", !isClosed);
    if (isUnknown) return;
    const words = showsClock ? clock(openingOn(day)) : String(serving);
    sheet.classList.remove("wait");
    sheet.classList.toggle("three", !showsClock && Math.max(serving, line.next || 0) > 99);
    sheet.classList.toggle("clock", showsClock);
    sheet.classList.toggle("day", isOther && !isYours);
    sheet.classList.toggle("taken", choice.taken);
    sheet.classList.toggle("long", words.length > 4);
    sheet.classList.toggle("yours", isYours);
    Line.roll($("big"), words);
    if (Date.now() - heardAt > 60000 || !$("serving").textContent) {
      put($("serving"), showsClock ? "" : line.serving ? "Now serving number " + serving + "." : "Nobody is in the line.");
      heardAt = Date.now();
    }

    const mine = $("yours");
    mine.hidden = !isYours;
    mine.classList.toggle("hold", ticket.isWaiting);
    put(mine.firstElementChild, ticket.number ? String(ticket.number) : "");
    const what = core.mode === "demo" ? "demo" : "your", when = ticket.day ? "for " + dayOf(ticket.day).slice(0, 3) : "number";
    if (mine.lastElementChild.textContent !== what + when) mine.lastElementChild.replaceChildren(what, make("br"), when);

    const tab = numberFor(day, line.next);
    nums("next", tab);
    nums("after", isOther ? tab : String((line.next || 1) + 1));
    document.querySelectorAll("[data-caption]").forEach(function (n) { n.replaceChildren(isOther ? "order" : "next", make("br"), isOther ? "ahead" : "number"); });
    $("take").setAttribute("aria-label", isOther ? "Order ahead for " + dayOf(day) : "Take number " + line.next + " and start an order");
    $("machine").hidden = !isYours && !!counter.sign && counter.sign.mode === "paused";
  }

  /* After paying: your number, where it stands, and what you can still do about it. */
  function paintTicket() {
    const words = ticket.words(), says = $("says"), text = words.says.map(function (w) { return w === null ? "\u2007" : w; }).join("");
    says.classList.toggle("zero", !!words.isBad);
    if (says.textContent !== text) {
      const all = make("span");
      all.append(...words.says.map(function (w, i) { return w === null ? make("i", i === 1 ? "hold" : "hold long", "\u2007") : w; }));
      says.replaceChildren(all);
    }
    put($("more"), words.more || "");
    $("usual").hidden = $("usual-ask").hidden = true;
    if (ticket.isOver) goes("Order for pickup", "#fresh"); else goes("Get directions", ticket.directions());
  }

  /* The counter does not answer. The board still reads, and the phone still works. */
  function paintDown(sign) {
    put($("label"), "");
    put($("open"), "");
    $("sign").hidden = true;
    const says = $("says"), go = $("go");
    says.classList.add("zero");
    $("wall").classList.toggle("mine", false);
    if (sign && sign.mode === "shut" && !counter.isOffline) put(says, sign.message);
    else {
      const call = make("a", "", core.shop.phoneLabel), words = make("span");
      call.href = "tel:" + core.shop.phone;
      if (counter.isOffline) words.append("You’re offline. The menu and prices are saved. Ordering needs a connection.");
      else words.append("We can’t reach the counter right now. Try again, or call ", call, ".");
      if (says.textContent !== words.textContent) says.replaceChildren(words);
    }
    $("usual").hidden = $("usual-ask").hidden = true;
    put(go, "Try again");
    go.setAttribute("href", "#again");
  }

  const openingOn = function (ms) {
    const at = core.time.parts(ms), first = window.CoreEngine.hoursOn(core.shop, at.date)[0];
    return first ? core.time.toMs(at.date, first[0]) : ms;
  };
  /* A number is a place in today's line. An order for another day has no place in it yet, so its tab carries the day. */
  function numberFor(day, next) { return day !== null && !isToday(day) ? dayOf(day).slice(0, 3) : String(next || 1); }
  function nums(which, words) { document.querySelectorAll('[data-num="' + which + '"]').forEach(function (n) { put(n, words); }); }

  function paintMine() {
    const at = readyAt(), next = counter.line && counter.line.next, words = numberFor(isAhead(at) ? at : null, next);
    nums("mine", counter.line ? words : "");
    document.querySelectorAll('[data-tab="mine"]').forEach(function (tab) {
      tab.classList.toggle("day", isAhead(at));
      tab.hidden = !counter.line;
      tab.classList.toggle("three", words.length > 2 && !isAhead(at));
    });

    const count = pieces(), quote = total(), top = core.shop.order.maxQty;
    const money = quote && quote.ok ? dollars(quote.totalCents) : "";
    const when = at === null ? "" : isAhead(at) ? dayOf(at) + " " + clock(at) : "ready " + clock(at);
    put($("have"), count ? count + (count === 1 ? " item, " : " items, ") + money : "Nothing yet.");
    fade($("when"), counter.isOffline ? "Offline" : !count ? "Tap a price to add it." : count >= top ? top + " is the most online" : when);
    $("see").hidden = !count;
    fade($("order-when"), count ? count + (count === 1 ? " item" : " items") + (at === null ? "" : isAhead(at) ? ", " + dayOf(at).slice(0, 3) + " " + clock(at) : ", " + when) : "");
    $("strip").hidden = !choice.taken;
    document.documentElement.classList.toggle("taken", choice.taken);
  }
  /* A time that moves is worth a glance: the new one fades in. */
  function fade(node, words) {
    if (node.textContent === words) return;
    const had = node.textContent;
    node.textContent = words;
    if (had && words && !Kit.still() && node.animate) node.animate([{ opacity: 0 }, { opacity: 1 }], 120);
  }

  // ---------------------------------------------------------------- 4. the board

  function rowOf(item, list) {
    const row = make("li", "item");
    row.dataset.id = item.id;
    row.append(make("h3", "", item.name), make("div", "buy"));
    list.append(row);
    return row;
  }

  function paintBoard() {
    const shop = core.shop, today = serviceDay().dow, isRollsGone = rollsLeft() === 0;
    document.querySelectorAll(".list").forEach(function (section) {
      const list = section.querySelector("ul"), items = shop.items.filter(function (i) { return i.group === section.dataset.group && !i.hidden && i.sell !== false; });
      const rows = new Map(Array.from(list.children, function (li) { return [li.dataset.id, li]; }));
      items.forEach(function (item) { paintRow(rows.get(item.id) || rowOf(item, list), item, today); rows.delete(item.id); });
      rows.forEach(function (row) { row.remove(); });
      const isBread = items.some(function (i) { return i.pool === "rolls"; });
      if (isBread && !section.querySelector(".gone")) list.after(make("p", "gone", "The rolls are gone. Sandwiches are done for today. The case is still open."));
      section.classList.toggle("done", isBread && isRollsGone);
    });
    paintToday(isRollsGone);
  }

  function paintRow(row, item, today) {
    const title = row.querySelector("h3"), buy = row.querySelector(".buy"), prices = pricesOf(item);
    let desc = row.querySelector(":scope > p");
    if (item.desc && !desc) { desc = make("p"); title.after(desc); }
    if (desc) { put(desc, item.desc || ""); desc.hidden = !item.desc; }
    if (title.firstChild) { if (title.firstChild.data !== item.name) title.firstChild.data = item.name; } else title.append(item.name);
    row.className = "item n" + prices.length;

    if (buy.querySelectorAll("button").length !== prices.length) {
      buy.replaceChildren(...prices.map(function (p) {
        const button = make("button", "price");
        button.type = "button";
        button.dataset.add = item.id;
        button.dataset.choice = p.id;
        button.append(make("i"), " ", make("b"));
        return button;
      }), make("p", "out"));
    }
    prices.forEach(function (p, i) {
      const button = buy.children[i];
      put(button.firstElementChild, p.name);
      put(button.lastElementChild, plain(p.cents));
      button.setAttribute("aria-label", item.name + ", " + (p.id ? p.name.toLowerCase() + ", " : "") + spoken(p.cents));
    });

    const isOffDay = !!item.days && item.days.length && !item.days.includes(today), isOut = leftOf(item.id) === 0;
    row.classList.toggle("no", isOffDay || isOut);
    row.classList.toggle("off", isOffDay);
    put(buy.lastElementChild, isOffDay ? item.days.map(function (d) { return DAYS[d] + "s"; }).join(" and ") + " only" : isOut ? "Sold out today" : "");

    const count = choice.lines.reduce(function (n, l) { return n + (l.id === item.id ? l.qty : 0); }, 0);
    let has = title.querySelector(".has");
    if (!count && has) has.remove();
    if (count) {
      if (!has) { has = make("span", "has"); has.append(icon(CHECK), make("span"), make("span", "sr")); title.append(has); }
      put(has.children[1], count > 1 ? String(count) : "");
      put(has.children[2], (count > 1 ? "" : "1") + " in your order");
    }
  }

  function paintToday(isRollsGone) {
    const box = $("today"), left = rollsLeft(), pool = core.shop.pools[0];
    if (!counter.sign || left === null) return;
    const now = core.open(), rest = [];
    if (!now.open || isAhead(counter.sign.at || null)) {
      put(box, pool.stock + " rolls come in each morning. When they’re gone, sandwiches are done for the day.");
      return;
    }
    const today = core.time.parts(core.time.now()).dow;
    const other = (core.shop.tell || []).map(itemOf).find(function (i) { return i && !i.hidden && (!i.days || i.days.includes(today)) && leftOf(i.id) !== null; });
    if (other) rest.push(" " + other.name.split(",")[0] + ": " + (leftOf(other.id) ? leftOf(other.id) + " left." : "sold out."));
    box.replaceChildren(make("strong", "", isRollsGone ? "The rolls are gone." : left + (left === 1 ? " roll" : " rolls") + " left today."), rest.join(""));
  }

  // ---------------------------------------------------------------- 5. the order

  /* The lines are drawn again on every change. The keyboard stays on the button it was on, or goes where `next` says. */
  let nextFocus = null;
  function paintLines() {
    const list = $("lines"), at = document.activeElement, held = nextFocus || (at && list.contains(at) ? at.dataset.at : null);
    const old = new Set(Array.from(list.children, function (li) { return li.dataset.key; }));
    const quote = total();
    nextFocus = null;
    list.replaceChildren(...choice.lines.map(function (line, i) {
      const li = make("li", old.has(line.key) ? "" : "fresh");
      li.dataset.key = line.key;
      const item = itemOf(line.id), own = quote && quote.ok ? quote.lines[i] : null, name = nameOf(line);
      li.append(make("p", "what", name), make("p", "sum", own ? plain(own.totalCents) : ""));
      if (line.options.length) li.append(make("p", "how", changesOf(line)));
      const count = make("div", "count"), less = step(MINUS, line, "less", "One less: " + name), more = step(PLUS, line, "more", "One more: " + name), out = make("output", "", String(line.qty));
      if (pieces() >= core.shop.order.maxQty) more.setAttribute("aria-disabled", "true");
      count.append(less, out, more);
      li.append(count);
      if ((item.options || []).length) {
        const change = make("button", "text change", editing && editing.key === line.key ? "Done" : "Change");
        change.type = "button";
        change.dataset.do = "change"; change.dataset.key = line.key; change.dataset.at = "change " + line.key;
        change.setAttribute("aria-expanded", String(!!editing && editing.key === line.key));
        change.setAttribute("aria-label", change.textContent + ": " + name);
        li.append(change);
        if (editing && editing.key === line.key) li.append(panel(line, item));
      }
      return li;
    }));
    if (held) { const back = list.querySelector('[data-at="' + CSS.escape(held) + '"]'); if (back) back.focus({ preventScroll: true }); }
  }

  function step(d, line, what, words) {
    const button = make("button");
    button.type = "button";
    button.dataset.do = what; button.dataset.key = line.key; button.dataset.at = what + " " + line.key;
    button.setAttribute("aria-label", words);
    button.append(icon(d));
    return button;
  }
  function changesOf(line) {
    const words = line.options.map(function (id, i) { const n = optionOf(id).name; return i ? n.charAt(0).toLowerCase() + n.slice(1) : n; });
    return words.join("; ");
  }

  /* The changes for one line: the ones people ask for most, then the rest. */
  function panel(line, item) {
    const box = make("div", "panel"), quick = (core.shop.quick || []).filter(function (id) { return item.options.includes(id); }).slice(0, 3);
    if (line.qty > 1) {
      const same = tick("Same changes on " + (line.qty === 2 ? "both" : "all " + line.qty), editing.all, "all");
      same.querySelector("input").dataset.do = "all";
      box.append(same);
      if (!editing.all) {
        const row = make("div", "pieces");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", "Which one");
        for (let i = 0; i < line.qty; i += 1) {
          const one = make("button", "", ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"][i] || "Number " + (i + 1));
          one.type = "button";
          one.dataset.do = "piece"; one.dataset.piece = i; one.dataset.at = "piece " + i;
          one.setAttribute("aria-pressed", String(editing.piece === i));
          row.append(one);
        }
        box.append(row);
      }
    }
    const prices = pricesOf(item);
    if (prices.length > 1) {
      const row = make("div", "pieces");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Size");
      prices.forEach(function (p) {
        const one = make("button", "", p.name + " " + plain(p.cents));
        one.type = "button";
        one.dataset.do = "size"; one.dataset.choice = p.id; one.dataset.at = "size " + p.id;
        one.setAttribute("aria-pressed", String(line.variants[item.variants[0]] === p.id));
        row.append(one);
      });
      box.append(row);
    }
    quick.forEach(function (id) { box.append(option(id, line)); });
    const rest = item.groups.map(function (g) { return [g, g.options.filter(function (id) { return !quick.includes(id); })]; }).filter(function (g) { return g[1].length; });
    if (quick.length && !editing.more) {
      const more = make("button", "text", "More changes");
      more.type = "button";
      more.dataset.do = "allchanges"; more.dataset.at = "allchanges";
      box.append(more);
    } else rest.forEach(function (g) {
      box.append(make("h4", "", g[0].name));
      g[1].forEach(function (id) { box.append(option(id, line)); });
    });
    return box;
  }
  function option(id, line) {
    const o = optionOf(id), row = tick(o.name, line.options.includes(id), "option " + id), input = row.querySelector("input");
    input.dataset.do = "option"; input.dataset.option = id;
    if (o.priceCents) row.append(make("span", "cost", "+" + plain(o.priceCents)));
    return row;
  }
  function tick(words, isOn, at) {
    const label = make("label", "tick pick"), input = make("input");
    input.type = "checkbox";
    input.checked = isOn;
    input.dataset.at = at;
    label.append(input, make("span", "", words));
    return label;
  }

  function paintOrder() {
    const has = choice.lines.length > 0, quote = total(), mine = counter.mine;
    $("empty").hidden = has || !!paying;
    $("form").hidden = !has || !!paying;
    $("lines").hidden = $("undo").hidden = !!paying;
    put($("order-title"), paying ? "Payment" : "Your order");
    put($("shut"), paying ? "Back" : "Close");
    put($("empty"), (counter.refused ? counter.refused.words + " " : "Nothing yet. ") + "Tap a price to add " + (counter.refused ? "something else." : "it."));
    paintLines();
    const box = $("undo");
    if (!undo || undo.all) box.replaceChildren();
    else if (box.dataset.of !== undo.line.key + undo.line.qty || !box.firstChild) {
      const back = make("button", "text", "Put it back");
      back.type = "button";
      back.dataset.do = "undo";
      box.dataset.of = undo.line.key + undo.line.qty;
      box.replaceChildren(make("span", "", nameOf(undo.line) + " is off."), back);
    }
    if (!has) return;
    paintTimes(mine);
    paintTips(quote);
    paintSums(quote);

    const at = readyAt();
    put($("promise"), choice.pickup === "asap" && !isAhead(at) ? "You pay now. We start it when your number comes up." : "You pay now. We make it in time for " + (isAhead(at) ? dayOf(at) + " " : "") + (at ? clock(at) : "your pickup") + ".");
    const stop = whyNot(mine, quote), go = $("continue"), refused = counter.refused;
    trouble(stop || (refused ? refused.words : counter.moved || ""), refused && !stop ? refused.ways : []);
    go.setAttribute("aria-disabled", String(!!stop || sending));
    put(go, sending ? "One moment" : quote && quote.ok ? (quote.dueNowCents ? "Continue to payment, " + dollars(quote.dueNowCents) : "Place the order") : "Continue to payment");
  }

  /* Why this order can not go on, in words, or "". */
  function whyNot(mine, quote) {
    if (counter.isOffline) return "You’re offline. Your order is saved on this phone. Ordering needs a connection.";
    if (counter.trouble || (mine && mine.mode === "down")) return "We can’t reach the counter right now. Your order is saved on this phone. Try again, or call " + core.shop.phoneLabel + ".";
    if (!mine) return "";
    if (mine.mode === "paused") return "Online orders are paused" + (mine.until ? " until " + clock(mine.until) : "") + ". Your order is saved on this phone.";
    if (mine.mode === "short" || mine.mode === "shut") return mine.message;
    if (quote && !quote.ok) return quote.error.message;
    return "";
  }
  /* What is wrong, above the button, and the way on as buttons: [[words, press], ...] */
  function trouble(words, ways) {
    const box = $("bad"), text = words + (ways || []).map(function (w) { return w[0]; }).join();
    if (box.dataset.of !== text) {
      box.dataset.of = text;
      const row = make("div", "pieces");
      row.append(...(ways || []).map(function (w) { return press(w[0], "", w[1]); }));
      box.replaceChildren(make("p", "", words), ...(row.children.length ? [row] : []));
    }
    box.hidden = !words;
  }

  function paintTimes(mine) {
    if (!mine) return;
    const isNow = mine.mode === "now", select = $("time"), later = choice.pickup !== "asap";
    $("asap-row").hidden = $("later-row").hidden = !isNow;
    put($("asap"), "As soon as it’s ready" + (isNow ? ", about " + clock(mine.at) : ""));
    const ahead = isNow && counter.line && !later ? counter.line.ahead + " ahead of you" : !isNow && mine.at ? (isToday(mine.at) ? "We’re not open yet." : "This one is for " + dayOf(mine.at) + ".") + " Pick when you want it." : "";
    put($("ahead"), ahead);
    document.querySelectorAll('[name="when"]').forEach(function (r) { r.checked = (r.value === "later") === later; });
    $("time-row").hidden = isNow && !later;
    const slots = mine.slots.filter(function (s, i) { return core.time.parts(s.start).minutes % 10 === 0 || s.start === choice.pickup || (!isNow && !i); });
    const text = slots.map(function (s) { return s.start; }).join();
    if (select.dataset.of !== text) {
      select.dataset.of = text;
      const days = new Map();
      slots.forEach(function (s) {
        if (!days.has(s.date)) { const g = make("optgroup"); g.label = isToday(s.start) ? "Today" : dayOf(s.start); days.set(s.date, g); }
        const o = make("option", "", (isToday(s.start) ? "" : dayOf(s.start) + " ") + clock(s.start));
        o.value = s.start;
        days.get(s.date).append(o);
      });
      select.replaceChildren(...days.values());
    }
    const at = readyAt();
    if (at) select.value = String(at);
  }

  function paintTips(quote) {
    const box = $("tips"), base = quote && quote.ok ? quote.subtotalCents - quote.discountCents : 0;
    if (!box.children.length) {
      [0].concat(core.shop.tips.percents, "other").forEach(function (tip) {
        const label = make("label"), input = make("input");
        input.type = "radio"; input.name = "tip"; input.value = tip;
        label.append(input, make("span", "", tip === 0 ? "None" : tip === "other" ? "Other" : tip + "%"));
        if (tip && tip !== "other") label.append(make("small"));
        box.append(label);
      });
    }
    box.querySelectorAll("label").forEach(function (label) {
      const value = label.firstChild.value, small = label.querySelector("small");
      label.firstChild.checked = value === String(choice.tip);
      if (small) put(small, plain(Math.round(base * value / 100)));
    });
    $("other-row").hidden = choice.tip !== "other";
  }

  function paintSums(quote) { if (quote && quote.ok) window.Bits.sums(core, $("sums"), quote); }

  function paint() {
    paintWall();
    paintMine();
    paintBoard();
    paintOrder();
    placeOrder();
  }

  // ---------------------------------------------------------------- 6. choosing

  const sameThing = function (a, b) { return a.id === b.id && JSON.stringify(a.variants) === JSON.stringify(b.variants) && a.options.slice().sort().join() === b.options.slice().sort().join(); };
  const newKey = function () { lastKey += 1; return "l" + lastKey; };
  const lineOf = function (key) { return choice.lines.find(function (l) { return l.key === key; }); };

  /* After every change: draw at once, then ask the counter about the time. */
  function changed() {
    counter.moved = counter.refused = null;
    keep();
    paint();
    refresh();
  }
  function keep() {
    core.remember("order", choice.lines.length ? { day: core.time.today(), pickup: choice.pickup, lines: forCore(choice.lines) } : null);
  }

  /* The first thing you do takes the tab off the machine. The strip comes in above what you are looking at, and the
     page is held where it was, so nothing under your thumb moves. */
  function take(change, held) {
    const pressed = $("take");
    if (choice.taken) { change(); return Promise.resolve(); }
    const sign = $("sign");
    return Kit.swap(function () {
      choice.taken = true;
      const still = held || $("menu"), was = still.getBoundingClientRect().top;
      change();
      if (!wide.matches) window.scrollBy(0, still.getBoundingClientRect().top - was);
      if (tab) tab.rest();
      sign.classList.add("fed");
    }, seen(pressed) ? [["tab", pressed, function () { return document.querySelector(wide.matches ? "#order .small" : "#strip .small"); }]] : [])
      .then(function () { sign.classList.remove("fed"); });
  }
  /* A tab that is off the screen does not fly in from far away. */
  function seen(node) { const r = node.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight; }

  function add(id, pick, button) {
    const item = itemOf(id), line = { key: "", id: id, qty: 1, variants: {}, options: [] };
    if (!item) return;
    if (pick) line.variants[item.variants[0]] = pick;
    if (paying) stepBack();
    front = "order";
    if (pieces() >= core.shop.order.maxQty) { say("Online orders stop at " + core.shop.order.maxQty + " things. For more, call the counter."); return; }
    take(function () {
      const same = choice.lines.find(function (l) { return sameThing(l, line); });
      if (same) same.qty += 1; else { line.key = newKey(); choice.lines.push(line); }
      undo = null;
      changed();
    }, button);
    window.setTimeout(function () {
      const at = readyAt(), n = pieces(), quote = total();
      say("Added. " + nameOf(line) + ". " + n + (n === 1 ? " item, " : " items, ") + spoken(quote.totalCents) + "." + (at ? (isAhead(at) ? " For " + dayOf(at) + " at " : " Ready about ") + clock(at) + "." : ""));
    }, 350);
  }

  function edit(event) {
    const node = event.target.closest("[data-do]");
    if (!node || node.getAttribute("aria-disabled") === "true") return;
    const what = node.dataset.do, li = node.closest("li"), line = lineOf(node.dataset.key || (li && li.dataset.key));
    if ((what === "option" || what === "all") !== (event.type === "change")) return;
    if (what === "undo") {
      const back = undo.line, there = lineOf(back.key);
      if (there) there.qty += back.qty; else choice.lines.splice(undo.at, 0, back);
      undo = null;
      nextFocus = "less " + back.key;
      return changed();
    }
    if (!line) return;
    if (what === "more") { line.qty += 1; undo = null; return changed(); }
    if (what === "less") {
      line.qty -= 1;
      undo = null;
      if (!line.qty) {
        const at = choice.lines.indexOf(line);
        undo = { at: at, line: Object.assign({}, line, { qty: 1 }) };
        choice.lines.splice(at, 1);
        if (editing && editing.key === line.key) editing = null;
      }
      changed();
      if (undo) $("undo").querySelector("button").focus({ preventScroll: true });
      return undefined;
    }
    if (what === "change") {
      const isOpen = editing && editing.key === line.key;
      merge();
      editing = isOpen ? null : { key: line.key, all: true, piece: 0, more: hasRare(line) };
      nextFocus = "change " + line.key;
      if (!lineOf(line.key)) nextFocus = null;
      return changed();
    }
    if (what === "all") { editing.all = node.checked; return paint(); }
    if (what === "piece") { editing.piece = +node.dataset.piece; return paint(); }
    if (what === "allchanges") {
      editing.more = true;
      paint();
      const next = $("lines").querySelector(".panel h4 + label input");
      if (next) next.focus({ preventScroll: true });
      return undefined;
    }
    const one = onePiece(line);
    if (what === "size") { one.variants = Object.assign({}, one.variants, { [itemOf(one.id).variants[0]]: node.dataset.choice }); nextFocus = "size " + node.dataset.choice; }
    if (what === "option") { toggle(one, node.dataset.option, node.checked); nextFocus = "option " + node.dataset.option; }
    return changed();
  }

  /* The line a change lands on. With different changes, that one sandwich becomes a line of its own. */
  function onePiece(line) {
    if (editing.all || line.qty === 1) return line;
    const one = { key: newKey(), id: line.id, qty: 1, variants: line.variants, options: line.options.slice() };
    line.qty -= 1;
    choice.lines.splice(choice.lines.indexOf(line) + (editing.piece ? 1 : 0), 0, one);
    editing = { key: one.key, all: true, piece: 0, more: editing.more };
    return one;
  }
  function toggle(line, id, isOn) {
    const item = itemOf(line.id), group = item.groups.find(function (g) { return g.options.includes(id); });
    let options = line.options.filter(function (o) { return o !== id; });
    if (isOn && group && group.max === 1) options = options.filter(function (o) { return !group.options.includes(o); });
    line.options = isOn ? options.concat(id) : options;
  }
  function hasRare(line) {
    const quick = core.shop.quick || [];
    return !line.options.every(function (id) { return quick.includes(id); });
  }
  /* Two lines that turned out the same are one line. */
  function merge() {
    choice.lines = choice.lines.filter(function (line, i, all) {
      const first = all.findIndex(function (l) { return sameThing(l, line); });
      if (first === i) return true;
      all[first].qty += line.qty;
      return false;
    });
  }

  // The order opens out of the strip on a phone. On a wide screen it stands in the wall, always open.
  const sheet = $("sheet");
  function placeOrder() {
    const home = wide.matches ? $("wall-order") : $("sheet-in"), order = $("order");
    if (order.parentNode !== home) {
      if (sheet.open) closeOrder();
      home.append(order);
    }
    $("wall-order").hidden = !choice.taken || atTicket();
    $("shut").hidden = wide.matches && !paying;
  }
  function openOrder() {
    if (wide.matches) { front = "order"; paint(); $("order").scrollIntoView({ block: "nearest" }); $("name").focus(); return; }
    if (sheet.open) return;
    sheet.showModal();
    sheet.scrollTop = 0;
    $("shut").focus({ preventScroll: true });
    goDeeper({ order: true });
    refresh();
  }
  /* One more thing for the Back button to close. The page under it stays where it is, also when Back is pressed. */
  function goDeeper(state) {
    history.scrollRestoration = "manual";
    history.pushState(state, "");
  }
  function closeOrder() {
    if (paying) return stepBack();
    if (!sheet.open) return undefined;
    merge();
    editing = null;
    sheet.close();
    paint();
    if (history.state && history.state.order) history.back();
    $("strip").focus({ preventScroll: true });
    return undefined;
  }

  // ---------------------------------------------------------------- the form

  function check() {
    const name = $("name"), email = $("email"), isMail = isEmail(choice.email);
    mark(name, choice.name ? "" : "We need a name to put on the bag.");
    mark(email, isMail ? "" : choice.email ? "That email is missing something. Look at the part after the @." : "Your number and receipt go to this address.");
    return !choice.name ? name : !isMail ? email : null;
  }
  function mark(input, words) {
    put($(input.id + "-bad"), words);
    if (words) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  }

  function typed(event) {
    const node = event.target;
    if (counter.refused && counter.refused.isTyped) { counter.refused = null; paintOrder(); }
    if (["name", "email", "phone"].includes(node.id)) { choice[node.id] = node.value.trim(); if (node.getAttribute("aria-invalid")) mark(node, ""); }
    if (node.id === "other") { choice.otherCents = Math.max(0, Math.round(parseFloat(node.value.replace(",", ".")) * 100) || 0); changed(); }
  }
  function picked(event) {
    const node = event.target;
    if (node.name === "when") {
      const mine = counter.mine, later = mine.slots.find(function (s) { return s.start >= mine.at + 30 * 60000 && core.time.parts(s.start).minutes % 10 === 0; }) || mine.slots[mine.slots.length - 1];
      choice.pickup = node.value === "asap" || !later ? "asap" : later.start;
      return changed();
    }
    if (node.id === "time") { choice.pickup = +node.value; return changed(); }
    if (node.id === "remember") choice.remember = node.checked;
    if (node.name === "tip") {
      choice.tip = node.value === "other" ? "other" : +node.value;
      changed();
      if (choice.tip === "other") $("other").focus();
    }
    return undefined;
  }

  async function applyCode() {
    const value = $("code").value.trim(), box = $("code-says"), button = $("code-go");
    if (!value) { choice.code = null; counter.checked = null; put(box, ""); return changed(); }
    if (button.getAttribute("aria-disabled") === "true") return undefined;
    button.setAttribute("aria-disabled", "true");
    put(box, "One moment");
    const gift = await core.gift.check(value);
    choice.code = { kind: gift.ok ? "gift" : "code", value: value };
    const answer = await core.quote(request());
    button.removeAttribute("aria-disabled");
    if (!answer.ok) { choice.code = null; put(box, gift.error && gift.error.code === "server" ? gift.error.message : answer.error.message); return changed(); }
    counter.checked = { text: JSON.stringify(request()), quote: answer };
    put(box, gift.ok ? dollars(answer.giftCents) + " of this comes off your gift card. It has " + dollars(gift.balanceCents) + " on it." : "Applied. " + dollars(answer.discountCents) + " off.");
    return changed();
  }

  function goOn(event) {
    event.preventDefault();
    if ($("continue").getAttribute("aria-disabled") === "true") return;
    const wrong = check();
    if (wrong) { wrong.focus(); return; }
    core.remember("me", choice.remember ? { name: choice.name, email: choice.email, phone: choice.phone } : null, { personal: true });
    const ask = request(), quote = total();
    sendOrder({
      lines: ask.lines, pickup: choice.pickup === "asap" && counter.mine.mode !== "now" ? counter.mine.at : choice.pickup,
      client: { name: choice.name, email: choice.email, phone: choice.phone || null },
      tipPercent: ask.tipPercent, tipCents: ask.tipCents, code: ask.code, giftCode: ask.giftCode
    }, quote.dueNowCents);
  }

  // ---------------------------------------------------------------- 7. your usual

  function usual() {
    if (pieces()) { undo = { all: choice.lines }; choice.lines = []; editing = null; say("The order is empty."); return changed(); }
    if (undo && undo.all) { choice.lines = undo.all; undo = null; say("The order is back."); return changed(); }
    const last = core.recall("lastOrder"), box = $("usual-ask");
    if (!Array.isArray(last) || !last.length) {
      box.hidden = !box.hidden;
      $("usual").setAttribute("aria-expanded", String(!box.hidden));
      if (!box.hidden) $("usual-email").focus();
      return undefined;
    }
    bringBack(last);
    return undefined;
  }

  /* An earlier order, as far as it is on today. It opens with the payment one press away. */
  function bringBack(last, words) {
    const day = serviceDay().dow;
    const good = last.filter(function (l) { const i = itemOf(l.id); return i && !i.hidden && i.sell !== false && leftOf(i.id) !== 0 && (!i.days || i.days.includes(day)); });
    if (!good.length) { put($("usual-says"), "What you had last time is not on today."); $("usual-ask").hidden = false; return; }
    const left = good.length < last.length ? "Something you had last time is not on today, so we left it off." : words || "";
    take(function () {
      front = "order";
      choice.lines = good.map(function (l) { const own = itemOf(l.id).options || []; return { key: newKey(), id: l.id, qty: l.qty || 1, variants: l.variants || {}, options: (l.options || []).filter(function (o) { return own.includes(o); }) }; });
      changed();
      if (left) { counter.refused = { words: left, ways: [], isTyped: true }; paintOrder(); }
    }).then(openOrder);
  }
  async function askUsual(event) {
    event.preventDefault();
    const field = $("usual-email"), box = $("usual-says");
    if (!isEmail(field.value.trim())) { put(box, "That email is missing something. Look at the part after the @."); field.focus(); return; }
    put(box, "One moment");
    const answer = await core.account.link(field.value.trim());
    if (answer.ok) core.remember("bring", { at: core.time.now() });       // the account page then goes straight to the last order
    if (!answer.ok) put(box, answer.error.message);
    else if (core.mode !== "demo") put(box, "If we know that email, a link is on its way to it. Open it on this phone.");
    else if (!answer.demoLink) put(box, "Nobody has ordered with that email in this demo yet. Order once, then it works.");
    else {
      const here = window.Bits.link(answer.demoLink, "Open it here");
      box.replaceChildren("In a demo no email is sent. This is the link it would bring. ", here, ".");
      here.focus();
    }
  }

  // ---------------------------------------------------------------- 8. the page around it

  function paintHours() {
    const E = window.CoreEngine, shop = core.shop, today = core.time.parts(core.time.now()), groups = [];
    [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {
      const words = rangesWords(shop.hours[d]), last = groups[groups.length - 1];
      if (last && last.words === words) last.days.push(d); else groups.push({ words: words, days: [d] });
    });
    const named = groups.map(function (g) { return [DAYS[g.days[0]] + (g.days[1] === undefined ? "" : (g.days.length > 2 ? " to " : " and ") + DAYS[g.days[g.days.length - 1]]), g.words, g.days.includes(today.dow)]; });
    const special = [];
    for (let i = 0, date = today.date; i < 21; i += 1, date = core.time.addDays(date, 1)) {
      if (shop.closed.includes(date) || shop.hoursOn[date]) special.push([core.time.label(core.time.toMs(date, 720), "date").replace(/, \d{4}$/, ""), rangesWords(E.hoursOn(shop, date)), !i]);
    }
    const row = function (r) {
      const tr = make("tr", r[2] ? "now" : ""), th = make("th", "", r[0] + (r[2] ? ", today" : ""));
      th.scope = "row";
      tr.append(th, make("td", "", r[1]));
      return tr;
    };
    if (special.some(function (r) { return r[2]; })) named.forEach(function (r) { r[2] = false; });
    $("hours").replaceChildren(...named.map(row));
    $("hours-on").replaceChildren(...special.map(row));
    document.querySelectorAll("[data-today]").forEach(function (n) { put(n, DAYS[today.dow] + " " + rangesWords(E.hoursOn(shop, today.date)).toLowerCase()); });
  }

  let tab = null;
  function wire() {
    tab = Line.pull($("take"), document.querySelector(".tab.next"), start);
    document.querySelector(".board").addEventListener("click", function (event) {
      const button = event.target.closest("button[data-add]");
      if (button) add(button.dataset.add, button.dataset.choice, button);
    });
    $("back-to").addEventListener("click", function () {
      front = atTicket() ? "order" : "ticket";
      paint();
      if (front === "ticket") toSays();
    });
    $("go").addEventListener("click", function (event) {
      const to = $("go").getAttribute("href");
      if (to === "#order") { event.preventDefault(); openOrder(); }
      if (to === "#again") { event.preventDefault(); refresh(); }
      if (to === "#menu") { event.preventDefault(); start(); }
      if (to === "#fresh") { event.preventDefault(); putAway(); start(); }
    });
    $("strip").addEventListener("click", openOrder);
    $("shut").addEventListener("click", closeOrder);
    sheet.addEventListener("cancel", function (event) { event.preventDefault(); closeOrder(); });
    window.addEventListener("popstate", popped);
    window.addEventListener("hashchange", function () { if (/^#o=/.test(location.hash)) openTicket(core.token("order")); });
    $("order").addEventListener("click", edit);
    $("order").addEventListener("change", function (event) { edit(event); picked(event); });
    $("order").addEventListener("input", typed);
    $("form").addEventListener("submit", goOn);
    $("code-open").addEventListener("click", function () {
      $("code-row").hidden = false;
      $("code-open").hidden = true;
      $("code").focus();
    });
    $("code-go").addEventListener("click", applyCode);
    $("code").addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); applyCode(); } });
    $("usual").addEventListener("click", usual);
    $("usual-ask").addEventListener("submit", askUsual);
    wide.addEventListener("change", paint);
    // How tall the two bars are, for what stands under them on a wide screen.
    new ResizeObserver(function (seen) { document.documentElement.style.setProperty("--bars", Math.round(seen[0].target.offsetHeight) + "px"); }).observe(document.querySelector(".bars"));
    ["online", "offline"].forEach(function (name) { window.addEventListener(name, function () { counter.isOffline = name === "offline"; refresh(); }); });
    core.on("catalog", function () { paintHours(); paint(); refresh(); });
    core.on("stock", refresh);
    core.on("line", refresh);
    window.setInterval(function () { if (!document.hidden) refresh(); }, 30000);
  }

  /* "Order for pickup", or the tab itself: your number is off the machine and the board is in front of you. */
  function start() {
    take(paint).then(function () {});
    const first = $("h-cold");
    first.tabIndex = -1;
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (!wide.matches) $("menu").scrollIntoView({ behavior: Kit.still() ? "auto" : "smooth", block: "start" });
        first.focus({ preventScroll: true });
      });
    });
    say("Tap a price to add it.");
  }

  /* What was in the order when the page was closed today is still in it. */
  function restore() {
    const again = core.recall("again");
    const kept = core.recall("order"), me = core.recall("me");
    if (me) { ["name", "email", "phone"].forEach(function (f) { choice[f] = me[f] || ""; $(f).value = choice[f]; }); choice.remember = $("remember").checked = true; }
    if (again) { core.remember("again", null); return again; }
    if (!kept || kept.day !== core.time.today()) return;
    choice.lines = kept.lines.filter(function (l) { return itemOf(l.id); }).map(function (l) { return Object.assign({ key: newKey() }, l); });
    choice.pickup = kept.pickup;
    choice.taken = choice.lines.length > 0;
    return undefined;
  }

  function demo() {
    if (!window.DEMO) return;
    const link = $("lunch"), at = window.DEMO.isSet;
    if (at) {
      put(link, "Back to the real time");
      link.href = "?demoTime=now";
      put(link.previousElementSibling, "Demo site: sample prices, hours and address. The line and stock counts are simulated. The clock is set to " + dayOf(core.time.now()) + " " + clock(core.time.now()) + ".");
    }
    link.hidden = !at && !!(counter.sign && counter.sign.mode === "now");
  }

  document.documentElement.classList.toggle("large", parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24);
  const again = restore();
  wire();
  $("sign").classList.add("wait");
  paintHours();
  paintBoard();
  paintMine();
  const linked = core.token("order");
  if (linked && linked !== putAwayToken()) openTicket(linked);
  core.pay.resume().then(afterBank);
  core.ready().then(refresh, function (error) {
    counter.trouble = { code: "server", message: error.message };
    paint();
  }).then(function () {
    demo();
    if (again && !counter.trouble) bringBack(again.lines || [], again.message);
  });
  /* Someone who is signed in does not type their own name again. */
  if (core.account.signedIn() && !choice.email) core.account.me().then(function (me) {
    if (!me.ok || choice.name || choice.email) return;
    ["name", "email", "phone"].forEach(function (f) { choice[f] = me.client[f] || ""; $(f).value = choice[f]; });
    paint();
  });

  // ---------------------------------------------------------------- 9. paying, and what comes after

  /* One order is one try. The same order sent twice, or sent again after "Back", is still that one, and gets the same
     payment step. While it waits, the counter keeps its rolls, its gift card and its code. */
  let tried = null;           // { text, idem, until, was }: the last order that was sent
  const HELD = ["lines", "pickup", "tip", "otherCents", "code"];

  async function sendOrder(order, shown) {
    const text = JSON.stringify(order), before = tried && tried.until > core.time.now() && tried.text !== text ? tried : null;
    if (sending || paying) return;
    if (!tried || tried.text !== text) tried = { text: text, idem: core.idem(), until: 0, was: snapshot() };
    sending = true;
    const told = counter.refused && counter.refused.isNews ? counter.refused.words : "";     // it may have come up under the press
    counter.refused = null;
    paintOrder();
    let answer = await core.order.start(Object.assign({ idem: tried.idem }, order));
    if (!answer.ok && answer.error.code === "expired") {       // it lay there too long. The same order, as a new one
      tried.idem = core.idem();
      answer = await core.order.start(Object.assign({ idem: tried.idem }, order));
    }
    sending = false;
    if (!answer.ok) {
      if (before && !tried.until) return refuseHeld(answer.error, before);
      return refuse(answer.error);
    }
    const saw = { number: counter.line && !isAhead(readyAt()) ? counter.line.next : null, at: readyAt() };
    if (!tried.until) tried.until = core.time.now() + core.shop.order.holdMinutes * 60000;
    if (!answer.payment) return paid(answer, answer.token, saw, order.lines);
    return openPaying(answer, saw, order.lines, shown, told);
  }
  const snapshot = function () { return JSON.stringify(HELD.map(function (name) { return choice[name]; })); };

  /* Every no has a name, and says what to do on the same screen. What was typed stays. */
  function refuse(error) {
    const way = { words: error.message, ways: [], isTyped: true };
    counter.refused = way;
    if (error.code === "sold_out") {
      counter.stock = Object.assign({}, counter.stock);
      if (!takeOff(error.items || [])) way.words += " Take some off to go on.";
    } else if (["code_invalid", "gift_empty", "gift_invalid"].includes(error.code)) {
      choice.code = counter.checked = null;
      $("code-row").hidden = false;
      $("code-open").hidden = true;
      put($("code-says"), error.message);
      way.words = error.message + " We took it off, so the total is without it.";
    } else if ((error.field || "").endsWith("email") || (error.field || "").endsWith("name") || (error.field || "").endsWith("phone")) {
      const field = $(error.field.split(".").pop());
      counter.refused = null;
      mark(field, error.message);
      paintOrder();
      return field.focus();
    } else if (["slot_taken", "closed", "too_soon", "too_far", "full"].includes(error.code)) {
      const next = (error.next || error.slots || []).slice(0, 3);
      way.words = error.code === "slot_taken" ? "That pickup time just filled up. " + (next.length ? "These are still free." : "Pick another one.") : error.message;
      way.ways = next.map(function (slot) { return [(isToday(slot.start) ? "" : dayOf(slot.start) + " ") + clock(slot.start), function () { choice.pickup = slot.start; changed(); $("continue").focus(); }]; });
    } else if (error.code === "server") way.words = counter.isOffline || !navigator.onLine
      ? "You’re offline. Your order is saved on this phone. Ordering needs a connection."
      : "We can’t reach the counter right now. Your order is saved on this phone. Try again, or call " + core.shop.phoneLabel + ".";
    else if (error.code === "conflict") way.words = error.message;
    keep();
    paint();
    refresh();
    $("bad").scrollIntoView({ block: "nearest" });
    return undefined;
  }

  /* The payment step you went back from still has a claim on things. Then nobody else took them: you did. */
  function refuseHeld(error, before) {
    const isIts = ["sold_out", "code_invalid", "gift_empty", "rate_limited"].includes(error.code);
    tried = before;
    if (!isIts) return refuse(error);
    counter.refused = {
      words: "The order you went back from is still held for you until " + clock(before.until) + ", with its " + (error.code === "sold_out" ? "food" : "gift card or code") + ". Pay for that one, or wait until then to change it.",
      ways: [["Go on with that order", function () {
        JSON.parse(before.was).forEach(function (value, i) { choice[HELD[i]] = value; });
        changed();
        $("continue").focus();
      }]], isTyped: false
    };
    paintOrder();
    $("bad").scrollIntoView({ block: "nearest" });
    return undefined;
  }

  /* Things that ran out leave the order, and the page says which. True when something left. */
  function takeOff(items) {
    const gone = items.filter(function (i) { return i.left === 0; }).map(function (i) { return i.id; });
    const off = choice.lines.filter(function (l) { return gone.includes(l.id); });
    if (!off.length) return false;
    choice.lines = choice.lines.filter(function (l) { return !gone.includes(l.id); });
    if (editing && !lineOf(editing.key)) editing = null;
    undo = null;
    const names = Array.from(new Set(off.map(function (l) { return itemOf(l.id).name.split(",")[0]; }))), isBread = off.every(function (l) { return itemOf(l.id).pool === "rolls"; });
    const it = names.length > 1 ? "them" : "it";
    counter.refused = {
      words: (isBread ? "The last rolls went while you were ordering." : "Someone got the last " + names.join(" and ") + " while you were ordering.") + " We took " + (isBread ? "the sandwiches" : it) + " off, and you weren’t charged for " + (isBread ? "them" : it) + ".",
      ways: [], isTyped: false, isNews: true
    };
    keep();
    return true;
  }

  // ---------------------------------------------------------------- the payment step

  function openPaying(started, saw, lines, shown, told) {
    const box = $("paying"), place = make("div"), what = make("ul", "lines");
    what.append(...started.quote.lines.map(function (l) {
      const li = make("li"), size = (l.variants[0] || {}).name;
      li.append(make("p", "what", (l.qty > 1 ? l.qty + " × " : "") + l.name + (size ? ", " + size.toLowerCase() : "")), make("p", "sum", plain(l.totalCents)));
      if (l.options.length) li.append(make("p", "how", l.options.map(function (o) { return o.name; }).join("; ")));
      return li;
    }));
    const isBread = lines.some(function (l) { return itemOf(l.id).pool === "rolls"; });
    box.replaceChildren(what, place, make("p", "note", "We hold " + (isBread ? "your rolls" : "your order") + " until " + clock(tried.until) + " while you pay."));
    // A price may have changed at the counter a second ago. Then the page says so before it asks for money.
    if (started.quote.dueNowCents !== shown) box.prepend(make("p", "bad", "A price changed while you were ordering. It is " + dollars(started.quote.dueNowCents) + " now, not " + dollars(shown) + "."));
    if (told) box.prepend(make("p", "bad", told));
    box.hidden = false;
    goDeeper(Object.assign({}, history.state, { paying: true }));
    const part = core.parts.pay(place, started.payment, Object.assign({
      what: "order", token: started.token, quote: started.quote, focus: false,
      text: {
        subtotal: "Order", tax: "Tax on hot food and soda", gift: "Gift card", pay_order: "Pay {amount}",
        declined: "Your card said no. We didn’t take any money, and your order is right here.",
        error_payment_failed: "Your card said no. We didn’t take any money, and your order is right here. Try again, or use another card.",
        error_expired: "This took longer than we could hold your order. You weren’t charged. Go back and send it again.",
        restart: "Back to your order"
      },
      onRestart: function () { tried = null; stepBack(); },
      on: function (what) { if (what === "declined") place.querySelector(".c-pay__button--main").scrollIntoView({ block: "nearest" }); }
    }, window.Bits.pay()));
    paying = { part: part, token: started.token };
    const mine = paying;
    paintOrder();
    placeOrder();
    (wide.matches ? $("wall-order") : sheet).scrollTop = 0;
    $("order-title").tabIndex = -1;
    $("order-title").focus({ preventScroll: true });
    part.promise.then(function (result) { if (paying === mine && result && result.ok) paid(result, mine.token, saw, lines); });
  }

  /* Out of the payment step, back to the order as it was. Nothing was charged. */
  function stepBack() {
    if (!paying) return;
    const part = paying.part;
    paying = null;
    part.destroy();
    $("paying").hidden = true;
    $("paying").replaceChildren();
    paint();
    if (history.state && history.state.paying) history.back();
    $("continue").focus({ preventScroll: true });
    $("continue").scrollIntoView({ block: "nearest" });
  }
  let isLanding = false;
  /* The phone's Back button closes one thing at a time: the payment, then the order. */
  function popped() {
    const now = history.state || {};
    if (isLanding) { isLanding = false; history.scrollRestoration = "auto"; window.scrollTo(0, 0); return undefined; }
    if (paying && !now.paying) return stepBack();
    if (sheet.open && !now.order) closeOrder();
    if (!now.order && !now.paying) history.scrollRestoration = "auto";
    return undefined;
  }

  /* The number is yours. The tab goes from your order to the wall and fills, and the page follows the line. */
  function paid(result, token, saw, lines) {
    const state = history.state || {}, steps = (state.paying ? 1 : 0) + (state.order ? 1 : 0);
    const from = Array.from(document.querySelectorAll("#order .small")).find(seen), box = $("yours");
    core.remember("lastOrder", lines);
    if (paying) paying.part.destroy();
    paying = tried = null;
    Object.assign(choice, { lines: [], pickup: "asap", tip: 0, otherCents: 0, code: null, taken: false });
    counter.refused = counter.moved = counter.checked = undo = editing = null;
    front = "ticket";
    ["code", "other"].forEach(function (id) { $(id).value = ""; });
    put($("code-says"), "");
    $("code-row").hidden = true;
    $("code-open").hidden = false;
    keep();
    if (steps) { isLanding = true; history.go(-steps); }          // Back must not lead into a payment that is over
    box.classList.add("empty");
    Kit.swap(function () {
      if (sheet.open) sheet.close();
      $("paying").hidden = true;
      $("paying").replaceChildren();
      openTicket(token, { result: result, saw: saw });
      window.scrollTo(0, 0);
      $("wall").scrollTop = 0;
    }, from ? [["tab", from, function () { return box; }]] : []).then(function () {
      box.classList.remove("empty");
      box.classList.add("fill");
      toSays();
      refresh();
    });
  }

  function openTicket(token, more) {
    if (!token) return;
    if (!more && token !== ticket.token) front = "ticket";
    if (more) keepToken(token);
    if (token !== ticket.token) ticket.open(token, more);
    paint();
  }
  function toSays() {
    const says = $("says");
    says.tabIndex = -1;
    says.focus({ preventScroll: true });
  }
  /* The core keeps the token of a link for this tab, so that a reload shows the same order. Paid for here, it is
     handed over the same way. */
  function keepToken(token) {
    try { history.replaceState(history.state, "", location.pathname + location.search + "#o=" + token); core.token("order"); } catch (e) { /* the email has the link too */ }
  }
  function putAwayToken() { try { return sessionStorage.getItem(AWAY); } catch (e) { return null; } }
  function putAway() {
    try { sessionStorage.setItem(AWAY, ticket.token); } catch (e) { /* then a reload shows it once more */ }
    ticket.close();
    paint();
  }

  /* Back from the bank's own page: paid, or as it was. */
  function afterBank(result) {
    if (!result) return;
    const token = (result.kept || {}).token;
    if (result.ok && token) { paid(result, token, null, (core.recall("order") || {}).lines || []); return; }
    counter.refused = { words: "Payment wasn’t finished. We didn’t take any money.", ways: [], isTyped: true };
    paint();
    if (choice.lines.length) openOrder();
  }
})();
