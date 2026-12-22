/* Los Güeros. The menu is one table: meats down the side, what they go in across the top, a price in every square.
   Tapping a price orders one. Its last row adds the order up, and the order itself opens right under it.

   Everything a visitor has chosen is in `state`, and every piece of the page is drawn from it, so nothing of an earlier
   choice can stay behind. The facts come from shop.js, the rules from the core, the words from words.js.

     1. small helpers    3. the table        5. the order         7. paying, and after
     2. the order, kept  4. the row below    6. the pickup time   8. the language, and starting

   The payment itself is in paystep.js, and an order that is paid in ticket.js. */
(function () {
  "use strict";

  const shown = window.SHOWN || {};
  const core = window.Core.init(window.SHOP, shown.init);
  const $ = function (id) { return document.getElementById(id); };
  const FOOD_COLUMNS = 3;

  const state = {
    lang: "en",
    lines: [],            // { uid, id, qty, options: [ids] }
    strip: null,          // the item whose row is open under the table
    editing: null,        // { uid, at: "strip" or "order", one: true when only one of several is changed }
    note: null,           // one sentence in the last row, until the next tap
    open: false,          // the order is open under the table
    step: "form",         // "form", "pay" (the payment is open) or "done" (paid: the number is there)
    sending: false,       // the order is on its way to the shop
    paying: null,         // { payment, token, quote, client, at } while the payment is open
    when: "asap",         // or a time in milliseconds
    picking: false,       // the table of times is open
    day: null,            // the day it shows
    times: null,          // the core's last answer about pickup times, or null while it is being asked
    tip: null,            // null, { percent } or { cents }
    ownTip: false,
    code: null,
    priced: null,         // the server's total, needed only with a code
    mine: null,           // { token, number, at }: an order that is paid and not picked up yet
    out: []               // ids of what has run out
  };

  const { make, press, redraw, wrong, low, plainPrice, go: bring } = window.Pieces;
  const speak = window.Pieces.speaker(core, function () { return state.lang; });
  const { nameOf, clock, dayOf } = speak;
  let uid = 0;
  let say = window.WORDS.en;
  let squares = new Map();

  /* ---------- 1. small helpers ---------- */

  const thing = function (id) { return core.shop.index.items[id]; };
  const canOrder = function () { return core.shop.order !== null; };
  function spoken(cents) { return say.dollars(Math.floor(cents / 100), cents % 100); }

  function insideOf(id, lang) {
    return ((lang || state.lang) === "es" && core.shop.es.descs[id]) || thing(id).desc;
  }

  function otherLang() { return state.lang === "en" ? "es" : "en"; }

  function meatName(meat) { return (state.lang === "es" && meat.es && meat.es.name) || meat.name; }

  function openWords() {
    if (!core.shop.hours || !Object.values(core.shop.hours).some(function (day) { return day.length; })) return "";
    const now = core.open();
    if (now.open) return say.openUntil(clock(now.until));
    return now.next ? say.closedUntil(speak.whenWords(now.next), canOrder()) : say.closed;
  }

  /* ---------- 2. the order, kept ---------- */

  function countOf(id) {
    return state.lines.reduce(function (sum, line) { return line.id === id ? sum + line.qty : sum; }, 0);
  }

  function forCore() {
    return state.lines.map(function (line) { return { id: line.id, qty: line.qty, options: line.options.slice() }; });
  }

  function quote() {
    if (!state.lines.length) return null;
    const asked = { kind: "order", lines: forCore() };
    if (state.tip) Object.assign(asked, state.tip.percent ? { tipPercent: state.tip.percent } : { tipCents: state.tip.cents });
    if (!state.code) return core.local.quote(asked);
    if (state.priced && state.priced.key === keyOf(asked)) return state.priced.quote;
    const local = core.local.quote(Object.assign({ code: state.code }, asked));
    return local.ok ? local : core.local.quote(asked);
  }

  function keyOf(asked) { return JSON.stringify([asked, state.code]); }

  /* Changes the order, unless that would make it more than the shop takes at once. */
  function changeLines(change) {
    const before = state.lines;
    state.note = null;
    state.lines = change(before.map(function (line) { return Object.assign({}, line, { options: line.options.slice() }); }))
      .filter(function (line) { return line.qty > 0; });
    const rules = core.shop.order;
    const pieces = state.lines.reduce(function (sum, line) { return sum + line.qty; }, 0);
    const cents = state.lines.reduce(function (sum, line) { return sum + line.qty * thing(line.id).priceCents; }, 0);
    const had = before.reduce(function (sum, line) { return sum + line.qty; }, 0);
    if (pieces > had && (pieces > rules.maxQty || cents > rules.maxCents)) {
      state.lines = before;
      state.note = pieces > rules.maxQty ? say.errors.pieces(rules.maxQty) : say.errors.amount(core.money(rules.maxCents));
      return false;
    }
    if (state.tip && state.tip.cents > cents) { state.tip = null; state.ownTip = false; }   // a tip is never more than the food
    if (state.step === "pay") { leavePayment(); history.back(); }                           // what is being paid for is something else now
    if (state.editing && !state.lines.some(function (line) { return line.uid === state.editing.uid; })) state.editing = null;
    if (state.strip && !countOf(state.strip)) state.strip = null;
    keep();
    askTimes();
    askTotal();
    return true;
  }

  function sameChoice(a, b) { return a.id === b.id && a.options.slice().sort().join() === b.options.slice().sort().join(); }

  /* Two lines that ended up the same become one. */
  function joined(lines) {
    return lines.reduce(function (list, line) {
      const twin = list.find(function (one) { return sameChoice(one, line); });
      if (twin) twin.qty += line.qty;
      else list.push(line);
      return list;
    }, []);
  }

  /* On this phone, for today only. Written a moment later, so that a tap never waits for it. */
  let keeping = 0;

  function keep() {
    window.clearTimeout(keeping);
    keeping = window.setTimeout(keepNow, 250);
  }

  function keepNow() {
    window.clearTimeout(keeping);
    core.remember("draft", { day: core.time.today(), lines: forCore(), when: state.when });
    keeping = 0;
  }

  window.addEventListener("pagehide", function () { if (keeping) keepNow(); });

  function kept() {
    const draft = core.recall("draft");
    if (!canOrder() || !draft || draft.day !== core.time.today()) return;
    state.lines = known(draft.lines);
    if (typeof draft.when === "number" && draft.when > core.time.now()) state.when = draft.when;
  }

  function known(lines) {
    return (Array.isArray(lines) ? lines : []).filter(function (line) { return line && thing(line.id) && !thing(line.id).hidden && !state.out.includes(line.id) && line.qty > 0; })
      .map(function (line) {
        const allowed = thing(line.id).options || [];
        return { uid: (uid += 1), id: line.id, qty: line.qty, options: (line.options || []).filter(function (id) { return allowed.includes(id); }) };
      });
  }

  function lastOrder() {
    const last = core.recall("lastOrder");
    const lines = last && canOrder() ? known(last.lines) : [];
    return lines.length ? lines : null;
  }

  /* "3 al pastor, 2 asada, 1 California". A taco is what is meant when nothing else is said. */
  function shortName(id) {
    const item = thing(id);
    if (!item.meat) return item.name === nameOf(id) && / /.test(item.name) ? item.name : low(nameOf(id));
    const row = core.shop.meats.find(function (meat) { return meat.name === item.meat; }) || { name: item.meat };
    const meat = row.isName ? meatName(row) : low(meatName(row));
    const isOnly = core.shop.items.filter(function (one) { return one.meat === item.meat; }).length === 1;
    if (isOnly || item.group === core.shop.items[0].group) return meat;
    return state.lang === "es" ? low(item.group) + " " + meat : meat + " " + low(item.group);
  }

  function inShort(lines, room) {
    const counts = new Map();
    lines.forEach(function (line) { counts.set(line.id, (counts.get(line.id) || 0) + line.qty); });
    const parts = [];
    let length = 0;
    let left = 0;
    counts.forEach(function (count, id) {
      const words = (count + " " + shortName(id)).replace(/ /g, "\u00a0");
      if (left || (parts.length && length + words.length > room)) left += count;
      else { parts.push(words); length += words.length + 2; }
    });
    return parts.join(", ") + (left ? " " + say.more(left).replace(/ /g, "\u00a0") : "");
  }

  /* ---------- 3. the table ---------- */

  const wide = window.matchMedia("(min-width: 62.5em)");
  const rows = $("rows");

  function columns() {
    return core.shop.items.reduce(function (list, item) {
      return item.meat && !item.hidden && !list.includes(item.group) ? list.concat(item.group) : list;
    }, []);
  }

  /* The rows and squares, from the shop's list. Drawn again when a price or the menu changes. */
  function drawTable() {
    squares = new Map();
    const groups = columns();
    const drinks = core.shop.items.filter(function (item) { return !item.meat && !item.hidden; });
    const lines = core.shop.meats.filter(function (meat) {
      return core.shop.items.some(function (item) { return item.meat === meat.name && !item.hidden; });
    }).map(function (meat) {
      const head = make("th", "", [make("b", "", meatName(meat)), meat.plain ? make("span", "", state.lang === "es" ? meat.es.plain : meat.plain) : null], { role: "rowheader", scope: "row" });
      return make("tr", "", [head].concat(groups.map(function (group) {
        const item = core.shop.items.find(function (one) { return one.meat === meat.name && one.group === group && !one.hidden; });
        return make("td", "", item ? square(item, group) : null, { role: "cell" });
      })), { role: "row" });
    });
    if (drinks.length) {
      lines.push(make("tr", "drinks", [make("th", "", make("b", "", say.drinks), { role: "rowheader", scope: "row" })].concat(drinks.map(function (item) {
        return make("td", "", square(item, null), { role: "cell" });
      })), { role: "row" }));
    }
    redraw(rows, lines);
    paintSquares();
  }

  /* Two faces, one on top of the other: the plain one, and the red one that spreads from the finger. Both carry the
     price and the count, so the number is right from the first frame. */
  function square(item, group) {
    const faces = ["face", "face on"].map(function (look) {
      return make("span", look, [
        group ? make("span", "col", group) : make("span", "nm", nameOf(item.id)),
        make("b"), make("i"),
        // The name in the other language keeps its room, so no square changes size when the words do.
        group ? null : make("span", "nm room", nameOf(item.id, otherLang()))
      ], { "aria-hidden": "true" });
    });
    const node = canOrder() ? press("sq", faces, "sq-" + item.id, function (event) { order(item.id, event); })
      : make("span", "sq", [make("span", "vh", nameOf(item.id) + ", " + core.moneyExact(item.priceCents)), faces[0]]);
    squares.set(item.id, { node: node, faces: faces });
    return node;
  }

  function paintSquares() {
    squares.forEach(function (one, id) {
      const count = countOf(id);
      const isOut = state.out.includes(id);
      const price = plainPrice(thing(id).priceCents);
      one.faces.forEach(function (face) {
        // On its way back to plain, the red face keeps the last count it had.
        if (count || !face.classList.contains("on")) face.querySelector("i").textContent = count || "";
        face.querySelector("b").textContent = isOut ? say.out : price;
        face.classList.toggle("many", count > 9);
      });
      one.node.classList.toggle("has", count > 0);
      one.node.classList.toggle("is-out", isOut);
      if (!canOrder()) return;
      one.node.disabled = isOut;
      one.node.setAttribute("aria-label", isOut ? say.squareOut(nameOf(id)) : say.square(nameOf(id), spoken(thing(id).priceCents), count));
    });
  }

  /* One tap, one more, the way the shop makes it. */
  function order(id, event) {
    const one = squares.get(id);
    const box = one.node.getBoundingClientRect();
    const byHand = event.detail > 0;
    const x = byHand ? event.clientX - box.left : box.width / 2;
    const y = byHand ? event.clientY - box.top : box.height / 2;
    one.node.style.setProperty("--x", x + "px");
    one.node.style.setProperty("--y", y + "px");
    one.node.style.setProperty("--far", Math.ceil(Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))) + 6 + "px");
    glide(one.node, function () {
      const isIn = changeLines(function (lines) {
        const same = lines.find(function (line) { return line.id === id && !line.options.length; });
        if (same) same.qty += 1;
        else lines.push({ uid: (uid += 1), id: id, qty: 1, options: [] });
        return lines;
      });
      if (isIn) {
        if (state.strip !== id) state.editing = null;
        state.strip = id;
      }
      paint();
      if (isIn) tell(id);
    });
  }

  function tell(id) {
    const now = quote();
    $("said").textContent = state.note || say.status(countOf(id), nameOf(id), now && now.ok ? core.moneyExact(now.subtotalCents) : core.moneyExact(0));
  }

  /* Rows make room by sliding, and what was tapped stays exactly under the finger. */
  function glide(anchor, change) {
    const moving = function () { return Array.from(document.querySelectorAll("#rows > tr:not(.strip), tfoot > tr, .order, .below, .end")); };
    const before = new Map(moving().map(function (node) { return [node, node.getBoundingClientRect().top]; }));
    const was = anchor ? anchor.getBoundingClientRect().top : 0;
    const strip = rows.querySelector(".strip");
    const stripWas = strip && strip.dataset.id;
    change();
    if (anchor && anchor.isConnected) {
      const moved = anchor.getBoundingClientRect().top - was;
      if (Math.abs(moved) > 0.5) window.scrollBy({ top: moved, behavior: "instant" });
    }
    if (window.CoreKit.still()) return;
    const timing = { duration: 160, easing: "cubic-bezier(.2,.7,.2,1)" };
    moving().forEach(function (node) {
      const from = before.get(node) - node.getBoundingClientRect().top;
      if (Math.abs(from) > 0.5 && Math.abs(from) < 600) node.animate([{ transform: "translateY(" + from + "px)" }, { transform: "none" }], timing);
    });
    const now = rows.querySelector(".strip");
    if (now && now.dataset.id !== stripWas) now.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], timing);
  }

  /* The open row under the thing that was tapped: how many, what is in it, and "Change". */
  function paintStrip() {
    const old = rows.querySelector(".strip");
    const one = state.strip && squares.get(state.strip);
    rows.querySelectorAll(".is-joined").forEach(function (cell) { cell.classList.remove("is-joined"); });
    if (!one) {
      if (old && old.contains(document.activeElement)) old.previousElementSibling.querySelector("button").focus({ preventScroll: true });
      if (old) old.remove();
      return;
    }
    const strip = old || make("tr", "strip", make("td", "", null, { role: "cell", colspan: FOOD_COLUMNS + 1 }), { role: "row" });
    strip.dataset.id = state.strip;
    const row = one.node.closest("tr");
    if (row.nextSibling !== strip) row.after(strip);
    one.node.parentElement.classList.add("is-joined");
    redraw(strip.firstChild, state.lines.filter(function (line) { return line.id === state.strip; }).map(function (line) { return lineRow(line, "strip"); }),
      function () { return one.node; });
  }

  /* ---------- a line, the same in the strip and in the order ---------- */

  function lineRow(line, at) {
    const isOrder = at === "order";
    const name = nameOf(line.id);
    const key = at + "-" + line.uid;
    const isEditing = !!state.editing && state.editing.uid === line.uid && state.editing.at === at;
    const choice = speak.choiceWords(line.id, line.options);
    const stepper = make("span", "step", [
      press("minus", make("span", "vh", say.fewer(name)), key + "-less", function () { step(line, -1, at); }),
      make("output", "", String(line.qty)),
      press("plus", make("span", "vh", say.another(name)), key + "-more", function () { step(line, 1, at); })
    ]);
    const words = isOrder ? [make("span", "what", [make("b", "", name), choice ? make("span", "", choice) : null])] : [
      choice ? make("span", "choice", choice) : null,
      // Both languages lie on top of each other, so the row keeps its height when the words change.
      make("span", "inside", [make("span", "", inside(line, state.lang)), make("span", "room", inside(line, otherLang()), { "aria-hidden": "true" })])
    ];
    const change = speak.hasChoices(line.id) ? press("link", isEditing ? say.done : say.change, key + "-change", function () { edit(line, at, isEditing); },
      { "aria-expanded": String(isEditing), "aria-label": isEditing ? null : say.changeOf(name) }) : null;
    return make(isOrder ? "li" : "div", "line" + (choice ? "" : " is-plain"), [
      stepper, ...words, isOrder ? make("b", "cost", plainPrice(line.qty * thing(line.id).priceCents)) : null, change, isEditing ? choices(line, at) : null
    ]);
  }

  /* What is in it, with a line through what is left off. */
  function inside(line, lang) {
    const off = line.options.filter(function (id) { return !speak.isSalsa(id); }).map(function (id) { return nameOf(id, lang).split(" ").slice(1).join(" "); });
    const parts = insideOf(line.id, lang).split(", ");
    return parts.reduce(function (list, part, at) {
      const isOff = off.some(function (word) { return part.includes(word); });
      return list.concat(isOff ? make("s", "", part) : part, at < parts.length - 1 ? ", " : "");
    }, []).concat(core.shop.preview ? " (" + window.WORDS[lang].sample + ")" : "");
  }

  function step(line, by, at) {
    const one = squares.get(line.id);
    glide(at === "strip" ? one.node : null, function () {
      changeLines(function (lines) {
        lines.find(function (other) { return other.uid === line.uid; }).qty += by;
        return lines;
      });
      paint();
      tell(line.id);
    });
  }

  function edit(line, at, isEditing) {
    glide(at === "strip" ? squares.get(line.id).node : null, function () {
      state.note = null;
      state.editing = isEditing ? null : { uid: line.uid, at: at, one: false };
      if (isEditing) changeLines(joined);
      paint();
    });
  }

  /* Salsa, and what to leave off. With several of one thing, for all of them or for just one. */
  function choices(line, at) {
    const item = thing(line.id);
    const key = at + "-" + line.uid;
    const isShe = item.group === "Mulita";
    const scope = line.qty > 1 ? make("div", "scope", [false, true].map(function (one) {
      return press("way" + (state.editing.one === one ? " is-on" : ""), one ? say.justOne(isShe) : say.allOf(line.qty, isShe), key + "-scope-" + one, function () {
        state.editing.one = one;
        paint();
      }, { "aria-pressed": String(state.editing.one === one) });
    }), { role: "group", "aria-label": say.whose }) : null;
    const groups = item.groups.map(function (group) {
      return make("fieldset", "", [make("legend", "", group.id === "salsa" ? say.salsa : say.leaveOff)].concat(group.options.map(function (id) {
        const box = make("input", "", null, { type: "checkbox", "data-k": key + "-" + id, change: function () { choose(line, id, at); } });
        box.checked = line.options.includes(id);
        return make("label", "tick", [box, make("span", "", nameOf(id))]);
      })));
    });
    return make("div", "choices", [scope].concat(groups, core.shop.preview && at === "strip" ? make("p", "sample", say.previewFull) : null));
  }

  function choose(line, option, at) {
    const isOne = state.editing.one && line.qty > 1;
    glide(at === "strip" ? squares.get(line.id).node : null, function () {
      changeLines(function (lines) {
        let own = lines.find(function (other) { return other.uid === line.uid; });
        if (isOne) {
          // One of them goes its own way, on a line of its own.
          own.qty -= 1;
          own = { uid: (uid += 1), id: own.id, qty: 1, options: own.options.slice() };
          lines.splice(lines.findIndex(function (other) { return other.uid === line.uid; }) + 1, 0, own);
        }
        own.options = own.options.includes(option) ? own.options.filter(function (id) { return id !== option; }) : own.options.concat(option);
        if (isOne) state.editing = { uid: own.uid, at: at, one: false };
        return lines;
      });
      paint();
      if (isOne) {
        const box = document.querySelector("[data-k='" + at + "-" + state.editing.uid + "-" + option + "']");
        if (box) box.focus({ preventScroll: true });
      }
    });
  }

  /* ---------- 4. the last row ---------- */

  function paintFoot() {
    const now = quote();
    const mine = state.lines.length ? null : state.mine;
    const last = state.lines.length || mine ? null : lastOrder();
    const sum = $("sum");
    let words;
    if (state.note) words = state.note;
    else if (state.lines.length) words = inShort(state.lines, wide.matches ? 130 : 48);
    else if (!canOrder()) words = [say.counter, core.shop.cashOnly ? say.cashOnly : ""].join(" ").trim();
    else if (mine) words = say.mine(mine.number, speak.whenWords(mine.at));
    else if (last) words = say.lastTime(inShort(last, wide.matches ? 120 : 30));
    else words = openWords();
    const more = !canOrder() && !state.note ? openWords() : "";
    sum.className = state.note ? "wrong" : "";
    sum.replaceChildren(make("span", "", words), more ? make("span", "more", more) : "");

    let go = null;
    if (state.lines.length) {
      go = press("go", [make("span", "", say.order), make("b", "", plainPrice(now.ok ? now.subtotalCents : 0))], "go", function () { openOrder(true); },
        { "aria-label": say.order + ", " + spoken(now.ok ? now.subtotalCents : 0) });
    } else if (mine) {
      go = press("go", make("span", "", say.myOrder), "go", function () { showMine(mine.token, null, true); });
    } else if (last) {
      go = press("go", make("span", "", say.sameAgain), "go", function () { again(last); });
    }
    redraw($("go-cell"), go);
    $("go-cell").parentElement.classList.toggle("is-alone", !go);
  }

  function again(lines) {
    changeLines(function () { return lines; });
    paint();
    openOrder(true);
  }

  /* ---------- 5. the order ---------- */

  function openOrder(isMoving) {
    if (state.step === "done") endMine();
    state.open = true;
    if (state.step === "form") {
      state.editing = null;
      askTimes();
    }
    paint();
    if (!isMoving) return;
    remember("order");
    bring($("order"), $("order-title"));
  }

  function closeOrder() {
    if (state.step === "done") endMine();
    state.open = false;
    state.editing = null;
    paint();
  }

  function paintOrder() {
    const isEmpty = !state.lines.length;
    const isForm = state.step === "form";
    $("order").hidden = !state.open;
    if (!state.open) return;
    $("bill").hidden = state.step === "done";
    $("mine").hidden = state.step !== "done";
    if (state.step === "done") return;
    $("order-title").textContent = isForm ? say.yourOrder : say.payTitle;
    $("nothing").hidden = !isEmpty;
    $("details").hidden = isEmpty || !isForm;
    $("payment").hidden = isForm;
    $("add-more").hidden = !isForm;
    $("totals").hidden = isEmpty;
    placeTotals();
    if (!isForm) {
      $("lines").replaceChildren(...state.paying.quote.lines.map(speak.fixedLine));
      $("ready").textContent = say.readyFor(speak.whenWords(state.paying.at), state.paying.client.name);
      return paintTotals();
    }
    redraw($("lines"), state.lines.map(function (line) { return lineRow(line, "order"); }), function () { return $("order-title"); });
    if (isEmpty) return;
    paintWhen();
    paintTip();
    paintTotals();
  }

  function paintTotals() {
    const now = state.paying ? state.paying.quote : quote();
    if (!now || !now.ok && !state.paying) return;
    $("totals").replaceChildren(...speak.totalRows(now, state.code));
    $("commit").textContent = state.sending ? say.working : now.dueNowCents ? say.toPayment(core.moneyExact(now.totalCents)) : say.toOrder;
  }

  function paintTip() {
    const tips = core.shop.tips;
    $("tip").hidden = !tips;
    if (!tips) return;
    const food = core.local.quote({ kind: "order", lines: forCore() });
    const isPicked = function (percent) { return !state.ownTip && (percent ? !!state.tip && state.tip.percent === percent : !state.tip); };
    const ways = [0].concat(tips.percents).map(function (percent) {
      const inside = percent ? [make("b", "", percent + "%"), make("span", "", food.ok ? plainPrice(Math.round(food.subtotalCents * percent / 100)) : "")] : make("span", "", say.noTip);
      return press("way" + (isPicked(percent) ? " is-on" : ""), inside, "tip-" + percent, function () { tipOf(percent ? { percent: percent } : null, false); }, { "aria-pressed": String(isPicked(percent)) });
    });
    ways.push(press("way" + (state.ownTip ? " is-on" : ""), make("span", "", say.otherTip), "tip-own", function () {
      tipOf(null, true);
      $("f-tip").focus();
    }, { "aria-pressed": String(state.ownTip) }));
    redraw($("tip-ways"), ways);
    $("tip-own").hidden = !state.ownTip;
  }

  function tipOf(tip, isOwn) {
    state.tip = tip;
    state.ownTip = isOwn;
    if (!isOwn) { $("f-tip").value = ""; wrong($("w-tip"), ""); }
    askTotal();
    paintOrder();
  }

  function typedTip() {
    const text = $("f-tip").value.trim().replace("$", "").replace(",", ".");
    const cents = /^\d{0,4}(\.\d{0,2})?$/.test(text) && text !== "." ? Math.round(Number(text) * 100) : NaN;
    const most = core.local.quote({ kind: "order", lines: forCore() }).subtotalCents;
    const isRight = Number.isInteger(cents) && cents <= most;
    wrong($("w-tip"), isRight ? "" : say.badTip(core.money(most)));
    state.tip = isRight && cents ? { cents: cents } : null;
    askTotal();
    paintTotals();
    return isRight;
  }

  /* With a code, only the server knows the total. Its answer replaces the one worked out here. */
  async function askTotal() {
    state.priced = null;
    if (!state.code || !state.lines.length) return null;
    const asked = { kind: "order", lines: forCore() };
    if (state.tip) Object.assign(asked, state.tip.percent ? { tipPercent: state.tip.percent } : { tipCents: state.tip.cents });
    const key = keyOf(asked);
    const got = await core.quote(Object.assign({ code: state.code }, asked));
    const mine = { kind: "order", lines: forCore() };
    if (state.tip) Object.assign(mine, state.tip.percent ? { tipPercent: state.tip.percent } : { tipCents: state.tip.cents });
    if (key !== keyOf(mine)) return null;       // the order changed while we asked
    if (got.ok) state.priced = { key: key, quote: got };
    else if (got.error.code !== "server") state.code = null;
    paintOrder();
    return got;
  }

  async function useCode() {
    const typed = $("f-code").value.trim().toUpperCase();
    wrong($("w-code"), "");
    if (!typed) return $("f-code").focus();
    state.code = typed;
    const got = await askTotal();
    if (got && !got.ok) wrong($("w-code"), say.errors[got.error.code === "server" ? "server" : "code_invalid"]);
    paintCode();
    paintOrder();
  }

  function paintCode() {
    $("code-use").textContent = state.code ? say.dropCode : say.useCode;
    $("f-code").readOnly = !!state.code;
  }

  /* ---------- 6. the pickup time ---------- */

  let asked = 0;

  async function askTimes() {
    const mine = (asked += 1);
    if (!state.open || !state.lines.length) { state.times = null; return; }
    const wanted = { lines: forCore(), wanted: state.when };
    const got = await (shown.pickup ? shown.pickup(core, wanted) : core.pickup(wanted));
    if (mine !== asked || state.step !== "form") return;    // the order changed while we asked
    if (!got.ok && got.error.code === "sold_out" && got.error.items) return ranOut(got.error.items.map(function (item) { return item.id; }));
    state.times = got;
    paintOrder();
  }

  /* What the last answer means for this order: { pickup, at, slots, words }. pickup is what order.start is given, or null. */
  function timing() {
    const got = state.times;
    if (!got) return { pickup: null, at: null, slots: [], words: "", isAsking: true };
    if (got.ok && state.when === "asap") return { pickup: "asap", at: got.readyAt, slots: got.slots, words: "" };
    if (got.ok) return { pickup: state.when, at: got.earliest, slots: got.slots, words: "" };
    const error = got.error;
    const slots = error.slots || [];
    const e = say.errors;
    if (error.code === "paused") return { pickup: null, at: null, slots: [], words: e.paused(error.until ? clock(error.until) : null) };
    if (state.when !== "asap") return { pickup: null, at: slots.length ? slots[0].start : null, slots: slots, words: typeof e[error.code] === "string" ? e[error.code] : e.server };
    if (error.code === "closed" || error.code === "slot_taken") {
      const isOpen = core.open().open;
      return { pickup: slots.length ? slots[0].start : null, at: slots.length ? slots[0].start : null, isFirst: true, slots: slots,
        words: error.code === "slot_taken" ? e.full : isOpen ? e.late : openWords() };
    }
    return { pickup: null, at: null, slots: slots, words: typeof e[error.code] === "string" ? e[error.code] : e.server };
  }

  function paintWhen() {
    const now = timing();
    const isAsap = state.when === "asap";
    const today = core.time.today();
    const soon = press("way" + (isAsap && now.pickup ? " is-on" : ""), [
      make("b", "", now.isFirst ? say.whenOpen : say.asap),
      make("span", "", now.isAsking ? say.checking : now.at === null ? "" : now.isFirst ? speak.whenWords(now.at) : say.about(clock(now.at)))
    ], "when-asap", function () { pickWhen("asap"); }, { "aria-pressed": String(isAsap), disabled: !now.isAsking && now.at === null && state.when === "asap" && !!now.words && state.times.error.code !== "server" });
    const isSet = state.when !== "asap";
    const own = press("way" + (isSet && !now.words ? " is-on" : ""), isSet
      ? [make("b", "", clock(state.when)), make("span", "", dayOf(state.when) === today ? say.today : say.tomorrow)]
      : [make("b", "", say.pickTime)], "when-own", function () { state.picking = !state.picking; paintWhen(); },
    { "aria-pressed": String(isSet), "aria-expanded": String(state.picking), "aria-controls": "times", "aria-label": isSet ? say.otherTime + ", " + clock(state.when) : null, disabled: !now.slots.length });
    redraw($("when-ways"), [soon, own]);
    $("when-ways").hidden = !now.isAsking && now.pickup === null && !now.slots.length && state.times.error.code !== "server";
    if ($("when-wrong").textContent !== now.words) wrong($("when-wrong"), now.words);
    $("when-wrong").classList.toggle("wrong", now.pickup === null);       // closed, but there is a time: that is news, not a fault
    $("commit").setAttribute("aria-disabled", String(now.pickup === null));
    paintTimes(now);
  }

  function pickWhen(when) {
    state.when = when;
    state.picking = false;
    state.times = when === "asap" ? null : state.times;
    keep();
    paintOrder();
    askTimes();
    const back = document.querySelector("[data-k='" + (when === "asap" ? "when-asap" : "when-own") + "']");
    if (back) back.focus({ preventScroll: true });
  }

  /* Another table: hours down the side, minutes across the top. A blank is a time nobody can have. */
  function paintTimes(now) {
    const place = $("times");
    if (!state.picking || !now.slots.length) { place.replaceChildren(); return; }
    const today = core.time.today();
    const days = Array.from(new Set(now.slots.map(function (slot) { return slot.date; })));
    if (!days.includes(state.day)) state.day = state.when !== "asap" && days.includes(dayOf(state.when)) ? dayOf(state.when) : days[0];
    const each = Math.max(10, core.shop.order.slotMinutes);
    const minutes = Array.from({ length: Math.ceil(60 / each) }, function (none, i) { return i * each; });
    const free = new Map();
    now.slots.filter(function (slot) { return slot.date === state.day; }).forEach(function (slot) {
      const at = core.time.parts(slot.start);
      if (at.mm % each) return;
      if (!free.has(at.hh)) free.set(at.hh, new Map());
      free.get(at.hh).set(at.mm, slot.start);
    });
    const tabs = days.length > 1 || days[0] !== today ? make("div", "days", days.map(function (day) {
      const isOn = day === state.day;
      return press("way" + (isOn ? " is-here" : ""), day === today ? say.today : say.tomorrow, "day-" + day, function () { state.day = day; paintWhen(); }, { "aria-pressed": String(isOn) });
    }), { role: "group", "aria-label": say.when }) : null;
    const lines = Array.from(free.keys()).sort(function (a, b) { return a - b; }).map(function (hour) {
      const head = clock(Array.from(free.get(hour).values())[0]).replace(/:\d+/, "");
      return make("tr", "", [make("th", "", head, { scope: "row" })].concat(minutes.map(function (minute) {
        const start = free.get(hour).get(minute);
        return make("td", "", start === undefined ? null : press("way" + (start === state.when ? " is-on" : ""), ":" + String(minute).padStart(2, "0"), "time-" + start,
          function () { pickWhen(start); }, { "aria-label": clock(start), "aria-pressed": String(start === state.when) }));
      })));
    });
    redraw(place, [tabs, make("table", "clock", make("tbody", "", lines)), make("p", "sample", say.blank)]);
  }

  /* ---------- 7. paying, and after ---------- */

  /* Each step the visitor opens is a step in the browser's history as well, so the phone's Back button closes it:
     menu, order, payment. A paid order takes the place of its payment there. */
  function remember(step, more) {
    const now = history.state || {};
    const next = Object.assign({ step: step }, more);
    if (now.step === step) return history.replaceState(next, "");
    history.scrollRestoration = "manual";
    if (now.step === "done" || (now.step === "pay" && step === "done")) history.replaceState(next, "");
    else history.pushState(next, "");
  }

  function wentBack() {
    const step = (history.state || {}).step || null;
    if (state.step === "pay" && step !== "pay") {
      leavePayment();
      paint();
      if (step) return bring($("order"), $("order-title"));
    }
    if (step === "done" && state.step !== "done") return showMine(history.state.token, null, false);
    if (step === "pay") return history.replaceState({ step: "order" }, "");      // forward again, to a payment that was closed
    if (state.open && (!step || (state.step === "done" && step === "order"))) {
      closeOrder();
      bring($("menu"), null);
    } else if (step === "order" && !state.open && state.lines.length) openOrder(false);
  }

  function typed() {
    const person = { name: $("f-name").value.trim(), email: $("f-email").value.trim(), phone: $("f-phone").value.trim() || null, lang: state.lang };
    const faults = [
      ["name", person.name ? "" : say.needName],
      ["email", !person.email ? say.needEmail : /^\S+@\S+\.\S{2,}$/.test(person.email) ? "" : say.badEmail],
      ["phone", !person.phone || /^[\d\s()+.-]{7,20}$/.test(person.phone) ? "" : say.badPhone]
    ];
    return complain(faults) ? null : person;
  }

  /* Writes what is wrong under each field and goes to the first one. True when there was something. */
  function complain(faults) {
    let first = null;
    faults.forEach(function (one) {
      const field = $("f-" + one[0]);
      wrong($("w-" + one[0]), one[1]);
      field.setAttribute("aria-invalid", String(!!one[1]));
      if (one[1] && !first) first = field;
    });
    if (first) first.focus();
    return !!first;
  }

  function refuse(words) {
    wrong($("commit-wrong"), words);
  }

  let attempt = null;      // { key, idem }: the same order sent twice is one order

  async function goOn(event) {
    event.preventDefault();
    if (state.sending) return;
    refuse("");
    wrong($("w-code"), "");
    if (!state.lines.length) return;
    if (!navigator.onLine) return refuse(say.errors.offline);
    if (state.ownTip && !typedTip()) return $("f-tip").focus();
    const now = timing();
    if (now.pickup === null) {
      refuse(now.words || say.pickFirst);
      return $("when").scrollIntoView({ block: "center" });
    }
    const client = typed();
    if (!client) return;
    const seen = quote();
    const start = Object.assign({ lines: forCore(), pickup: now.pickup, client: client },
      state.tip ? (state.tip.percent ? { tipPercent: state.tip.percent } : { tipCents: state.tip.cents }) : {}, state.code ? { code: state.code } : {});
    const key = JSON.stringify(start);

    state.sending = true;
    $("commit").setAttribute("aria-disabled", "true");
    paintTotals();
    let got = await send(start, key);
    // An earlier try of the same order waited too long to be paid. This one is new.
    if (!got.ok && got.error.code === "expired") { attempt = null; got = await send(start, key); }
    state.sending = false;
    $("commit").setAttribute("aria-disabled", "false");
    paintTotals();
    if (JSON.stringify(forCore()) !== JSON.stringify(start.lines)) return;       // changed while it was on its way. Nothing is paid
    if (!got.ok) return refused(got.error);

    core.remember("me", $("f-remember").checked ? { name: client.name, email: client.email, phone: client.phone } : null, { personal: true });
    const paying = { payment: got.payment, token: got.token, quote: got.quote, client: client, at: got.order.readyAt || got.order.pickupAt };
    if (!got.payment) return finished(paying, got);
    openPayment(paying, got.quote.totalCents === seen.totalCents ? "" : say.newTotal(core.moneyExact(got.quote.totalCents)));
  }

  function send(start, key) {
    if (!attempt || attempt.key !== key) attempt = { key: key, idem: core.idem() };
    return core.order.start(Object.assign({ idem: attempt.idem }, start));
  }

  /* The shop said no. What was typed stays, and the page goes to the place where it can be put right. */
  function refused(error) {
    const e = say.errors;
    const field = { "client.name": ["name", say.badName], "client.email": ["email", say.badEmail], "client.phone": ["phone", say.badPhone] }[error.field];
    if (error.code === "sold_out" && error.items) return tookOff(error.items);
    if (["slot_taken", "too_soon", "too_far", "closed", "paused"].includes(error.code)) {
      state.times = { ok: false, error: error };
      state.picking = !!(error.slots && error.slots.length);
      paintOrder();
      return $("when").scrollIntoView({ block: "center" });
    }
    if (error.code === "code_invalid") {
      state.code = null;
      $("code-row").hidden = false;
      $("code-open").setAttribute("aria-expanded", "true");
      paintCode();
      paintOrder();
      wrong($("w-code"), e.code_invalid);
      return $("f-code").focus();
    }
    if (error.code === "bad_request" && field) return complain([field]);
    if (error.code === "rate_limited") return refuse(e.often);
    refuse(navigator.onLine ? e.server : e.offline);
  }

  /* Some of it ran out between the choosing and the paying. What is left of a thing stays in the order. */
  function tookOff(items) {
    const some = items.filter(function (item) { return item.left > 0; });
    const none = items.filter(function (item) { return !item.left; }).map(function (item) { return item.id; });
    if (none.length) ranOut(none, true);
    some.forEach(function (item) {
      let left = item.left;
      changeLines(function (lines) {
        lines.filter(function (line) { return line.id === item.id; }).forEach(function (line) { line.qty = Math.min(line.qty, left); left -= line.qty; });
        return lines;
      });
      paint();
      refuse(say.errors.fewer(item.left, nameOf(item.id)));
    });
  }

  /* ---- the payment ---- */

  let payStep = null;

  function openPayment(paying, words) {
    state.paying = paying;
    state.step = "pay";
    state.open = true;
    state.picking = false;
    paint();
    wrong($("pay-news"), words);
    remember("pay");
    bring($("order"), $("order-title"));
    payStep = window.PayStep(core, $("pay-step"), {
      payment: paying.payment, lang: function () { return state.lang; }, what: "order", token: paying.token, cents: paying.payment.amountCents, terms: true,
      back: { words: function () { return say.changeOrder; }, go: function () { history.back(); } },
      onPaid: function (answer) { finished(paying, answer); },
      onOver: function (code) {
        attempt = null;
        leavePayment();
        history.back();
        paint();
        refuse(say.over[code]);
        if (code === "undone") takeStock();
        $("commit-wrong").scrollIntoView({ block: "center" });
      }
    });
  }

  function leavePayment() {
    if (payStep) payStep.end();
    payStep = null;
    state.paying = null;
    state.step = "form";
    askTimes();
  }

  /* ---- paid ---- */

  /* The order is with the shop. The table is clear again, and next time the same is one tap away. */
  function finished(paying, answer) {
    const order = answer.order;
    core.remember("lastOrder", { lines: order.lines.map(function (line) { return { id: line.id, qty: line.qty, options: line.options.map(function (one) { return one.id; }) }; }) });
    window.clearTimeout(keeping);
    keeping = 0;
    core.remember("draft", null);
    attempt = null;
    if (payStep) payStep.end();
    payStep = null;
    Object.assign(state, { lines: [], strip: null, editing: null, note: null, when: "asap", picking: false, times: null, tip: null, ownTip: false, code: null, priced: null, paying: null });
    ["tip", "code"].forEach(function (name) { $("f-" + name).value = ""; });
    paintCode();
    showMine(paying.token, order, true, paying.client ? paying.client.email : null);
  }

  let ticket = null;

  /* The paid order, in the place of the form. `order`: when it was paid a moment ago. */
  function showMine(token, order, isMoving, email) {
    if (ticket) ticket.end();
    state.step = "done";
    state.open = true;
    if (order) keepMine(token, order);
    paint();
    if (isMoving) remember("done", { token: token });
    ticket = window.Ticket(core, $("mine"), {
      token: token, order: order, isNew: !!order, email: email, lang: function () { return state.lang; },
      onChange: function (now) { keepMine(token, now); paintFoot(); }
    });
    if (isMoving) bring($("order"), $("mine").querySelector("h2"));
  }

  function endMine() {
    if (ticket) ticket.end();
    ticket = null;
    state.step = "form";
  }

  /* The number stays on the page until the food is picked up, so the way back to it is one tap. The link in it opens the
     order to whoever has it. So it is kept for this tab only, or on the phone when "Remember me" was ticked. */
  function keepMine(token, order) {
    const isOpen = ["received", "making", "ready"].includes(order.status);
    state.mine = isOpen ? { token: token, number: order.number, at: order.readyAt || order.pickupAt } : null;
    core.remember("mine", core.recall("me") ? state.mine : null, { personal: true });
    try { sessionStorage.setItem(core.shop.id + "-mine", JSON.stringify(state.mine)); } catch (err) { /* a private window: then the email has the link */ }
  }

  function keptMine() {
    let mine = core.recall("mine");
    try { mine = mine || JSON.parse(sessionStorage.getItem(core.shop.id + "-mine")); } catch (err) { /* the same */ }
    return mine && mine.number && mine.at > core.time.now() - 2 * 3600000 ? mine : null;
  }

  /* Back from the bank's own page. */
  async function afterBank() {
    const got = await core.pay.resume();
    if (!got) return;
    const kept = got.kept || {};
    if (got.ok && got.order) return finished({ token: kept.token }, got);
    const now = quote();
    if (got.payment && now && now.ok) {
      return openPayment({ payment: got.payment, token: kept.token, quote: now, client: { name: $("f-name").value }, at: timing().at || core.time.now() }, say.pay_.declined);
    }
    history.replaceState(state.lines.length ? { step: "order" } : null, "");
    if (state.lines.length) openOrder(false);
    refuse(say.over.failed);
  }

  /* Things that ran out leave the order, and the page says which. */
  function ranOut(ids, isPaying) {
    const gone = state.lines.filter(function (line) { return ids.includes(line.id); }).map(function (line) { return nameOf(line.id); });
    state.out = Array.from(new Set(state.out.concat(ids)));
    glide(null, function () {
      if (gone.length) {
        changeLines(function (lines) { return lines.filter(function (line) { return !ids.includes(line.id); }); });
        state.note = say.errors[isPaying ? "ranOutPaying" : "ranOut"](low(Array.from(new Set(gone)).join(", ")));
        $("said").textContent = state.note;
      }
      paint();
    });
    if (gone.length && state.open) refuse(state.note);
  }

  /* ---------- 8. the language, and starting ---------- */

  function paint() {
    paintSquares();
    paintStrip();
    paintFoot();
    paintOrder();
  }

  function paintWords() {
    say = window.WORDS[state.lang];
    window.Pieces.paintWords(state.lang);
    document.title = say.title;
    ["name", "email", "phone", "tip", "code"].forEach(function (name) { wrong($("w-" + name), ""); });
    refuse("");
    state.note = null;
    paintHours();
    drawTable();
    wrong($("pay-news"), "");
    paintCode();
    paint();
    if (payStep) payStep.words();
    if (ticket) ticket.words();
  }

  function paintHours() {
    const place = $("hours");
    const week = core.shop.hours;
    const today = core.time.parts(core.time.now()).dow;
    const isThere = !!week && Object.values(week).some(function (day) { return day.length; });
    place.hidden = !isThere;
    if (!isThere) return;
    const at = function (minutes) { return clock(core.time.toMs(core.time.today(), minutes)); };
    $("week").replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map(function (day) {
      const ranges = (week[day] || []).map(function (range) { return say.to(at(range[0]), at(range[1])); });
      const name = say.days[day];
      return make("div", day === today ? "is-today" : "", [
        make("dt", "", [make("span", "", name.charAt(0).toUpperCase() + name.slice(1)), day === today ? make("span", "now", say.today) : null]),
        make("dd", "", ranges.length ? ranges.join(", ") : say.shut)
      ]);
    }));
  }

  /* On a desk the total stays in sight next to the form. On a phone it comes right before the button. */
  function placeTotals() {
    if (wide.matches || state.step === "pay") $("lines").after($("totals"));
    else ($("total-spot") || $("commit-wrong")).before($("totals"));      // the sentence about samples is gone once the shop is public
  }

  function takeStock() {
    core.catalog().then(function (got) {
      if (!got.ok) return;
      const out = Object.keys(got.stock || {}).filter(function (id) { return got.stock[id].soldOut; });
      const fresh = out.filter(function (id) { return !state.out.includes(id); });
      state.out = out;
      if (state.step !== "pay" && fresh.some(countOf)) ranOut(fresh);      // while paying, the last one may be this order's own
      else paint();
    });
  }

  /* The menu is up and can be tapped. What needs the shop's own state, like what has run out, waits for a pause. */
  function whenQuiet(task) {
    let timer = 0;
    const wait = function () {
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        window.removeEventListener("pointerdown", wait);
        task();
      }, 900);
    };
    window.addEventListener("pointerdown", wait, { passive: true });
    wait();
  }

  function start() {
    const me = core.recall("me");
    const again = core.recall("again");
    state.lang = window.Pieces.firstLanguage(core);
    state.mine = canOrder() ? keptMine() : null;
    kept();
    if (!core.shop.preview) document.querySelectorAll(".preview, .sample").forEach(function (node) { node.remove(); });
    $("find-order").hidden = !canOrder();
    $("find-order").href = window.Pieces.orderPage();
    $("owner").hidden = !core.shop.preview;
    window.Pieces.shopLinks(core.shop);
    $("pickup").hidden = !canOrder();
    paintWords();
    window.Turn.button($("lang"), {
      flip: function () { state.lang = otherLang(); paintWords(); },
      done: function () { core.remember("lang", state.lang); }
    });

    if (me) {
      ["name", "email", "phone"].forEach(function (name) { $("f-" + name).value = me[name] || ""; });
      $("f-remember").checked = true;
    } else if (core.account.signedIn()) {
      core.account.me().then(function (got) {
        if (got.ok) ["name", "email", "phone"].forEach(function (name) { if (!$("f-" + name).value) $("f-" + name).value = got.client[name] || ""; });
      });
    }
    $("details").addEventListener("submit", goOn);
    $("f-tip").addEventListener("input", typedTip);
    $("code-open").addEventListener("click", function () {
      const isOpen = $("code-row").hidden;
      $("code-row").hidden = !isOpen;
      this.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) $("f-code").focus();
    });
    $("code-use").addEventListener("click", function () {
      if (!state.code) return useCode();
      state.code = null;
      state.priced = null;
      $("f-code").value = "";
      paintCode();
      paintOrder();
    });
    $("f-code").addEventListener("keydown", function (event) {
      if (event.key === "Enter") { event.preventDefault(); if (!state.code) useCode(); }
    });

    placeTotals();
    wide.addEventListener("change", function () { placeTotals(); paintFoot(); });
    window.addEventListener("offline", function () { state.note = say.errors.offline; paintFoot(); });
    window.addEventListener("online", function () { state.note = null; refuse(""); paintFoot(); });
    // "About 12:25 PM" moves on while someone is choosing, and a pause in the kitchen ends.
    window.setInterval(function () {
      if (document.hidden) return;
      if (!state.lines.length) paintFoot();
      else if (state.open && state.step === "form" && !state.sending) askTimes();
    }, 60000);

    // Moving about in the page is not a step to go back from.
    [["add-more", "menu"], ["address", "find-us"]].forEach(function (pair) {
      $(pair[0]).addEventListener("click", function (event) {
        event.preventDefault();
        bring($(pair[1]), null);
      });
    });
    window.addEventListener("popstate", wentBack);
    startAt(again);
    afterBank();

    core.on("catalog", function () { drawTable(); paintHours(); paint(); });
    core.on("stock", takeStock);
    whenQuiet(takeStock);
  }

  /* Where the visitor was: "Same again" from the page with their orders, a reload, or the first time here. */
  function startAt(again) {
    const was = history.state || {};
    if (again) {
      core.remember("again", null);
      changeLines(function () { return known(again.lines); });
      state.note = again.dropped && again.dropped.length ? say.dropped(again.dropped.map(function (one) { return nameOf(one.id, null, one.name); }).join(", ")) : null;
      if (state.lines.length) return openOrder(true);
    }
    if (was.step === "done" && was.token) return showMine(was.token, null, false);
    if (was.step && !state.lines.length) return history.replaceState(null, "");
    if (was.step === "pay" && /[?&](payment|setup)_intent=/.test(location.search)) return null;   // afterBank knows more
    if (was.step) { history.replaceState({ step: "order" }, ""); openOrder(false); }
    return null;
  }

  start();
})();
