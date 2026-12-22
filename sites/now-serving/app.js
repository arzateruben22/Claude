/* The page: the board, the order you build from it, and when it will be ready.

   Everything the customer chose is in one object, `choice`. What the counter says is in `counter`. paint() draws the
   page from those two and from nothing else, so an answer to an earlier choice has nowhere to stay.

     1. small things     2. what we know     3. the wall     4. the board     5. the order     6. choosing
     7. your usual       8. the page around it               9. where paying begins: startOrder(order) */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const Kit = window.CoreKit, Line = window.Line;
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
  const counter = { line: null, stock: {}, sign: null, mine: null, checked: null, trouble: null, isOffline: !navigator.onLine };
  let editing = null;         // { key, all, piece, more }: the line whose changes are open
  let undo = null;            // the last thing taken off
  let lastKey = 0;

  // ---------------------------------------------------------------- 1. small things

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function put(node, words) { if (node.textContent !== words) node.textContent = words; }
  function icon(d) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", "0 0 18 18");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  }
  const CHECK = "M2.5 9.5 7 14 15.5 4.5", MINUS = "M2 9h14", PLUS = "M2 9h14M9 2v14";

  const plain = function (cents) { return (cents / 100).toFixed(2); };                      // the board has no dollar signs
  const dollars = function (cents) { return core.moneyExact(cents); };
  const spoken = function (cents) { return Math.floor(cents / 100) + " dollars" + (cents % 100 ? " " + String(cents % 100).padStart(2, "0") : ""); };
  const minutesWords = function (m) { return (Math.floor(m / 60) % 12 || 12) + ":" + String(m % 60).padStart(2, "0"); };
  const clock = function (ms) { return minutesWords(core.time.parts(ms).minutes); };
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayOf = function (ms) { return DAYS[core.time.parts(ms).dow]; };
  const isToday = function (ms) { return core.time.parts(ms).date === core.time.today(); };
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
    counter.mine = all[2] ? read(all[2]) : counter.sign;
    if (all[4] && all[4].ok) counter.checked = { text: JSON.stringify(ask), quote: all[4] };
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
    if (choice.pickup === "asap" || !counter.mine || counter.mine.mode === "down") return;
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

  let heardAt = 0;
  function paintWall() {
    const sign = counter.sign, line = counter.line || {}, sheet = $("sign"), go = $("go"), open = core.open();
    if (counter.trouble || (sign && (sign.mode === "down" || sign.mode === "shut"))) return paintDown(sign);
    if (!sign) return;
    const day = sign.mode === "ahead" ? sign.at : null;
    const isOther = day !== null && !isToday(day);
    const isClosed = !open.open;
    const showsClock = isClosed && day !== null;
    const serving = line.serving || line.next || 1;

    put($("label"), showsClock ? (isToday(day) ? "We open at" : "We open " + dayOf(day)) : line.serving ? "Now serving" : "No line right now");
    put($("open"), isClosed ? "Closed now" : "Open till " + clock(open.until));
    $("open").classList.toggle("isopen", !isClosed);
    const words = showsClock ? clock(openingOn(day)) : String(serving);
    sheet.classList.remove("wait");
    sheet.classList.toggle("three", !showsClock && Math.max(serving, line.next || 0) > 99);
    sheet.classList.toggle("clock", showsClock);
    sheet.classList.toggle("day", isOther);
    sheet.classList.toggle("taken", choice.taken);
    sheet.classList.toggle("long", words.length > 4);
    sheet.hidden = false;
    Line.roll($("big"), words);
    if (Date.now() - heardAt > 60000 || !$("serving").textContent) {
      put($("serving"), showsClock ? "" : line.serving ? "Now serving number " + serving + "." : "Nobody is in the line.");
      heardAt = Date.now();
    }

    const tab = numberFor(day, line.next);
    nums("next", tab);
    nums("after", isOther ? tab : String((line.next || 1) + 1));
    document.querySelectorAll("[data-caption]").forEach(function (n) { n.replaceChildren(isOther ? "order" : "next", make("br"), isOther ? "ahead" : "number"); });
    $("take").setAttribute("aria-label", isOther ? "Order ahead for " + dayOf(day) : "Take number " + line.next + " and start an order");
    $("machine").hidden = sign.mode === "paused";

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
    put(go, button);
    go.setAttribute("href", href);
    $("wall").classList.toggle("busy", choice.taken);
  }

  /* The counter does not answer. The board still reads, and the phone still works. */
  function paintDown(sign) {
    put($("label"), "");
    put($("open"), "");
    $("sign").hidden = true;
    const says = $("says"), go = $("go");
    says.classList.add("zero");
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
    $("wall").classList.toggle("busy", choice.taken);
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
    $("empty").hidden = has;
    $("form").hidden = !has;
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
    const stop = whyNot(mine, quote), go = $("continue");
    trouble(stop || counter.moved || "");
    go.setAttribute("aria-disabled", String(!!stop));
    put(go, quote && quote.ok ? (quote.dueNowCents ? "Continue to payment, " + dollars(quote.dueNowCents) : "Place the order") : "Continue to payment");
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
  function trouble(words) {
    const box = $("bad");
    if (words !== box.textContent) box.replaceChildren(make("p", "", words));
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

  function paintSums(quote) {
    if (!quote || !quote.ok) return;
    const rows = [["Order", quote.subtotalCents]];
    if (quote.discountCents) rows.push([quote.discountLabel || "Discount", -quote.discountCents]);
    if (quote.taxCents) rows.push(["Tax on hot food and soda", quote.taxCents]);
    if (quote.tipCents) rows.push(["Tip", quote.tipCents]);
    if (rows.length > 1 || quote.giftCents) rows.push(["Total", quote.totalCents, "all"]); else rows[0] = ["Total", quote.totalCents, "all"];
    if (quote.giftCents) rows.push(["Gift card", -quote.giftCents], ["To pay", quote.dueNowCents, "all"]);
    $("sums").replaceChildren(...rows.map(function (r) {
      const tr = make("tr", r[2] || ""), th = make("th", "", r[0]);
      th.scope = "row";
      tr.append(th, make("td", "", r[1] < 0 ? "−" + dollars(-r[1]) : dollars(r[1])));
      return tr;
    }));
  }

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
    counter.moved = null;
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
    $("wall-order").hidden = !choice.taken;
    $("shut").hidden = wide.matches;
  }
  function openOrder() {
    if (wide.matches) { $("order").scrollIntoView({ block: "nearest" }); $("name").focus(); return; }
    if (sheet.open) return;
    sheet.showModal();
    sheet.scrollTop = 0;
    $("shut").focus({ preventScroll: true });
    history.pushState({ order: true }, "");
    refresh();
  }
  function closeOrder() {
    if (!sheet.open) return;
    merge();
    editing = null;
    sheet.close();
    paint();
    if (history.state && history.state.order) history.back();
    $("strip").focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- the form

  function check() {
    const name = $("name"), email = $("email"), isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(choice.email);
    mark(name, choice.name ? "" : "We need a name to put on the bag.");
    mark(email, isEmail ? "" : choice.email ? "That email is missing something. Look at the part after the @." : "Your number and receipt go to this address.");
    return !choice.name ? name : !isEmail ? email : null;
  }
  function mark(input, words) {
    put($(input.id + "-bad"), words);
    if (words) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  }

  function typed(event) {
    const node = event.target;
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
    startOrder({
      lines: ask.lines, pickup: choice.pickup === "asap" && counter.mine.mode !== "now" ? counter.mine.at : choice.pickup,
      client: { name: choice.name, email: choice.email, phone: choice.phone || null },
      tipPercent: ask.tipPercent, tipCents: ask.tipCents, code: ask.code, giftCode: ask.giftCode, expectCents: quote.totalCents
    });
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
    const day = serviceDay().dow;
    const good = last.filter(function (l) { const i = itemOf(l.id); return i && !i.hidden && leftOf(i.id) !== 0 && !(i.pool && leftOf(i.id) === 0) && (!i.days || i.days.includes(day)); });
    if (!good.length) { put($("usual-says"), ""); say("What you had last time is not on today."); return undefined; }
    take(function () {
      choice.lines = good.map(function (l) { return { key: newKey(), id: l.id, qty: l.qty || 1, variants: l.variants || {}, options: (l.options || []).filter(optionOf) }; });
      if (good.length < last.length) counter.moved = null;
      changed();
    }).then(function () {
      openOrder();
      if (good.length < last.length) trouble("Something you had last time is not on today, so we left it off.");
    });
    return undefined;
  }
  async function askUsual(event) {
    event.preventDefault();
    const field = $("usual-email"), box = $("usual-says");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(field.value.trim())) { put(box, "That email is missing something. Look at the part after the @."); field.focus(); return; }
    put(box, "One moment");
    const answer = await core.account.link(field.value.trim());
    put(box, answer.ok ? "If we know that email, a link is on its way to it. Open it on this phone." : answer.error.message);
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
    $("go").addEventListener("click", function (event) {
      const to = $("go").getAttribute("href");
      if (to === "#order") { event.preventDefault(); openOrder(); }
      if (to === "#again") { event.preventDefault(); refresh(); }
      if (to === "#menu") { event.preventDefault(); start(); }
    });
    $("strip").addEventListener("click", openOrder);
    $("shut").addEventListener("click", closeOrder);
    sheet.addEventListener("cancel", function (event) { event.preventDefault(); closeOrder(); });
    window.addEventListener("popstate", closeOrder);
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
    const kept = core.recall("order"), me = core.recall("me");
    if (me) { ["name", "email", "phone"].forEach(function (f) { choice[f] = me[f] || ""; $(f).value = choice[f]; }); choice.remember = $("remember").checked = true; }
    if (!kept || kept.day !== core.time.today()) return;
    choice.lines = kept.lines.filter(function (l) { return itemOf(l.id); }).map(function (l) { return Object.assign({ key: newKey() }, l); });
    choice.pickup = kept.pickup;
    choice.taken = choice.lines.length > 0;
  }

  function demo() {
    if (!window.DEMO) return;
    const link = $("lunch"), at = window.DEMO.at;
    if (at) {
      put(link, "Back to the real time");
      link.href = "?at=now";
      put(link.previousElementSibling, "Demo site: sample prices, hours and address. The line and stock counts are simulated. The clock is set to " + dayOf(core.time.now()) + " " + clock(core.time.now()) + ".");
    }
    link.hidden = !at && !!(counter.sign && counter.sign.mode === "now");
  }

  document.documentElement.classList.toggle("large", parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24);
  restore();
  wire();
  $("sign").classList.add("wait");
  paintHours();
  paintBoard();
  paintMine();
  core.ready().then(refresh, function (error) {
    counter.trouble = { code: "server", message: error.message };
    paint();
  }).then(demo);

  // ---------------------------------------------------------------- 9. where paying begins

  /* The order is chosen, priced and checked. `order` is what core.order.start() takes, less its idem.
     Replace what is in here with the payment step. trouble(words) shows a refusal above the button. */
  function startOrder(order) {
    trouble("Paying online is not connected yet. Your order is saved on this phone. Call " + core.shop.phoneLabel + " and we’ll put you in the line.");
    return order;
  }
})();
