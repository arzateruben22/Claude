/* The client book of the owner console: finding somebody, one client in full, photos, joining two records, bringing a
   list over from another system, gift cards and prepaid codes, packs and plans sold at the desk.
   It needs console.js, which loads it the first time one of its screens is opened.

   Screens:  clients                  the search, and for the owner the whole book
             client/<client id>       one person. hand.similar: others with the same phone number
             new-client               hand: { name, phone, email }, what was typed in the search
             photo/<booking or client id>     the photos of one visit, or of the person, and adding one
             people-fix, people-join, people-sell/<client id>        people-car/<client id>:<vehicle id>
             people-gifts, people-gift/<voucher id>, people-issue, people-members, people-import
             import is people-import under the name other files may link to. gifts and members belong to money.js.

   For Visit or any other screen, once this file is there:
     CoreConsole.people.photos(at, photos, { who, clientId })     before and after side by side, each with who may see it
     CoreConsole.people.bodyMap(at, question, answer)             the answer in words, and the shop's own figure when it has one
     CoreConsole.people.readTable, guessColumns, personOf, readDate       the reading of a list. Pure, tested without a page */
(function (root) {
  "use strict";

  const Console = root.CoreConsole;
  if (!Console) throw new Error("people.js: load console.js first");

  const DAY = 24 * 60 * 60 * 1000;
  const RECENT_MOST = 10;
  const IMPORT_LOT = 200;
  const IMPORT_MOST = 20000;
  const PHOTO_LINK = 4 * 60 * 1000;      // a link to a photo works for five minutes. Until then the picture stays as it is
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // ---------------------------------------------------------------------
  // 1. Words
  // ---------------------------------------------------------------------

  function given(value) { return value !== undefined && value !== null; }
  function list(value) { return Array.isArray(value) ? value : given(value) ? [value] : []; }
  function has(object, key) { return Object.prototype.hasOwnProperty.call(object || {}, key); }
  function upper(text) { return String(text || "").charAt(0).toUpperCase() + String(text || "").slice(1); }
  function lower(text) { return String(text || "").charAt(0).toLowerCase() + String(text || "").slice(1); }
  function possessive(name) { return name + (/s$/i.test(name) ? "’" : "’s"); }
  function and(names) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]; }
  function stop(text) { return /[.?]$/.test(text) ? text : text + "."; }

  /* What a client is called at the top, and in a sentence. Nobody is ever "he" or "she". */
  function nameOf(client) { return client.name || client.phone || client.email || "No name"; }
  function whoOf(at, client) { return client && client.name ? at.first(client.name) : "this client"; }

  function digits(phone) { return String(phone || "").replace(/[^\d+]/g, ""); }

  /* "Tue, Dec 8", with the year once it is long ago or far ahead. */
  function dayOf(at, ms) {
    return at.label(ms, "day") + (Math.abs(at.now() - ms) > 300 * DAY ? ", " + at.core.time.parts(ms).date.slice(0, 4) : "");
  }

  /* "Dec 8", for a column of dates that has its year above it. */
  function shortDay(at, ms) {
    const date = at.core.time.parts(ms).date.split("-").map(Number);
    return MONTHS[date[1] - 1].slice(0, 3) + " " + date[2];
  }

  /* "Dec 8", or "Dec 8, 2025" when that is not clear by itself. */
  function plainDay(at, ms) { return shortDay(at, ms) + (Math.abs(at.now() - ms) > 300 * DAY ? ", " + yearOf(at, ms) : ""); }

  function yearOf(at, ms) { return at.core.time.parts(ms).date.slice(0, 4); }

  /* " since October", and " this month" when that is when it began. */
  function sinceWords(at, ms) {
    const day = at.core.time.parts(ms).date;
    if (day.slice(0, 7) === at.today().slice(0, 7)) return " this month";
    const date = day.split("-").map(Number);
    return " since " + MONTHS[date[1] - 1] + (at.now() - ms > 330 * DAY ? " " + date[0] : "");
  }

  function cardWords(card, sample) {
    return card && card.last4 ? upper(card.brand || "Card") + " ending " + card.last4 + (sample ? " (sample)" : "") : "Card";
  }

  const WAYS = { cash: "Cash", reader: "Card reader", gift: "Gift card", credit: "A visit they had" };
  function howWords(payment) { return WAYS[payment.mode] || cardWords(payment.card); }

  const KINDS = {
    deposit: "Deposit", hold: "Hold", prepay: "Paid ahead", balance: "Paid", fee_late_cancel: "Late cancel fee", fee_no_show: "No-show fee", tip: "Tip",
    order: "Order", gift: "Gift card", pack: "Pack", plan: "Plan", code: "Prepaid codes"
  };

  function isDemo(at) { return at.core.mode === "demo"; }
  function thingOf(at, id) { return list(at.shop.services).concat(list(at.shop.items)).find(function (one) { return one.id === id; }) || null; }
  function thingName(at, id) { const found = thingOf(at, id); return found ? found.name : id || "Visit"; }

  function servicesOf(visit) { return list(visit.lines).map(function (line) { return (line.qty > 1 ? line.qty + " " : "") + line.name; }).join(", ") || "Visit"; }

  function withWho(visit) { return visit.resourceName && visit.mode !== "session" ? (visit.mode === "table" || /^(bay|table|room|van)\b/i.test(visit.resourceName) ? visit.resourceName : "With " + visit.resourceName) : ""; }

  function carName(car, isShort) {
    return [isShort ? null : car.year, car.make, car.model].filter(Boolean).join(" ") || car.plate || "A vehicle";
  }

  function isCarShop(at) { return at.shop.trade === "carcare" || list(at.shop.services).some(function (one) { return one.vehicle; }); }

  function sizesOf(at) { const found = list(at.shop.variants).find(function (one) { return one.id === "size"; }); return found ? list(found.choices) : []; }

  /* "about every 3 weeks". */
  function everyWords(days) {
    if (days < 6) return "every " + (days === 1 ? "day" : days + " days");
    if (days < 60) { const weeks = Math.round(days / 7); return weeks <= 1 ? "about once a week" : "about every " + weeks + " weeks"; }
    const months = Math.round(days / 30);
    return "about every " + (months < 2 ? "2" : months) + " months";
  }

  function mapsLink(address) {
    return "https://maps.google.com/?q=" + encodeURIComponent([address.line1, address.city, address.region, address.postal].filter(Boolean).join(", "));
  }

  function placeWords(address) {
    return [address.line1, address.line2, [address.city, address.region].filter(Boolean).join(", "), address.postal].filter(Boolean).join(", ");
  }

  // ---------------------------------------------------------------------
  // 2. The people opened here since the console was opened. Kept in the page and nowhere else: a list of names has no
  //    business in the storage of a tablet at the counter.
  // ---------------------------------------------------------------------

  const opened = new Map();     // staff id -> [{ id, name, note }]

  function recentOf(at) {
    const me = at.me.staff.id || at.me.staff.name;
    if (!opened.has(me)) opened.set(me, []);
    return opened.get(me);
  }

  function remember(at, client, note) {
    const own = recentOf(at);
    const known = own.findIndex(function (one) { return one.id === client.id; });
    if (known === 0) { own[0].name = nameOf(client); own[0].note = note; return; }
    if (known > 0) own.splice(known, 1);
    own.unshift({ id: client.id, name: nameOf(client), note: note });
    own.length = Math.min(own.length, RECENT_MOST);
  }

  function forget(at, id) {
    const own = recentOf(at);
    const known = own.findIndex(function (one) { return one.id === id; });
    if (known >= 0) own.splice(known, 1);
  }

  // ---------------------------------------------------------------------
  // 3. Clients
  // ---------------------------------------------------------------------

  const SORTS = [["recent", "Last visit"], ["name", "Name"], ["visits", "Visits"], ["spend", "Spent"]];

  /* A name typed in the header while this list is already on the screen: the frame draws the list again as it was, so
     the words are caught here on their way. */
  let fromHeader = null;
  if (root.document) {
    root.document.addEventListener("submit", function (event) {
      const box = event.target && event.target.closest ? event.target.closest(".k-top__search") : null;
      if (box) fromHeader = box.querySelector("input").value.trim();
    }, true);
  }

  function takeWords(at) {
    const words = fromHeader || (at.keep.tookHand ? null : at.hand.q);
    fromHeader = null;
    at.keep.tookHand = true;
    if (!words) return false;
    at.keep.q = words;
    at.keep.typed = Object.assign({}, at.keep.typed, { q: words });
    return true;
  }

  async function loadClients(at) {
    const keep = at.keep;
    takeWords(at);
    if (!given(keep.all)) keep.all = at.isOwner && at.wide;
    for (;;) {
      const q = keep.q || "";
      const sort = keep.sort || "recent";
      const pages = q ? 1 : keep.pages || 1;
      if (q.length < 2 && !(at.isOwner && (keep.all || q))) return { ok: true, q: q, rows: null };
      const got = { ok: true, q: q, sort: sort, rows: [], total: 0, pages: 1 };
      for (let page = 1; page <= pages; page += 1) {
        const answer = await at.ask("clients", Object.assign({ page: page }, q ? { q: q } : { sort: sort }));
        if (!answer.ok) return answer;
        got.rows = got.rows.concat(answer.rows);
        got.total = answer.total;
        got.pages = answer.pages;
        if (page >= answer.pages) break;
      }
      // Somebody typed on while this was asked: ask what stands in the box now.
      if (q === (keep.q || "") && sort === (keep.sort || "recent")) return got;
    }
  }

  /* How often they came: visits, else orders, else the times they showed a code at the counter. */
  function timesOf(at, one) {
    if (one.visits) return at.plural(one.visits, "visit");
    if (one.orders) return at.plural(one.orders, "order");
    return one.scans ? scanWords(at, one.scans) : null;
  }

  function scanWords(at, count) {
    return isCarShop(at) ? at.plural(count, "wash", "washes") : at.plural(count, "visit");
  }

  function clientRow(at, row) {
    const next = row.nextVisitAt ? plainDay(at, row.nextVisitAt) : null;
    const when = row.lastVisitAt ? "Last visit " + plainDay(at, row.lastVisitAt) + (next ? ". Next " + next : "") : next ? "First visit " + next : "No visit yet";
    const last = String(row.phone || "").replace(/\D/g, "").slice(-4);
    const times = timesOf(at, row);
    return {
      key: row.id, name: nameOf(row), note: [when + "." + (last && row.name ? " Phone ends " + last + "." : "")],
      right: at.isOwner && at.keep.sort === "spend" && !at.keep.q ? at.money(row.spentCents || 0) : times, go: ["client", row.id], chosen: at.openId === row.id
    };
  }

  function drawClients(at, data) {
    const ui = at.ui;
    const keep = at.keep;
    if (fromHeader && takeWords(at)) root.setTimeout(function () { at.again(true); }, 0);
    const typed = keep.q || "";
    const label = isCarShop(at) ? "A name, phone number or plate" : "A name, phone number or email";
    const box = ui.search({ label: label, on: function (text) { if (text === (keep.q || "")) return; keep.q = text; at.again(true); } });
    if (!keep.focused) {
      keep.focused = true;
      root.setTimeout(function () { if (box.isConnected && /^#\/clients$/.test(root.location.hash) && !root.document.querySelector("dialog[open]")) box.control.focus({ preventScroll: true }); }, 0);
    }
    const body = [ui.el("h1", { tabindex: "-1" }, "Clients"), box];
    const recent = recentOf(at);
    const recentRows = function (chosen) {
      return ui.rows(recent.map(function (one) { return { key: "again-" + one.id, name: one.name, note: one.note, go: ["client", one.id], chosen: chosen && at.openId === one.id }; }));
    };
    if (!data.rows) {
      if (typed.length === 1) body.push(ui.soft("Type one more letter."));
      else if (recent.length) body.push(ui.head("Opened here today"), recentRows(true));
      else body.push(ui.soft("Nobody was opened here yet. Two letters are enough."));
    } else if (!data.rows.length) {
      body.push(ui.p(data.q ? "Nobody by that name. Add them?" : "Nobody is in the book yet. Everyone who books is added by itself."));
    } else {
      if (data.q) body.push(ui.soft(data.total > data.rows.length ? data.total + " people fit. Here are the first " + data.rows.length + "." : at.plural(data.total, "person", "people") + "."));
      else {
        body.push(ui.el("div.k-wordrow", { role: "group", "aria-label": "In this order" }, SORTS.map(function (one) {
          return ui.word({ key: "sort-" + one[0], say: one[1], on: (keep.sort || "recent") === one[0], open: function () { keep.sort = one[0]; keep.pages = 1; at.again(true); } });
        })));
      }
      body.push(ui.rows(data.rows.map(function (row) { return clientRow(at, row); })));
      if (!data.q && data.pages > (keep.pages || 1)) body.push(ui.buttons([{ key: "more", say: "Show " + Math.min(50, data.total - data.rows.length) + " more", open: function () { keep.pages = (keep.pages || 1) + 1; return at.again(true); } }]));
    }
    const tools = bookTools(at);
    if (!at.wide && !typed) {
      if (at.isOwner && !keep.all) body.push(ui.rows([{ key: "all", name: "Everyone, by last visit", open: function () { keep.all = true; at.again(true); } }]));
      if (tools.length) body.push(ui.head("More in the book"), ui.rows(tools));
    }
    // On a desktop the middle is free until somebody is opened: what else the book can do stands there.
    const none = !at.wide ? null : [
      ui.el("h1", { tabindex: "-1" }, data.rows && !data.q ? at.plural(data.total, "person", "people") + " in the book" : "The book"),
      recent.length ? [ui.head("Opened here today"), recentRows(false)] : ui.soft("Pick somebody at the left, or type a name."),
      tools.length ? [ui.head("More in the book"), ui.rows(tools)] : null
    ];
    return { title: "Clients", body: body, none: none, slab: { say: "Add a client", go: ["new-client", null, { hand: guessTyped(typed) }] } };
  }

  /* What was typed in the search is most likely what the new client is called, or their number. */
  function guessTyped(text) {
    if (!text) return {};
    if (/@/.test(text)) return { email: text };
    return /^[\d\s()+.-]{5,}$/.test(text) ? { phone: text } : { name: text };
  }

  function sellsCodes(at) { return !!(at.shop.queue && list(at.shop.queue.lanes).length) && list(at.shop.items).some(function (one) { return one.sell !== false && !one.hidden; }); }
  function sellsAnything(at) { return list(at.shop.packs).length > 0 || list(at.shop.plans).length > 0 || sellsCodes(at); }
  function hasVouchers(at) { return !!at.shop.gift || sellsCodes(at) || list(at.shop.packs).concat(list(at.shop.plans)).some(function (one) { return one.asCode; }); }

  function bookTools(at) {
    return [
      hasVouchers(at) ? { key: "gifts", name: at.shop.gift ? "Gift cards" + (sellsCodes(at) ? " and codes" : "") : "Codes", note: at.isOwner ? "Look one up, send it again, correct it" : "Look one up", go: ["people-gifts"] } : null,
      list(at.shop.plans).length ? { key: "members", name: "Members", note: "Who has a plan, and what is left on it", go: ["people-members"] } : null,
      at.isOwner ? { key: "import", name: "Bring in a client list", note: "From another booking system", go: ["people-import"] } : null
    ].filter(Boolean);
  }

  // ---------------------------------------------------------------------
  // 4. One client
  // ---------------------------------------------------------------------

  /* The links to photos are new with every answer and the pictures are not. The first link stays while it works, so that
     nothing flickers and nothing is fetched twice. */
  function steadyLinks(at, photos) {
    const kept = at.keep.links = at.keep.links || {};
    const now = Date.now();
    list(photos).forEach(function (photo) {
      if (!photo.url) return;
      const known = kept[photo.id];
      if (known && now - known.at < PHOTO_LINK) photo.url = known.url;
      else kept[photo.id] = { url: photo.url, at: now };
    });
  }

  async function loadClient(at) {
    const got = await at.ask("client.get", { id: at.id });
    if (got.ok) {
      steadyLinks(at, got.photos);
      got.upcoming.concat(got.visits).forEach(function (visit) { steadyLinks(at, visit.photos); });
    }
    return got;
  }

  function storyOf(at, data) {
    const totals = data.totals;
    const count = totals.visits + (totals.scans || 0);
    const came = and([totals.visits ? at.plural(totals.visits, "visit") : null, totals.scans ? scanWords(at, totals.scans) : null, totals.orders ? at.plural(totals.orders, "order") : null].filter(Boolean));
    const last = Math.max(totals.lastVisitAt || 0, data.client.lastVisitAt || 0);
    if (!came) return last ? "Last visit " + plainDay(at, last) + ", before this book." : data.upcoming.length ? "First visit coming up." : "No visit yet.";
    if (count + totals.orders === 1) return came + (last ? ", on " + plainDay(at, last) : "") + ".";
    return came + (count > 1 ? sinceWords(at, totals.firstVisitAt) : "") + "." + (last ? " Last one " + plainDay(at, last) + "." : "");
  }

  function habitOf(at, data) {
    const totals = data.totals;
    if (totals.visits + (totals.scans || 0) < 3) return null;
    const usual = totals.usualService && totals.usualService.times > 1 ? totals.usualService.name : null;
    const person = totals.usualPerson && totals.usualPerson.times > 1 && isPerson(at, totals.usualPerson.id) ? " with " + totals.usualPerson.name : "";
    const often = totals.everyDays && !/\bevery\b|\bweek|\bmonth/i.test(data.client.summary || "") ? everyWords(totals.everyDays) : null;
    if (usual) return "Usually " + usual + person + (often ? ", " + often : "") + ".";
    return often ? "Comes " + often + (person ? ", mostly" + person : "") + "." : null;
  }

  function isPerson(at, resourceId) {
    const found = list(at.shop.resources).find(function (one) { return one.id === resourceId; });
    return !!found && (found.kind || "staff") === "staff";
  }

  function drawClient(at, data) {
    const ui = at.ui;
    const el = ui.el;
    const client = data.client;
    const who = whoOf(at, client);
    const totals = data.totals;
    const call = digits(client.phone);
    remember(at, client, timesOf(at, totals) || "No visit yet");
    const missed = totals.noShows > 1 ? "Missed " + totals.noShows + " of " + (totals.visits + totals.noShows) + " visits." : null;
    const similar = list(at.hand.similar).filter(function (one) { return one.id !== at.id; });
    const facts = [vehiclesPart(at, data), cardPart(at, data), valuePart(at, data, who), aboutPart(at, data, who)];
    const isBeside = at.cols === 3;
    return {
      title: nameOf(client),
      slab: Object.assign(bookAction(at, data, who), { other: function () { return otherRows(at, data, who); } }),
      side: isBeside ? { title: "About " + who, body: facts } : null,
      body: [
        el("h1.k-name", { tabindex: "-1" }, nameOf(client)),
        el("p", storyOf(at, data), " ", habitOf(at, data), missed ? " " + missed : null),
        client.summary ? el("p.is-strong", client.summary) : null,
        call || client.email ? ui.buttons([call ? { say: "Call", href: "tel:" + call } : null, call ? { say: "Text", href: "sms:" + call } : null, client.email ? { say: "Email", href: "mailto:" + encodeURIComponent(client.email).replace(/%40/g, "@") } : null], "k-reach") : null,
        ui.slabSpot(),
        similar.length ? sameWords(at, client, similar) : null,
        owedPart(at, data),
        comingPart(at, data),
        notesPart(at, data, who),
        isBeside ? null : vehiclesPart(at, data),
        photosPart(at, data, who),
        visitsPart(at, data, who),
        ordersPart(at, data),
        formsPart(at, data),
        isBeside ? null : [cardPart(at, data), valuePart(at, data, who)],
        paymentsPart(at, data),
        isBeside ? null : aboutPart(at, data, who),
        endPart(at, data, who)
      ]
    };
  }

  /* What comes next for this person: a visit to book, at a shop with a line a wash to use or to sell, else an order. */
  function bookAction(at, data, who) {
    const client = data.client;
    if (list(at.shop.services).some(function (one) { return !one.hidden; })) return { say: "Book " + who, go: ["book", null, { hand: { clientId: client.id, name: client.name } }] };
    const ready = useLane(at) ? usableOf(data)[0] : null;
    if (ready) return { say: "Use a wash", open: function () { useSlip(at, ready, who); } };
    if (useLane(at) && sellsAnything(at)) return { say: sellWords(at), go: ["people-sell", at.id, { hand: { client: briefOf(client) } }] };
    return { say: "Take an order for " + who, go: ["take-order", null, { hand: { clientId: client.id, name: client.name } }] };
  }

  /* The codes and passes that still hold a use. */
  function usableOf(data) {
    return data.vouchers.filter(function (one) { return one.status === "active" && (one.kind === "pass" || one.usesLeft > 0); });
  }

  function sameWords(at, client, similar) {
    return similar.map(function (one) {
      const name = one.name || one.email || "Another client";
      return at.ui.el("div.k-section.k-taken", at.ui.p(name + " has the same phone number. A family, or the same person twice."),
        at.ui.buttons([{ say: "Open " + (one.name ? at.first(one.name) : "it"), go: ["client", one.id] }, at.isOwner ? { say: "Make them one client", go: ["people-join", client.id, { hand: { goneId: one.id } }] } : null]));
    });
  }

  function owedPart(at, data) {
    if (!data.totals.unpaidCents) return null;
    const open = data.visits.filter(function (visit) { return visit.due > 0 && visit.status !== "cancelled"; });
    return at.ui.el("div.k-section", at.ui.el("p.is-alert.is-strong", at.exact(data.totals.unpaidCents) + " is not paid yet."),
      at.ui.rows(open.slice(0, 3).map(function (visit) { return { key: "owed-" + visit.id, name: dayOf(at, visit.start) + ". " + servicesOf(visit), right: at.exact(visit.due), go: ["checkout", visit.id] }; })));
  }

  function comingPart(at, data) {
    if (!data.upcoming.length) return null;
    return [at.ui.head("Coming up"), at.ui.rows(data.upcoming.map(function (visit) {
      const open = list(visit.forms).filter(function (form) { return !form.done; });
      return {
        key: "next-" + visit.id, name: at.label(visit.start, "day") + ", " + at.label(visit.start, "time"),
        note: [servicesOf(visit) + (withWho(visit) ? ". " + withWho(visit) : ""), visit.note ? "They wrote: " + visit.note : null].concat(open.map(function (form) { return form.name + ": not filled in yet"; })),
        right: visit.due > 0 ? at.exact(visit.due) + " due" : visit.held > 0 ? at.money(visit.held) + " held" : visit.paid > 0 ? "Paid" : null, go: ["visit", visit.id]
      };
    }))];
  }

  // ---------------------------------------------------------- notes

  function notesPart(at, data, who) {
    const ui = at.ui;
    const prefs = prefsOf(at, data.client);
    const keep = at.keep;
    const save = async function () {
      const text = box.read();
      if (text === undefined) return null;
      keep.noteIdem = keep.noteIdem || at.core.idem();
      const got = await at.ask("client.note.add", { clientId: at.id, body: text, pinned: pin.read() === true, idem: keep.noteIdem });
      if (!got.ok) return got;
      keep.noteIdem = null;
      delete keep.typed.note;
      delete keep.typed.pin;
      at.said("Saved " + at.label(at.now(), "time") + ".", { word: "Undo", do: function () { return at.ask("client.note.remove", { id: got.note.id }); } });
      return got;
    };
    const box = ui.box({ name: "note", label: "What should the next person know?", help: upper(who) + " never sees this.", type: "long", rows: 2, max: 4000, need: "Write something first.", on: function (text) { more.hidden = !text; } });
    const pin = ui.box({ name: "pin", label: "Keep it at the top", help: "It is shown before every visit.", type: "check" });
    const more = ui.el("div", { hidden: !(keep.typed && keep.typed.note) }, pin, ui.buttons([{ key: "save-note", say: "Save the note", doing: "Saving", do: save }]));
    return [
      ui.head("Notes"),
      prefs.length ? ui.el("p.is-strong", prefs.map(stop).join(" ")) : null,
      data.notes.length ? ui.el("ul.k-notes", data.notes.map(function (note) { return noteLine(at, note); })) : null,
      box, more
    ];
  }

  function prefsOf(at, client) {
    return list(at.shop.preferences).filter(function (one) { return client.prefs && client.prefs[one.id] === true; }).map(function (one) { return one.label; });
  }

  function noteLine(at, note) {
    const ui = at.ui;
    const mine = note.by && note.by.id === at.me.staff.id;
    const remove = async function () {
      const got = await at.ask("client.note.remove", { id: note.id });
      if (got.ok) at.said("The note is gone.", { word: "Undo", do: function () { return at.ask("client.note.add", { clientId: at.id, body: note.body, pinned: note.pinned, idem: at.core.idem() }); } });
      return got;
    };
    return ui.el("li", { "data-row": "note-" + note.id },
      ui.el("p", { class: note.pinned ? "is-strong" : null }, note.body),
      ui.el("p.k-notes__by", ui.el("span", [note.by && note.by.name, dayOf(at, note.createdAt)].filter(Boolean).join(", ") + (note.pinned ? ". At the top" : "")),
        at.isOwner || mine ? ui.word({ key: "drop-" + note.id, say: "Remove", label: "Remove this note", doing: "Removing", do: remove }) : null));
  }

  // ---------------------------------------------------------- visits

  function visitsPart(at, data, who) {
    const ui = at.ui;
    const visits = data.visits;
    if (!visits.length) return null;
    const most = at.keep.allVisits ? visits.length : 12;
    const shown = visits.slice(0, most);
    const years = new Set(shown.map(function (visit) { return yearOf(at, visit.start); }));
    const rows = [];
    let year = null;
    shown.forEach(function (visit, i) {
      const own = yearOf(at, visit.start);
      if (years.size > 1 && own !== year) rows.push(ui.el("li.k-year", { "data-row": "year-" + own }, own));
      year = own;
      rows.push(visitRow(at, visit, who, i === 0));
    });
    return [ui.head("Visits"), ui.rows(rows, { class: "k-ledger" }),
      visits.length > most ? ui.buttons([{ key: "all-visits", say: "Show all " + visits.length, open: function () { at.keep.allVisits = true; at.redraw(); } }]) : null];
  }

  function visitRow(at, visit, who, isOpen) {
    const off = visit.status === "cancelled" ? "Canceled" : visit.status === "no_show" ? "Didn’t show up" : null;
    const line = visit.visitNotes || list(visit.visit).filter(function (one) { return typeof one.value === "string" && one.value; }).map(function (one) { return one.value; })[0] || null;
    const state = at.keep.folds || {};
    const open = given(state["visit-" + visit.id]) ? state["visit-" + visit.id] : isOpen;
    return at.ui.fold({
      key: "visit-" + visit.id, left: shortDay(at, visit.start), name: servicesOf(visit), soft: !!off, isOpen: isOpen,
      // Unfolded, the note stands in full underneath.
      note: [off, withWho(visit), open ? null : line].filter(Boolean),
      right: off ? "" : at.isOwner && visit.paid + visit.due ? at.money(visit.paid + visit.due) : null,
      body: function () { return visitBody(at, visit, who); }
    });
  }

  function visitBody(at, visit, who) {
    const ui = at.ui;
    const shown = at.keep.photosShown || [];
    const out = [];
    if (visit.note) out.push(ui.p("They wrote: " + visit.note));
    if (visit.visitNotes) out.push(record(at, "What we wrote down", visit.visitNotes, null));
    list(visit.visit).forEach(function (field) {
      const question = list(at.shop.visitFields).find(function (one) { return one.id === field.id; }) || {};
      out.push(record(at, field.label, field.type === "map" ? bodyMap(at, question, field.value) : valueWords(question, field.value), field.toClient ? who + " can see this" : null));
    });
    questionsOf(at, visit).forEach(function (question) {
      const answer = (visit.answers || {})[question.id];
      if (!given(answer) || answer === "") return;
      out.push(record(at, question.label, question.type === "map" ? bodyMap(at, question, answer) : valueWords(question, answer), null));
    });
    // The newest photos already stand above, in their own part of the page.
    if (list(visit.photos).length) out.push(shown.includes(visit.id) ? ui.p(at.plural(visit.photos.length, "photo") + ", above.") : photoGrid(at, visit.photos, { who: who, clientId: at.id }));
    out.push(visitBill(at, visit));
    if (visit.cancelReason) out.push(ui.p("Why it was canceled: " + visit.cancelReason));
    out.push(ui.buttons([
      { key: "open-" + visit.id, say: "Open the visit", go: ["visit", visit.id] },
      visit.status === "cancelled" || visit.status === "no_show" ? null : { key: "photo-" + visit.id, say: "Add a photo", go: ["photo", visit.id, { hand: { bookingId: visit.id, clientId: at.id }, under: "clients" }] }
    ]));
    return out;
  }

  function record(at, label, value, seen) {
    return at.ui.el("div.k-record", at.ui.el("p.k-record__label", label, seen ? ". " + seen : null), typeof value === "string" ? at.ui.el("p", value) : value);
  }

  function questionsOf(at, visit) {
    const ids = list(visit.lines).map(function (line) { return line.id; });
    const seen = new Set();
    return list(at.shop.services).filter(function (one) { return ids.includes(one.id); }).reduce(function (all, one) { return all.concat(list(one.questions)); }, [])
      .filter(function (one) { const fresh = !seen.has(one.id); seen.add(one.id); return fresh; });
  }

  function choiceName(choices, id) {
    const found = list(choices).find(function (one) { return (given(one.id) ? one.id : one) === id; });
    return found ? found.name || found.label || found : String(id);
  }

  function valueWords(question, value) {
    if (value === true) return "Yes";
    if (value === false) return "No";
    if (value && typeof value === "object" && !Array.isArray(value)) return mapWords(question, value);
    return list(value).map(function (one) { return choiceName(question.choices, one); }).join(", ");
  }

  function visitBill(at, visit) {
    const ui = at.ui;
    if (visit.status === "cancelled" || visit.status === "no_show" || !(visit.paid + visit.due)) return paidWords(at, visit);
    const quote = visit.quote || {};
    const rows = list(visit.lines).map(function (line) {
      const names = function (of) { return list(of).map(function (one) { return one.name; }).join(", "); };
      const extra = [names(line.variants), names(line.options) ? "with " + names(line.options) : null].filter(Boolean).join(", ");
      return [(line.qty > 1 ? line.qty + " " : "") + line.name, line.totalCents, extra ? { note: extra } : null];
    });
    list(visit.extras).forEach(function (extra) { rows.push([(extra.qty > 1 ? extra.qty + " " : "") + extra.name, given(extra.totalCents) ? extra.totalCents : extra.cents * (extra.qty || 1)]); });
    if (quote.discountCents) rows.push([quote.discountLabel || "Discount", -quote.discountCents]);
    if (quote.taxCents) rows.push(["Tax", quote.taxCents]);
    // One line and nothing else is its own total, and that stands in the row above.
    if (rows.length === 1) return [rows[0][2] ? ui.p(upper(rows[0][2].note) + ".") : null, paidWords(at, visit)];
    return [ui.bill(rows.concat([["Together", visit.paid + visit.due]]), { class: "k-bill--small" }), paidWords(at, visit)];
  }

  function paidWords(at, visit) {
    const paid = list(visit.receipts).filter(function (one) { return one.status === "succeeded" && one.kind !== "card_setup" && one.amountCents > 0; });
    const tip = paid.reduce(function (sum, one) { return sum + (one.tipCents || 0); }, 0);
    const back = paid.reduce(function (sum, one) { return sum + (one.refundedCents || 0); }, 0);
    const out = paid.filter(function (one) { return one.amountCents > (one.tipCents || 0); }).map(function (one) {
      return (KINDS[one.kind] && !["prepay", "balance"].includes(one.kind) ? KINDS[one.kind] + " " : "Paid ") + at.exact(one.amountCents - (one.tipCents || 0)) + ", " + lowerWay(howWords(one)) + ".";
    });
    if (tip) out.push("Tip " + at.exact(tip) + ".");
    if (back) out.push(at.exact(back) + " went back.");
    if ((visit.quote || {}).creditUsed) out.push("Paid with a visit they had.");
    if (visit.due > 0 && visit.status !== "cancelled") out.push(at.exact(visit.due) + " is not paid.");
    return out.length ? at.ui.p(out.join(" ")) : null;
  }

  function lowerWay(words) { return /^(Cash|Card reader|Gift card)$/.test(words) ? lower(words) : words; }

  // ---------------------------------------------------------- the body map

  /* "Neck, firm. Feet, stay off." */
  function mapWords(question, answer) {
    if (!answer || typeof answer !== "object") return String(answer || "");
    const order = list(question.parts).map(function (one) { return one.id || one; });
    return Object.keys(answer).sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); })
      .map(function (part) { return upper(choiceName(question.parts, part)) + ", " + lower(choiceName(question.marks, answer[part])) + "."; }).join(" ");
  }

  /* The words always, and under them the shop's own drawing with the marks as the client made them. A side of the body
     is only drawn when there is something on it that the other side does not show. */
  function bodyMap(at, question, answer) {
    const ui = at.ui;
    const words = ui.el("p", mapWords(question, answer));
    const figure = question && question.figure;
    if (!figure || !answer || typeof answer !== "object") return words;
    const seen = new Set();
    const views = list(figure.views).filter(function (view) {
      const fresh = list(view.parts).filter(function (part) { return answer[part.id] && !seen.has(part.id); });
      fresh.forEach(function (part) { seen.add(part.id); });
      return fresh.length > 0;
    });
    if (!views.length) return words;
    return [words, ui.el("div.k-map", { role: "img", "aria-label": "The figure with their marks" }, views.map(function (view) { return ui.el("div.k-map__side", drawView(ui, figure, view, answer), ui.el("p.k-soft", view.name || view.id)); }))];
  }

  function colorOf(value) { return /^#[0-9a-f]{3,8}$/i.test(value || "") ? value : null; }

  function drawView(ui, figure, view, answer) {
    const markOf = function (part) { return list(figure.marks).find(function (one) { return one.id === answer[part.id]; }) || null; };
    const parts = list(view.parts);
    const drawing = ui.svg("svg", { viewBox: view.viewBox, "aria-hidden": "true", focusable: "false" });
    parts.forEach(function (part) {
      const mark = markOf(part);
      drawing.appendChild(ui.svg("path", { d: part.d, class: "k-map__part" + (mark ? " is-on" : ""), style: mark && colorOf(mark.fill) ? "fill:" + mark.fill : null }));
    });
    if (view.outline) drawing.appendChild(ui.svg("path", { d: view.outline, class: "k-map__line" }));
    parts.forEach(function (part) {
      const mark = markOf(part);
      if (!mark) return;
      list(part.at).forEach(function (spot) {
        const sign = ui.svg("g", { transform: "translate(" + Number(spot[0]) + " " + Number(spot[1]) + ")", class: "k-map__sign" });
        list(mark.rings).forEach(function (size) { sign.appendChild(ui.svg("circle", { r: Number(size) })); });
        if (mark.dot) sign.appendChild(ui.svg("circle", { r: Number(mark.dot), class: "is-full" }));
        if (mark.cross) sign.appendChild(ui.svg("path", { d: "M-6 -6L6 6M6 -6L-6 6" }));
        drawing.appendChild(sign);
      });
    });
    // The site leaves room around the figure for its own labels. Here the figure gets all of it, as soon as it can be measured.
    root.setTimeout(function () {
      if (!drawing.isConnected) return;
      const box = drawing.getBBox();
      if (box.width && box.height) drawing.setAttribute("viewBox", [box.x - 4, box.y - 4, box.width + 8, box.height + 8].join(" "));
    }, 0);
    return drawing;
  }

  // ---------------------------------------------------------- orders, forms

  function ordersPart(at, data) {
    const ui = at.ui;
    if (!data.orders.length) return null;
    const most = at.keep.allOrders ? data.orders.length : 6;
    return [ui.head("Orders"), ui.rows(data.orders.slice(0, most).map(function (order) {
      const state = { cancelled: "Canceled", received: "New", making: "Being made", ready: "Ready" }[order.status];
      return {
        key: "order-" + order.id, left: shortDay(at, order.pickupAt || order.createdAt), name: servicesOf(order), note: ["Order " + order.number + (state ? ". " + state : ""), order.note ? "They wrote: " + order.note : null],
        right: at.isOwner ? at.money(order.paid + order.due) : null, soft: order.status === "cancelled", go: ["order", order.id]
      };
    }), { class: "k-ledger" }), data.orders.length > most ? ui.buttons([{ key: "all-orders", say: "Show all " + data.orders.length, open: function () { at.keep.allOrders = true; at.redraw(); } }]) : null];
  }

  function formsPart(at, data) {
    const ui = at.ui;
    if (!data.forms.length) return null;
    const forms = data.forms.slice().sort(function (a, b) { return b.signedAt - a.signedAt; });
    const newest = new Set();
    return [ui.head("Forms"), ui.rows(forms.map(function (form) {
      const isNewest = !newest.has(form.formId);
      newest.add(form.formId);
      const known = list(at.shop.forms).find(function (one) { return one.id === form.formId; }) || {};
      return ui.fold({
        key: "form-" + form.id, name: form.name, note: "Signed " + dayOf(at, form.signedAt) + (form.signedName ? " by " + form.signedName : ""), isOpen: isNewest,
        body: function () {
          return ui.bill(form.answers.map(function (answer) {
            return [answer.label, valueWords(list(known.fields).find(function (one) { return one.id === answer.id; }) || {}, answer.value) || "Nothing written"];
          }), { total: false, class: "k-bill--words" });
        }
      });
    }))];
  }

  // ---------------------------------------------------------- vehicles, card, what they have, about

  function vehiclesPart(at, data) {
    const ui = at.ui;
    if (!data.vehicles.length && !isCarShop(at)) return null;
    const sizes = sizesOf(at);
    return [ui.head("Vehicles", { word: { key: "add-car", say: "Add one", label: "Add a vehicle", go: ["people-car", at.id] } }),
      data.vehicles.length ? ui.rows(data.vehicles.map(function (car) {
        const size = car.size ? choiceName(sizes, car.size) : null;
        const plan = list(data.plans).find(function (one) { return one.vehicleId === car.id; });
        return { key: car.id, name: carName(car), note: [[car.color, car.plate, size].filter(Boolean).join(", "), car.paintCode ? "Paint code " + car.paintCode : null, car.note, plan ? "On the " + plan.name + " plan" : null], go: ["people-car", at.id + ":" + car.id] };
      })) : ui.soft("No vehicle yet.")];
  }

  function cardPart(at, data) {
    const ui = at.ui;
    if (!data.cards.length) return null;
    return [ui.head(data.cards.length > 1 ? "Cards" : "Card"), ui.rows(data.cards.map(function (card) {
      const until = card.expMonth ? ", expires " + String(card.expMonth).padStart(2, "0") + "/" + String(card.expYear).slice(-2) : "";
      const over = card.expMonth && card.expYear * 12 + card.expMonth < Number(at.today().slice(0, 4)) * 12 + Number(at.today().slice(5, 7));
      return { key: card.id, name: cardWords(card, isDemo(at)) + until, note: over ? "It has expired." : card.guest ? "Only for the visit it was saved for" : data.cards.length > 1 && card.isDefault ? "The one they use" : null, alert: !!over };
    }))];
  }

  function valuePart(at, data, who) {
    const ui = at.ui;
    const plans = list(data.plans);
    if (!data.credits.length && !plans.length && !data.vouchers.length) return null;
    const rows = [];
    data.credits.forEach(function (one) {
      const some = one.expiresAt && one.expiring < one.left ? one.expiring + " of them end " : "Ends ";
      rows.push({ key: "credit-" + one.serviceId, name: one.serviceName || thingName(at, one.serviceId), note: one.expiresAt ? some + dayOf(at, one.expiresAt) : null, right: one.left + " left",
        open: at.isOwner ? function () { creditSlip(at, data.client, data.credits, one.serviceId); } : undefined });
    });
    plans.forEach(function (plan) {
      const pass = data.vouchers.find(function (one) { return one.membershipId === plan.id; });
      rows.push(planFold(at, Object.assign({ clientName: data.client.name, pass: pass || null, hint: pass ? pass.hint : null }, plan), who, true));
    });
    // The pass of a plan is the plan, and stands there.
    const own = data.vouchers.filter(function (one) { return !plans.some(function (plan) { return plan.id === one.membershipId; }); });
    own.forEach(function (voucher) {
      const works = voucher.status === "active" && (voucher.kind === "pass" || voucher.usesLeft > 0);
      rows.push({
        key: voucher.id, name: voucherName(at, voucher), note: [{ void: "Stopped", used: "Used up", frozen: "Paused" }[voucher.status] || (voucher.expiresAt ? "Ends " + dayOf(at, voucher.expiresAt) : null)], soft: voucher.status !== "active",
        right: worthWords(at, voucher), go: ["people-gift", voucher.id],
        word: works && useLane(at) ? { key: "use-" + voucher.id, say: "Use a wash", open: function () { useSlip(at, voucher, who); } } : null
      });
    });
    const title = and([data.credits.length ? "Packs" : null, plans.length ? "plan" : null, own.length ? (own.some(function (one) { return one.kind === "gift"; }) ? "gift cards" : "codes") : null].filter(Boolean));
    return [ui.head(upper(title), sellsAnything(at) ? { word: { key: "sell", say: "Sell one", label: "Sell a pack or a plan", go: ["people-sell", at.id, { hand: { client: briefOf(data.client) } }] } } : null), ui.rows(rows)];
  }

  function briefOf(client) { return { id: client.id, name: client.name, email: client.email, phone: client.phone }; }

  function aboutPart(at, data, who) {
    const client = data.client;
    const row = function (label, value) { return value ? at.ui.el("div", at.ui.el("dt", label), at.ui.el("dd", value)) : null; };
    const said = client.marketingOk ? "Yes" + (client.marketingAt ? ", since " + plainDay(at, client.marketingAt) : "") : "No";
    return [
      at.ui.head("About", { word: { key: "fix", say: "Correct it", label: "Correct their details", go: ["people-fix", at.id] } }),
      at.ui.el("dl.k-facts",
        row("Phone", client.phone), row("Email", client.email),
        client.address ? row("Address", [placeWords(client.address), client.address.note ? at.ui.el("span.k-row__note", client.address.note) : null, " ", at.ui.el("a.k-word", { href: mapsLink(client.address), target: "_blank", rel: "noopener noreferrer" }, "Directions")]) : null,
        row("Reminders", said), row("Tags", list(client.tags).join(", ")), row("In the book", "Since " + plainDay(at, client.createdAt)), client.sample && isDemo(at) ? row("Demo", "Sample client") : null)
    ];
  }

  function paymentsPart(at, data) {
    const ui = at.ui;
    if (!at.isOwner) return null;
    const visits = new Map(data.upcoming.concat(data.visits).map(function (visit) { return [visit.id, visit]; }));
    const rows = data.payments.filter(function (one) { return one.kind !== "card_setup" && one.status !== "canceled" && one.amountCents > 0; });
    if (!rows.length) return null;
    const most = at.keep.allPayments ? rows.length : 5;
    const totals = data.totals;
    return [ui.head("Payments"),
      totals.spentCents ? ui.p(at.exact(totals.spentCents) + " spent here" + (totals.averageCents && totals.visits + totals.orders > 1 ? ", about " + at.money(Math.round(totals.averageCents / 100) * 100) + " each time." : ".")) : null,
      ui.rows(rows.slice(0, most).map(function (one) {
        const visit = visits.get(one.bookingId);
        const state = { failed: "It didn’t go through", open: "Not paid yet", processing: "On its way", authorized: "Held, not taken" }[one.status];
        return {
          key: one.id, left: shortDay(at, one.settledAt || one.createdAt), name: KINDS[one.kind] || "Payment",
          note: [(visit ? servicesOf(visit) + ". " : "") + howWords(one), state, one.refundedCents ? at.exact(one.refundedCents) + " went back" : null, one.disputed ? "The bank is asking about it" : null],
          right: at.exact(one.amountCents), alert: one.status === "failed" || one.disputed === true, soft: one.status === "open", go: ["payment", one.id]
        };
      }), { class: "k-ledger" }),
      rows.length > most ? ui.buttons([{ key: "all-payments", say: "Show all " + rows.length, open: function () { at.keep.allPayments = true; at.redraw(); } }]) : null];
  }

  function endPart(at, data, who) {
    if (!at.isOwner) return null;
    return [at.ui.head("Their record"), at.ui.rows([
      { key: "download", name: "Download everything we hold", note: "One file, for when " + who + " asks for it", doing: "Getting it", do: function () { return download(at); } },
      { key: "join", name: "Join with another record", note: "The same person is in the book twice", go: ["people-join", at.id] },
      { key: "erase", name: "Erase this client", open: function () { eraseSlip(at, data, who); } }
    ])];
  }

  async function download(at) {
    const got = await at.ask("client.export", { id: at.id });
    if (!got.ok) return got;
    if (saveFile(got.fileName, JSON.stringify(got.export, null, 2), "application/json")) at.said("The file is saved on this device. It holds everything about them, so keep it safe.", { ms: 12000 });
    return null;
  }

  /* false when the page itself stopped it, as the studio's private link does: it says so on its own. */
  function saveFile(name, text, type) {
    const url = root.URL.createObjectURL(new root.Blob([text], { type: type }));
    const link = root.document.createElement("a");
    link.href = url;
    link.download = name;
    root.document.body.appendChild(link);
    const went = link.dispatchEvent(new root.MouseEvent("click", { bubbles: true, cancelable: true }));
    link.remove();
    root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 10000);
    return went;
  }

  async function eraseSlip(at, data, who) {
    const name = nameOf(data.client);
    if (data.upcoming.length) { at.said(upper(who) + " is booked " + at.label(data.upcoming[0].start, "day") + ". Cancel or finish that visit first.", { alert: true }); return; }
    const answer = await at.slip(function () {
      return {
        head: "Erase " + name + "?", free: true, op: "client.erase", args: { id: at.id },
        rows: ["Notes, photos, vehicles, forms and saved cards go for good.", "Amounts and dates stay for your books.", data.credits.length ? "Visits they paid for and did not use are given up." : null, "This can’t be undone. Not by us either."],
        button: "Erase " + name, doing: "Erasing", back: "Keep " + who, look: async function () { const now = await at.ask("client.get", { id: at.id }); return !now.ok && now.error.code === "not_found"; },
        done: function (got) { return { say: name + " is erased.", more: got.message }; }
      };
    });
    if (!answer) return;
    forget(at, at.id);
    at.go("clients", null, { replace: true });
  }

  function otherRows(at, data, who) {
    const client = data.client;
    const usable = usableOf(data);
    const hand = { client: briefOf(client) };
    const first = bookAction(at, data, who).say;
    return [
      usable.length && useLane(at) ? { say: "Use a wash", note: voucherName(at, usable[0]) + ". " + (worthWords(at, usable[0]) || ""), open: function () { useSlip(at, usable[0], who); } } : null,
      sellsAnything(at) ? { say: sellWords(at), go: ["people-sell", at.id, { hand: hand }] } : null,
      at.isOwner && at.shop.gift ? { say: "Sell a gift card", note: upper(who) + " buys it for somebody", go: ["people-issue", null, { hand: hand }] } : null,
      at.isOwner && freeServices(at).length ? { say: "Give a free visit", note: data.credits.length ? "Or take one back" : null, open: function () { creditSlip(at, client, data.credits, null); } } : null,
      { say: "Add a photo", go: ["photo", at.id, { hand: { clientId: at.id }, under: "clients" }] },
      isCarShop(at) ? { say: "Add a vehicle", go: ["people-car", at.id] } : null,
      { say: "Fix their details", go: ["people-fix", at.id] }
    ].filter(function (one) { return one && one.say !== first; });
  }

  function sellWords(at) {
    const words = [list(at.shop.packs).length ? "a pack" : null, sellsCodes(at) ? "a wash" : null, list(at.shop.plans).length ? "a plan" : null].filter(Boolean);
    return "Sell " + (words.length < 2 ? words[0] : words.slice(0, -1).join(", ") + " or " + words[words.length - 1]);
  }

  // ---------------------------------------------------------------------
  // 5. Photos
  // ---------------------------------------------------------------------

  const KIND_WORDS = { before: "Before", after: "After", reference: "Something to remember" };
  const HOW = [{ id: "form", name: "Signed the form" }, { id: "message", name: "In a message" }, { id: "spoken", name: "Out loud" }];

  function seenWords(photo, who) {
    if (photo.public) return "On the site";
    return photo.toClient ? upper(who) + " can see it" : "Only the shop";
  }

  /* A before and the after next to it, in the order they were taken, then what has no partner. */
  function pairsOf(photos) {
    const byTime = list(photos).slice().sort(function (a, b) { return a.createdAt - b.createdAt; });
    const after = byTime.filter(function (one) { return one.kind === "after"; });
    const out = byTime.filter(function (one) { return one.kind === "before"; }).map(function (one) { return [one].concat(after.splice(0, 1)); });
    return out.concat(after.map(function (one) { return [one]; }), byTime.filter(function (one) { return one.kind === "reference"; }).map(function (one) { return [one]; }));
  }

  function picture(at, photo, text) {
    const ui = at.ui;
    const box = ui.el("div.k-photo__box");
    const show = function () {
      const image = ui.el("img", { src: photo.url, alt: text, loading: "lazy", decoding: "async", width: photo.width || null, height: photo.height || null, onerror: function () {
        ui.clear(box);
        ui.put(box, ui.el("div.k-photo__gone", ui.p("This photo did not load."), ui.word({ say: "Try again", open: function () { if (at.keep.links) delete at.keep.links[photo.id]; return at.again(true); } })));
      } });
      ui.clear(box);
      ui.put(box, image);
    };
    show();
    return box;
  }

  /* Before and after side by side. more: { who: "Danny", clientId }. Every photo says who may see it, and "Change" opens
     the rest: who may see it, the site, taking it away. */
  function photoGrid(at, photos, more) {
    const ui = at.ui;
    const spec = more || {};
    const who = spec.who || "the client";
    return ui.el("div.k-photos", pairsOf(photos).map(function (pair) {
      return ui.el("div.k-photopair", { class: pair.length > 1 ? "is-two" : null }, pair.map(function (photo) {
        const name = KIND_WORDS[photo.kind] || "Photo";
        return ui.el("figure.k-photo", { "data-row": photo.id }, picture(at, photo, photo.caption ? name + ": " + photo.caption : name),
          ui.el("figcaption", ui.el("b", name), photo.caption ? " " + photo.caption : null, ui.el("span.k-row__note", seenWords(photo, who) + (photo.from === "client" ? ". Sent by " + who : ""))),
          ui.word({ key: "change-" + photo.id, say: "Change", label: "Change this photo", open: function () { photoSheet(at, photo, who); } }));
      }));
    }));
  }

  function photoSheet(at, photo, who) {
    const mine = photo.from !== "client";
    const see = function (on) {
      return async function () {
        const got = await at.ask("client.photo.add", { id: photo.id, toClient: on });
        if (got.ok) at.said(on ? upper(who) + " can see it now." : "Only the shop sees it now.");
        return got;
      };
    };
    const consent = photo.consent && photo.consent.at ? upper(who) + " said yes " + { form: "on the form", message: "in a message", spoken: "out loud" }[photo.consent.how] + ", " + dayOf(at, photo.consent.at) + "." : null;
    at.sheet({
      head: (KIND_WORDS[photo.kind] || "Photo") + (photo.caption ? ": " + photo.caption : ""), say: [seenWords(photo, who) + (photo.public && photo.toClient ? ". " + upper(who) + " can see it" : "") + ".", photo.public ? consent : null].filter(Boolean).join(" "),
      rows: [
        !mine ? null : photo.toClient ? { say: "Only for the shop", note: photo.public ? "It stays on the site" : null, do: see(false) } : { say: "Let " + who + " see it", note: "In their account, with the visit", do: see(true) },
        !at.isOwner || !mine ? null : photo.public
          ? { say: "Take it off the site", do: async function () { const got = await at.ask("client.photo.share", { id: photo.id, on: false }); if (got.ok) at.said("It is off the site."); return got; } }
          : { say: "Put it on the site", note: upper(who) + " has to say yes first", open: function () { shareSheet(at, photo, who); } },
        { say: "Take this photo away", note: "It is gone for good", open: function () { removeSheet(at, photo); } }
      ]
    });
  }

  /* No answer, no photo: the site only gets a picture of somebody who said yes, and how is written down with it. */
  function shareSheet(at, photo, who) {
    const caption = at.ui.box({ name: "site-caption", label: "Words under it on the site", help: "Leave their name out.", value: "", max: 200 });
    caption.control.value = "";
    at.sheet({
      head: "How did " + who + " say yes?", say: "The photo goes on the site when you pick one. The answer is kept with it.", body: caption, close: "Not yet",
      rows: HOW.map(function (one) {
        return { say: one.name, do: async function () {
          const words = caption.control.value.trim();
          delete at.keep.typed["site-caption"];
          const got = await at.ask("client.photo.share", Object.assign({ id: photo.id, on: true, how: one.id }, words ? { caption: words } : {}));
          if (got.ok) at.said("It is on the site now.");
          return got;
        } };
      })
    });
  }

  function removeSheet(at, photo) {
    at.sheet({ head: "Take this photo away?", say: "It is gone for good" + (photo.public ? ", from the site as well." : "."), close: "Keep it", rows: [{ say: "Take it away", do: async function () {
      const got = await at.ask("client.photo.remove", { id: photo.id });
      if (got.ok) at.said("The photo is gone.");
      return got;
    } }] });
  }

  function photosPart(at, data, who) {
    const ui = at.ui;
    at.keep.photosShown = [];
    const add = { key: "add-photo", say: "Add a photo", go: ["photo", at.id, { hand: { clientId: at.id }, under: "clients" }] };
    // Nobody takes a before and an after of a dinner. The way to add one is still under Other.
    if (!data.photos.length && at.shop.trade === "restaurant") return null;
    if (!data.photos.length) return [ui.head("Photos"), ui.rows([{ key: "add-photo", name: "Add a photo", note: "Same spot, same light, before and after. Fill the frame.", go: add.go }])];
    const visits = new Map(data.upcoming.concat(data.visits).map(function (visit) { return [visit.id, visit]; }));
    const groups = new Map();
    data.photos.forEach(function (photo) {
      const key = visits.has(photo.bookingId) ? photo.bookingId : "none";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(photo);
    });
    const order = Array.from(groups.keys()).sort(function (a, b) { return (visits.has(b) ? visits.get(b).start : 0) - (visits.has(a) ? visits.get(a).start : 0); });
    const most = at.keep.allPhotos ? order.length : 3;
    at.keep.photosShown = order.slice(0, most);
    return [ui.head("Photos", { word: add }), order.slice(0, most).map(function (key) {
      const visit = visits.get(key);
      return [ui.el("p.k-photos__when", visit ? plainDay(at, visit.start) + ". " + servicesOf(visit) : "Of no visit"), photoGrid(at, groups.get(key), { who: who, clientId: at.id })];
    }), order.length > most ? ui.buttons([{ key: "all-photos", say: "Show all " + data.photos.length, open: function () { at.keep.allPhotos = true; at.redraw(); } }]) : null];
  }

  async function loadPhoto(at) {
    let bookingId = at.hand.bookingId || (/^cl_/.test(at.id || "") ? null : at.id);
    let clientId = at.hand.clientId || (bookingId ? null : at.id);
    if (!clientId && bookingId) {
      const found = await at.ask("booking.get", { id: bookingId });
      if (!found.ok) return found;
      clientId = found.booking.clientId || (found.client && found.client.id) || null;
      if (!clientId) return { ok: false, error: { code: "not_found", message: "This visit has no client yet. Fix the name first, then add the photo." } };
    }
    const got = await at.ask("client.get", { id: clientId });
    if (!got.ok) return got;
    steadyLinks(at, got.photos);
    const visit = bookingId ? got.upcoming.concat(got.visits).find(function (one) { return one.id === bookingId; }) || null : null;
    bookingId = visit ? visit.id : bookingId;
    return { ok: true, client: got.client, visit: visit, bookingId: bookingId, vehicles: got.vehicles, photos: got.photos.filter(function (one) { return bookingId ? one.bookingId === bookingId : true; }) };
  }

  function drawPhoto(at, data) {
    const ui = at.ui;
    const keep = at.keep;
    const who = whoOf(at, data.client);
    const taken = data.photos.filter(function (one) { return one.kind === "before"; }).length > data.photos.filter(function (one) { return one.kind === "after"; }).length;
    const visit = data.visit;
    const problem = ui.el("p.k-box__error", { role: "alert", hidden: !keep.fileError }, keep.fileError || "");
    const pick = ui.el("input", { type: "file", accept: "image/*", class: "k-hide", id: "k-photo-file", "data-name": "file", "data-drawn": String(drawn += 1), onchange: async function () {
      const file = pick.files && pick.files[0];
      if (!file) return;
      label.firstChild.textContent = "Getting it ready";
      const small = await at.core.photo(file);
      keep.fileError = small.ok === false ? "That file isn’t a photo we can use. Take it as a normal photo." : null;
      keep.file = small.ok === false ? null : small;
      keep.photoIdem = null;
      at.redraw();
    } });
    const label = ui.el("label.k-btn", { for: "k-photo-file", class: keep.file ? null : "k-btn--main" }, ui.el("span", keep.file ? "Take another one" : "Take or choose a photo"));
    const kind = ui.box({ name: "kind", label: "What does it show?", type: "choice", value: taken ? "after" : "before", choices: Object.keys(KIND_WORDS).map(function (id) { return { id: id, name: KIND_WORDS[id] }; }) });
    const cars = data.vehicles || [];
    const form = pageForm(at, [
      kind, cars.length > 1 && !visit ? ui.box({ name: "car", label: "Which vehicle?", type: "choice", value: "", choices: cars.map(function (car) { return { id: car.id, name: carName(car) }; }).concat([{ id: "", name: "None of them" }]) }) : null,
      ui.box({ name: "caption", label: "A few words about it", max: 200 }),
      ui.box({ name: "toClient", label: "Let " + who + " see it", help: "Otherwise only the shop does.", type: "check" })
    ]);
    return {
      title: "Add a photo",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Photos of " + who),
        ui.p(visit ? servicesOf(visit) + ", " + dayOf(at, visit.start) + "." : "Of no visit in particular."),
        data.photos.length ? photoGrid(at, data.photos, { who: who, clientId: data.client.id }) : ui.soft("Same spot, same light, before and after. Fill the frame."),
        ui.head(data.photos.length ? "One more" : "The first one"),
        keep.file ? ui.el("img.k-photo__new", { src: "data:" + (/^image\/(jpeg|png|webp)$/.test(keep.file.type) ? keep.file.type : "image/jpeg") + ";base64," + keep.file.base64, alt: "The photo you picked" }) : null,
        ui.el("div.k-btns.k-pickfile", pick, label), problem,
        keep.file ? form : null
      ],
      slab: keep.file ? { say: "Save the photo", doing: "Saving", do: async function () {
        const v = form.read();
        if (!v) return null;
        keep.photoIdem = keep.photoIdem || at.core.idem();
        const got = await at.ask("client.photo.add", Object.assign({ clientId: data.client.id, kind: v.kind, toClient: v.toClient === true, file: keep.file, idem: keep.photoIdem },
          data.bookingId ? { bookingId: data.bookingId } : null, v.car ? { vehicleId: v.car } : null, v.caption ? { caption: v.caption } : null));
        if (!got.ok) { if (got.error.field === "file") { keep.fileError = got.error.message; at.redraw(); return null; } return got; }
        ["file", "photoIdem", "fileError"].forEach(function (name) { keep[name] = null; });
        ["kind", "caption", "toClient", "car"].forEach(function (name) { delete keep.typed[name]; });
        at.said("The photo is saved. " + (v.toClient ? upper(who) + " can see it." : "Only the shop sees it."));
        return got;
      } } : null
    };
  }

  // ---------------------------------------------------------------------
  // 6. Adding and correcting a client, their vehicles, and two records that are one person
  // ---------------------------------------------------------------------

  let drawn = 0;

  /* A form the slab reads. The frame leaves a page alone that would look the same again, while the slab already belongs
     to the new drawing of it: with a number on every drawing the two stay together. What the core refused is kept until
     somebody types, because a page may be drawn again right after it was
     said, or while the slip was still asking. */
  function pageForm(at, boxes, names) {
    const form = at.ui.form(boxes, names);
    const keep = at.keep;
    const say = form.fail;
    form.setAttribute("data-drawn", String(drawn += 1));
    form.addEventListener("input", function () { keep.failed = null; });
    form.fail = function (error) { keep.failed = error && error.field ? error : null; if (form.isConnected || !keep.failed) say(error); else at.redraw(); };
    if (keep.failed) root.setTimeout(function () { if (form.isConnected && keep.failed) say(keep.failed); }, 0);
    return form;
  }

  /* The email belongs to somebody else in the book: say who, and offer the way there. */
  function takenPart(at, error, ownId) {
    if (!error || !error.clientId || error.clientId === ownId) return null;
    return at.ui.buttons([
      { key: "open-taken", say: "Open the one with that email", go: ["client", error.clientId] },
      ownId && at.isOwner ? { key: "join-taken", say: "Make them one client", go: ["people-join", ownId, { hand: { goneId: error.clientId } }] } : null
    ], "k-section");
  }

  function drawNewClient(at) {
    const ui = at.ui;
    const hand = at.hand;
    const keep = at.keep;
    const taken = ui.el("div.k-taken", takenPart(at, keep.failed, null));
    const form = pageForm(at, [
      ui.box({ name: "name", label: "Name", value: hand.name, need: "Somebody’s name goes here.", max: 80 }),
      ui.box({ name: "phone", label: "Phone", type: "tel", value: hand.phone }),
      ui.box({ name: "email", label: "Email", type: "email", value: hand.email, help: "For the confirmation, and so they can sign in." }), taken,
      ui.box({ name: "marketingOk", label: "They want reminders", help: "Only when they told you so.", type: "check" })
    ]);
    return {
      title: "Add a client",
      body: [ui.el("h1", { tabindex: "-1" }, "Add a client"), form],
      slab: { say: "Add them", doing: "Adding", do: async function () {
        const v = form.read();
        ui.clear(taken);
        if (!v) return null;
        keep.idem = keep.idem || at.core.idem();
        const got = await at.ask("client.save", Object.assign({ name: v.name, idem: keep.idem }, v.phone ? { phone: v.phone } : null, v.email ? { email: v.email } : null, v.marketingOk ? { marketingOk: true } : null));
        if (!got.ok) { keep.idem = null; form.fail(got.error); ui.put(taken, takenPart(at, got.error, null)); return null; }
        keep.idem = null;
        keep.typed = {};
        at.said(at.first(v.name) + " is in the book.");
        at.go("client", got.client.id, { replace: true, hand: { similar: got.similar } });
        return null;
      } }
    };
  }

  function drawFix(at, data) {
    const ui = at.ui;
    const client = data.client;
    const address = client.address || {};
    const taken = ui.el("div.k-taken", takenPart(at, at.keep.failed, client.id));
    const prefs = list(at.shop.preferences);
    const boxes = [
      ui.box({ name: "name", label: "Name", value: client.name, need: "Somebody’s name goes here.", max: 80 }),
      ui.box({ name: "phone", label: "Phone", type: "tel", value: client.phone }),
      ui.box({ name: "email", label: "Email", type: "email", value: client.email }), taken,
      ui.box({ name: "summary", label: "One line about them", help: "It stands before every visit. They never see it.", type: "long", rows: 2, value: client.summary, max: 2000 })
    ].concat(prefs.map(function (one) { return ui.box({ name: "pref-" + one.id, label: one.label, type: "check", value: !!(client.prefs && client.prefs[one.id] === true) }); }), [
      ui.box({ name: "marketingOk", label: "They want reminders", help: "Only when they told you so.", type: "check", value: client.marketingOk === true }),
      ui.box({ name: "tags", label: "Tags", help: "Your own words, with commas between them.", value: list(client.tags).join(", "), check: function (value) { return tagsOf(value).length > 20 ? "Twenty tags are the most." : tagsOf(value).some(function (one) { return one.length > 30; }) ? "Keep every tag under 30 letters." : null; } }),
      ui.box({ name: "line1", label: "Street", value: address.line1 }), ui.box({ name: "line2", label: "Unit or gate", value: address.line2 }),
      ui.box({ name: "city", label: "City", value: address.city }), ui.box({ name: "postal", label: "ZIP", value: address.postal, attrs: { inputmode: "numeric" } }),
      ui.box({ name: "place", label: "Parking and how to get in", value: address.note })
    ]);
    const form = pageForm(at, boxes, { "address.line1": "line1", "address.postal": "postal", "address.city": "city", "address.note": "place" });
    return {
      title: "Fix their details",
      body: [ui.el("h1", { tabindex: "-1" }, "Fix their details"), form],
      slab: { say: "Save it", doing: "Saving", do: async function () {
        const v = form.read();
        ui.clear(taken);
        if (!v) return null;
        const args = {};
        // Only what was changed: somebody else may have the same client open.
        ["name", "phone", "email", "summary"].forEach(function (name) { if (v[name] !== (client[name] || "")) args[name] = v[name] || null; });
        if (v.marketingOk !== (client.marketingOk === true)) args.marketingOk = v.marketingOk;
        if (tagsOf(v.tags).join() !== list(client.tags).join()) args.tags = tagsOf(v.tags);
        const chosen = {};
        prefs.forEach(function (one) { chosen[one.id] = v["pref-" + one.id] === true; });
        if (prefs.some(function (one) { return chosen[one.id] !== !!(client.prefs && client.prefs[one.id] === true); })) args.prefs = Object.assign({}, client.prefs, chosen);
        const now = [v.line1, v.line2, v.city, v.postal, v.place];
        if (now.join("|") !== ["line1", "line2", "city", "postal", "note"].map(function (key) { return address[key] || ""; }).join("|")) {
          if (now.some(Boolean) && !v.line1) { boxes.find(function (one) { return one.boxName === "line1"; }).fail("The street goes here."); return null; }
          args.address = now.some(Boolean) ? Object.assign({}, address, { line1: v.line1, line2: v.line2 || null, city: v.city || null, postal: v.postal || null, note: v.place || null }) : null;
        }
        if (!Object.keys(args).length) { at.said("Nothing was changed."); return null; }
        const got = await at.ask("client.save", Object.assign({ id: client.id, idem: at.core.idem() }, args));
        if (!got.ok) { form.fail(got.error); ui.put(taken, takenPart(at, got.error, client.id)); return null; }
        at.keep.typed = {};
        at.said("Saved " + at.label(at.now(), "time") + ".");
        at.go("client", client.id, { replace: true, hand: { similar: got.similar } });
        return null;
      } }
    };
  }

  function tagsOf(text) {
    const seen = new Set();
    return String(text || "").split(",").map(function (one) { return one.trim(); }).filter(function (one) { const fresh = one && !seen.has(one.toLowerCase()); seen.add(one.toLowerCase()); return fresh; });
  }

  function drawCar(at, data) {
    const ui = at.ui;
    const id = String(at.id || "").split(":")[1] || null;
    const car = id ? data.vehicles.find(function (one) { return one.id === id; }) : {};
    if (!car) return { title: "Vehicle", body: [ui.el("h1", { tabindex: "-1" }, "This vehicle is not in the book any more.")] };
    const sizes = sizesOf(at);
    const form = pageForm(at, [
      ui.box({ name: "year", label: "Year", value: car.year, attrs: { inputmode: "numeric" }, check: function (value) { return value && !/^(19|20)\d\d$/.test(value) ? "Type the year with four digits." : null; } }),
      ui.box({ name: "make", label: "Make", value: car.make, max: 40, check: function (value) { return value || (model.control.value.trim() || plate.control.value.trim()) ? null : "Type the make, the model or the plate."; } })
    ].concat([
      ui.box({ name: "model", label: "Model", value: car.model, max: 60 }), ui.box({ name: "color", label: "Color", value: car.color, max: 40 }), ui.box({ name: "plate", label: "Plate", type: "code", value: car.plate, max: 12 })
    ], sizes.length ? [ui.box({ name: "size", label: "Size", type: "choice", value: car.size || "", choices: sizes.map(function (one) { return { id: one.id, name: one.name }; }) })] : [], [
      ui.box({ name: "paintCode", label: "Paint code", value: car.paintCode, max: 40 }),
      ui.box({ name: "carnote", label: "What should the next person know about it?", type: "long", rows: 2, value: car.note, max: 500 })
    ]), { "vehicle.year": "year", "vehicle.make": "make", "vehicle.model": "model", "vehicle.color": "color", "vehicle.plate": "plate", "vehicle.size": "size", "vehicle.paintCode": "paintCode", note: "carnote" });
    const boxNamed = function (name) { return Array.from(form.children).find(function (one) { return one.boxName === name; }); };
    const model = boxNamed("model");
    const plate = boxNamed("plate");
    const who = whoOf(at, data.client);
    return {
      title: id ? carName(car) : "Add a vehicle",
      body: [ui.el("h1", { tabindex: "-1" }, id ? carName(car) : "Add a vehicle"), ui.p("In " + possessive(who) + " file."), form],
      slab: { say: "Save it", doing: "Saving", do: async function () {
        const v = form.read();
        if (!v) return null;
        const vehicle = Object.assign(id ? { id: id } : {}, { year: v.year ? Number(v.year) : null, make: v.make || null, model: v.model || null, color: v.color || null, plate: v.plate || null, paintCode: v.paintCode || null }, sizes.length ? { size: v.size || null } : null);
        const got = await at.ask("client.vehicle.save", { clientId: data.client.id, vehicle: vehicle, note: v.carnote || null });
        if (!got.ok) { form.fail(got.error); return null; }
        at.keep.typed = {};
        at.said("Saved " + at.label(at.now(), "time") + ".");
        at.go("client", data.client.id, { replace: true });
        return null;
      } }
    };
  }

  // ---------------------------------------------------------- two records of one person

  async function loadJoin(at) {
    const goneId = at.keep.goneId === undefined ? at.hand.goneId || null : at.keep.goneId;
    at.keep.goneId = goneId;
    const jobs = [at.ask("client.get", { id: at.id })];
    if (goneId) jobs.push(at.ask("client.get", { id: goneId }));
    else if ((at.keep.q || "").length > 1) jobs.push(at.ask("clients", { q: at.keep.q }));
    const got = await Promise.all(jobs);
    const failed = got.find(function (one) { return !one.ok; });
    if (failed) return failed;
    return { ok: true, one: got[0], other: goneId ? got[1] : null, rows: !goneId && got[1] ? got[1].rows.filter(function (row) { return row.id !== at.id; }) : null };
  }

  function weightOf(data) { return data.totals.visits + data.upcoming.length + data.totals.orders + (data.totals.scans || 0); }

  function recordCard(at, data, label) {
    const client = data.client;
    const totals = data.totals;
    const visits = totals.visits + data.upcoming.length;
    const came = [visits ? at.plural(visits, "visit") : null, totals.scans ? scanWords(at, totals.scans) : null, totals.orders ? at.plural(totals.orders, "order") : null].filter(Boolean).join(", ");
    return at.ui.el("div.k-join", at.ui.el("p.k-soft", label), at.ui.el("p.is-strong", nameOf(client)),
      at.ui.el("p", [client.phone, client.email].filter(Boolean).join(", ") || "No phone, no email"),
      at.ui.el("p", (came || "No visit yet") + ". In the book since " + plainDay(at, client.createdAt) + "."));
  }

  function drawJoin(at, data) {
    const ui = at.ui;
    const keep = at.keep;
    if (!data.other) {
      const box = ui.search({ label: "The other record of the same person", on: function (text) { if (text === (keep.q || "")) return; keep.q = text; at.again(true); } });
      return {
        title: "Join with another record",
        body: [ui.el("h1", { tabindex: "-1" }, "Make two records one"), ui.p(nameOf(data.one.client) + " stays. Find the other record, and look at both before anything happens."), box,
          !data.rows ? null : data.rows.length ? ui.rows(data.rows.map(function (row) { return { key: row.id, name: nameOf(row), note: [row.phone, row.email].filter(Boolean).join(", "), right: row.visits ? at.plural(row.visits, "visit") : null, open: function () { keep.goneId = row.id; return at.again(true); } }; })) : ui.p("Nobody else by that name.")]
      };
    }
    // The fuller record stays, unless somebody says otherwise: it is the one with the email they sign in with.
    if (!given(keep.isSwapped)) keep.isSwapped = weightOf(data.other) > weightOf(data.one);
    const swapped = keep.isSwapped;
    const keepOne = swapped ? data.other : data.one;
    const goneOne = swapped ? data.one : data.other;
    const mail = keepOne.client.email && goneOne.client.email && keepOne.client.email !== goneOne.client.email;
    return {
      title: "Make them one client",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Make them one client"),
        ui.el("div.k-joins", recordCard(at, keepOne, "Stays"), recordCard(at, goneOne, "Goes into it")),
        ui.p("Visits, notes, photos, vehicles, cards and payments all move to the one that stays."),
        ui.p(mail ? nameOf(keepOne.client) + " keeps " + keepOne.client.email + ". " + goneOne.client.email + " is dropped, and can’t sign in any more." : "What is empty on the one that stays is filled in from the other."),
        ui.buttons([{ key: "swap", say: "Keep the other one instead", open: function () { keep.isSwapped = !swapped; at.redraw(); } }, { key: "another", say: "Pick somebody else", open: function () { keep.goneId = null; keep.isSwapped = null; return at.again(true); } }])
      ],
      slab: { say: "Make them one client", open: async function () {
        const got = await at.slip({
          head: "Make them one client?", free: true, op: "client.save", args: { id: keepOne.client.id, mergeId: goneOne.client.id },
          rows: [["Stays", [nameOf(keepOne.client), keepOne.client.phone || keepOne.client.email].filter(Boolean)], ["Goes", [nameOf(goneOne.client), goneOne.client.phone || goneOne.client.email].filter(Boolean)], "This can’t be undone."],
          button: "Make them one", doing: "Joining", back: "Leave them as they are", done: function (answer) { return { say: nameOf(answer.client) + " is one client now." }; }
        });
        if (!got) return;
        forget(at, goneOne.client.id);
        at.go("client", keepOne.client.id, { replace: true });
      } }
    };
  }

  // ---------------------------------------------------------------------
  // 7. What a client has, and what they can be sold: packs, plans, prepaid codes, gift cards
  // ---------------------------------------------------------------------

  function voucherName(at, voucher) {
    const ending = voucher.hint ? " ending " + voucher.hint : "";
    if (voucher.kind === "gift") return "Gift card" + ending;
    if (voucher.kind === "service") return "Gift card for " + (voucher.serviceName || "a visit") + ending;
    if (voucher.kind === "pass") return "Pass" + ending;
    return ((voucher.item && voucher.item.name) || voucher.serviceName || "Code") + ending;
  }

  function worthWords(at, voucher) {
    if (voucher.kind === "gift") return at.exact(voucher.balanceCents || 0);
    if (voucher.usesLeft === null || voucher.usesLeft === undefined) return voucher.kind === "pass" ? "No limit" : "";
    return voucher.usesLeft + " left";
  }

  function lanesOf(at) { return at.shop.queue ? list(at.shop.queue.lanes) : []; }
  function useLane(at) { return lanesOf(at).length > 0; }

  /* Two lanes may have the same name on the sign: here they are told apart, as in the line itself. */
  function laneName(at, lane) {
    const same = lanesOf(at).filter(function (one) { return one.name === lane.name; });
    return same.length > 1 ? lane.name + " " + (same.indexOf(lane) + 1) : lane.name;
  }

  /* The services a free visit can be for: a table or an order is not one. */
  function freeServices(at) { return list(at.shop.services).filter(function (one) { return !one.hidden && one.mode !== "table" && one.priceCents > 0; }); }

  /* A question in a slip: the answers as buttons, the chosen one pressed. state keeps the answer. */
  function pick(ui, slip_, key, label, choices) {
    const state = slip_.state;
    const id = "k-pick-" + key;
    return ui.el("div.k-choose", ui.el("p.k-soft", { id: id }, label), ui.el("div.k-wordrow", { role: "group", "aria-labelledby": id }, choices.map(function (one) {
      return ui.button({ key: key + "-" + one.id, say: one.name, on: state[key] === one.id, open: function () {
        state[key] = one.id;
        slip_.redraw();
        const now = root.document.querySelector(".k-slip [data-key='" + key + "-" + one.id + "']");
        if (now) now.focus();
      } });
    })));
  }

  /* What they gave and what goes back, so nobody has to do it in their head. */
  function cashPart(at, slip_, ui, cents) {
    const state = slip_.state;
    const notes = [1000, 2000, 5000, 10000].map(function (note) { return Math.ceil(cents / note) * note; }).concat([Math.ceil(cents / 500) * 500]);
    const amounts = [cents].concat(Array.from(new Set(notes)).filter(function (one) { return one > cents; }).sort(function (a, b) { return a - b; }).slice(0, 4));
    const got = amounts.includes(state.given) ? state.given : cents;
    state.given = got;
    return ui.el("div.k-cash", pick(ui, slip_, "given", "Cash given", amounts.map(function (one) { return { id: one, name: one % 100 ? at.exact(one) : at.money(one) }; })),
      ui.el(got > cents ? "p.k-change" : "p.k-soft", { role: "status" }, got > cents ? "Give back " + at.exact(got - cents) : "No change to give back."));
  }

  const PAY_WAYS = { cash: "Cash", reader: "Card reader", link: "Send a link", none: "Nothing, it’s a present" };

  function payPart(at, slip_, ui, cents, ways) {
    const state = slip_.state;
    if (!state.pay) state.pay = ways[0];
    return [
      ways.length > 1 ? pick(ui, slip_, "pay", "How do they pay?", ways.map(function (id) { return { id: id, name: PAY_WAYS[id] }; })) : null,
      state.pay === "cash" ? cashPart(at, slip_, ui, cents) : null,
      state.pay === "reader" ? ui.p("Take " + at.exact(cents) + " on your reader first. This screen can’t see the reader, so only tap when it says approved.") : null
    ];
  }

  function paidButton(at, cents, pay) {
    return pay === "reader" ? "The reader took " + at.exact(cents) : "I have " + at.exact(cents) + " in cash";
  }

  async function codeOf(at, url, words) {
    if (!url) return null;
    try {
      const drawn = await at.core.qr(url);
      return at.ui.el("div.k-code", typeof drawn === "string" ? new root.DOMParser().parseFromString(drawn, "image/svg+xml").documentElement : drawn, words ? at.ui.el("p", words) : null);
    } catch (err) {
      return null;
    }
  }

  /* The codes in large, for somebody without an email address: they take a photo of it or write it down. */
  async function codesToShow(at, vouchers) {
    const shown = list(vouchers).filter(function (one) { return one.shown; });
    if (!shown.length) return null;
    const out = [at.ui.p("It was not emailed to anybody, so hand it over now. The whole code is only shown this once.")];
    for (const one of shown) {
      out.push(at.ui.el("p.k-bigcode", one.shown), await codeOf(at, one.qr, null));
    }
    return out;
  }

  // ---------------------------------------------------------- selling at the desk

  function packNote(at, pack) {
    const what = pack.serviceId ? thingName(at, pack.serviceId) : null;
    const name = String(pack.name || "").toLowerCase();
    return [what && !name.includes(what.toLowerCase()) ? pack.count + " times " + what : null, pack.asCode ? "They get a code" : null, pack.expiresDays ? "Good for " + daysWords(at, pack.expiresDays) : "No end date"].filter(Boolean).join(". ");
  }

  function daysWords(at, days) { return days === 365 ? "a year" : days % 30 === 0 && days >= 60 ? days / 30 + " months" : at.plural(days, "day"); }
  function eachWords(plan) { return { month: " a month", year: " a year", week: " a week" }[plan.interval] || ""; }

  async function loadSell(at) {
    if (at.hand.client && at.hand.client.id === at.id) return { ok: true, client: at.hand.client, vehicles: null };
    const got = await at.ask("client.get", { id: at.id });
    return got.ok ? { ok: true, client: briefOf(got.client), vehicles: got.vehicles } : got;
  }

  function drawSell(at, data) {
    const ui = at.ui;
    const client = data.client;
    const who = whoOf(at, client);
    const packs = list(at.shop.packs).filter(function (one) { return !one.hidden; });
    const plans = list(at.shop.plans).filter(function (one) { return !one.hidden; });
    const washes = sellsCodes(at) ? list(at.shop.items).filter(function (one) { return !one.hidden && one.sell !== false; }) : [];
    const groups = new Map();
    washes.forEach(function (one) { const group = one.group || "Paid ahead"; if (!groups.has(group)) groups.set(group, []); groups.get(group).push(one); });
    return {
      title: "Sell to " + who,
      body: [
        ui.el("h1", { tabindex: "-1" }, "Sell to " + who),
        packs.length ? [ui.head("Packs"), ui.rows(packs.map(function (one) { return { key: "pack-" + one.id, name: one.name, note: packNote(at, one), right: at.money(one.priceCents), open: function () { return sellSlip(at, client, { kind: "pack", packId: one.id }, one); } }; }))] : null,
        Array.from(groups.keys()).map(function (group) {
          return [ui.head(group + ", paid ahead"), ui.rows(groups.get(group).map(function (one) { return { key: "code-" + one.id, name: one.name, right: (list(one.variants).length ? "from " : "") + at.money(one.priceCents), open: function () { return washSheet(at, client, one); } }; }))];
        }),
        plans.length ? [ui.head("Plans"), ui.rows(plans.map(function (one) {
          return { key: "plan-" + one.id, name: one.name, note: list(one.includes).join(". "), right: at.money(one.priceCents) + eachWords(one), open: function () {
            if (!client.email) { at.said("A plan needs an email address, for the bills. Add " + possessive(who) + " first.", { alert: true, word: "Add it", open: function () { at.go("people-fix", client.id); } }); return null; }
            return sellSlip(at, client, { kind: "plan", planId: one.id }, one);
          } };
        }))] : null,
        packs.length || plans.length || washes.length ? null : ui.p("There are no packs or plans to sell yet.")
      ]
    };
  }

  /* How many, and which size: both change the price, so they are asked before the slip and the core says what it comes to. */
  function washSheet(at, client, item) {
    const ui = at.ui;
    const variants = list(item.variants).map(function (id) { return list(at.shop.variants).find(function (one) { return one.id === id; }); }).filter(Boolean);
    const picked = {};
    delete (at.keep.typed || {})["wash-qty"];
    variants.forEach(function (one) { delete at.keep.typed["wash-" + one.id]; });
    const asks = variants.map(function (one) { return ui.box({ name: "wash-" + one.id, label: one.name, type: "choice", need: "Pick one.", choices: one.choices.map(function (choice) { return { id: choice.id, name: choice.name }; }) }); });
    const rule = item.qty || { min: 1, max: 20, step: 1 };
    const count = ui.box({ name: "wash-qty", label: "How many?", type: "number", value: rule.min || 1, need: "Say how many." });
    const layer = at.sheet({ head: item.name, close: "Go back", body: ui.el("form", { novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      const qty = count.read();
      const ok = asks.every(function (box, i) { const value = box.read(); picked[variants[i].id] = value; return value !== undefined; });
      if (!ok || qty === undefined) return;
      const line = Object.assign({ id: item.id, qty: qty }, variants.length ? { variants: picked } : null);
      const quote = at.core.local.quote({ kind: "code", lines: [line] });
      if (!quote.ok) { count.fail(quote.error.message); return; }
      layer.close();
      sellSlip(at, client, { kind: "code", lines: [line] }, item);
    } }, asks, count, ui.el("button.k-btn.k-btn--main", { type: "submit" }, ui.el("span", "Go on"))) });
  }

  async function sellSlip(at, client, request, thing) {
    const who = whoOf(at, client);
    const isPlan = request.kind === "plan";
    const canLink = !!(client.email || client.phone);
    const answer = await at.slip(async function () {
      const quote = await at.core.quote(request);
      if (!quote.ok) return quote;
      const cents = quote.totalCents;
      const lines = list(quote.lines).map(function (line) { return [(line.qty > 1 ? line.qty + " " : "") + line.name, line.totalCents]; });
      if (quote.discountCents) lines.push([quote.discountLabel || "Discount", -quote.discountCents]);
      if (quote.taxCents) lines.push(["Tax", quote.taxCents]);
      const ways = isPlan ? ["link"] : ["cash", "reader"].concat(canLink ? ["link"] : []);
      const what = request.kind === "code" ? lines[0][0] : thing.name;
      return {
        head: what + " for " + who, cents: cents, op: "purchase.new", sum: lines.length > 1 ? lines.concat([["Together", cents]]) : null, doing: isPlan ? "Sending" : "Saving", back: "Go back, sell nothing",
        args: function (state) { return Object.assign({ clientId: client.id, pay: state.pay || ways[0] }, request.packId ? { packId: request.packId } : request.planId ? { planId: request.planId } : { lines: request.lines }); },
        draw: function (state, slip_, ui) { return payPart(at, slip_, ui, cents, ways); },
        rows: function (state) {
          if (isPlan) return [client.email ? ["Goes to", client.email] : null, upper(who) + " adds a card on that page. The plan starts when the first bill is paid."].concat(list(thing.includes));
          if (state.pay === "link") return [["Goes to", client.email || client.phone], "It is in " + possessive(who) + " book once the link is paid."];
          return [request.kind === "pack" && !thing.asCode ? "The " + at.plural(thing.count, "visit") + " are in " + possessive(who) + " book right away." : client.email ? "The code goes to " + client.email + "." : "The code is shown here, to hand over."];
        },
        button: function (state) {
          const pay = state.pay || ways[0];
          return isPlan ? "Send " + who + " the link to join, " + at.exact(cents) + eachWords(thing) : pay === "link" ? "Send a link for " + at.exact(cents) : paidButton(at, cents, pay);
        },
        done: async function (got) {
          if (got.link) return { say: "The link went to " + got.sentTo + ".", body: await codeOf(at, got.link.url || got.link, upper(who) + " can also scan this.") };
          return { say: "Sold. " + what + ", " + at.exact(cents) + ".", more: got.emailed && got.sentTo && list(got.vouchers).length ? "The code went to " + got.sentTo + "." : null, body: await codesToShow(at, got.vouchers) };
        }
      };
    });
    if (answer) at.go("client", client.id, { replace: true });
  }

  // ---------------------------------------------------------- using one, giving one

  async function useSlip(at, voucher, who) {
    const lanes = lanesOf(at);
    const most = voucher.kind === "pass" ? 1 : Math.min(5, voucher.usesLeft || 1);
    const what = voucher.kind === "pass" || lanes.length ? "wash" : "visit";
    return at.slip(function () {
      return {
        head: voucherName(at, voucher), op: "voucher.redeem", free: true, doing: "Taking it", back: "Go back, use nothing",
        rows: [["Now", worthWords(at, voucher)]],
        draw: function (state, slip_, ui) {
          if (!state.uses) state.uses = 1;
          if (!given(state.lane)) state.lane = lanes.length ? lanes[0].id : "";
          return [
            most > 1 ? pick(ui, slip_, "uses", "How many?", Array.from({ length: most }, function (_, i) { return { id: i + 1, name: String(i + 1) }; })) : null,
            lanes.length ? pick(ui, slip_, "lane", "Where do they line up?", lanes.map(function (one) { return { id: one.id, name: laneName(at, one) }; }).concat([{ id: "", name: "Not in the line" }])) : null
          ];
        },
        args: function (state) { return Object.assign({ voucherId: voucher.id, uses: state.uses || 1 }, state.lane ? { lane: state.lane } : null); },
        button: function (state) { return (state.uses || 1) > 1 ? "Use " + state.uses + " " + what + (what === "wash" ? "es" : "s") : "Use one " + what; },
        done: function (got) { return { say: got.left, more: got.entry && lanes.length ? upper(who) + " is in the line." : null }; }
      };
    });
  }

  const REASONS = [{ id: "goodwill", name: "Goodwill" }, { id: "correction", name: "Correcting a mistake" }, { id: "other", name: "Other" }];

  async function creditSlip(at, client, credits, serviceId) {
    const who = whoOf(at, client);
    const services = freeServices(at);
    const typed = at.keep.typed = at.keep.typed || {};
    delete typed["free-service"];
    const leftOf = function (id) { const found = list(credits).find(function (one) { return one.serviceId === id; }); return found ? found.left : 0; };
    return at.slip(function () {
      return {
        head: "A free visit for " + who, op: "credit.adjust", free: true, doing: "Saving", back: "Go back, change nothing",
        draw: function (state, slip_, ui) {
          if (!state.service) state.service = serviceId || (services[0] && services[0].id);
          if (!state.way) state.way = "give";
          if (!state.count) state.count = 1;
          if (!state.reason) state.reason = "goodwill";
          const there = leftOf(state.service);
          const most = state.way === "take" ? Math.min(5, there) : 5;
          if (state.count > most) state.count = Math.max(1, most);
          return [
            serviceId || services.length < 2 ? ui.p(thingName(at, state.service) + ".") : ui.box({ name: "free-service", label: "Which one?", type: "choice", value: state.service, choices: services.map(function (one) { return { id: one.id, name: one.name, note: leftOf(one.id) ? leftOf(one.id) + " there now" : null }; }), on: function (id) { state.service = id; if (!leftOf(id)) state.way = "give"; slip_.redraw(); } }),
            there ? pick(ui, slip_, "way", at.plural(there, "visit") + " there now", [{ id: "give", name: "Give more" }, { id: "take", name: "Take back" }]) : null,
            pick(ui, slip_, "count", "How many?", Array.from({ length: most }, function (_, i) { return { id: i + 1, name: String(i + 1) }; })),
            pick(ui, slip_, "reason", "Why?", REASONS)
          ];
        },
        args: function (state) { return { clientId: client.id, serviceId: state.service, delta: (state.way === "take" ? -1 : 1) * state.count, reason: state.reason }; },
        button: function (state) { const word = state.way === "take" ? "visit" : "free visit"; return (state.way === "take" ? "Take back " : "Give ") + ((state.count || 1) === 1 ? "one " + word : state.count + " " + word + "s"); },
        done: function (got) { return { say: upper(who) + " has " + at.plural(got.left, "visit") + " there now." }; }
      };
    });
  }

  // ---------------------------------------------------------- who has a plan

  function planFold(at, plan, who, isInFile) {
    const ui = at.ui;
    const late = plan.status === "past_due";
    const name = isInFile ? plan.name : plan.clientName || "No name";
    const left = plan.left && typeof plan.left === "object" ? plan.left.period : plan.left;
    const state = plan.endsAt ? "Ends " + dayOf(at, plan.endsAt) : late ? "The last bill did not go through" : plan.nextBillAt ? "Next bill " + dayOf(at, plan.nextBillAt) : null;
    const car = plan.vehicle ? carName(plan.vehicle, true) + (plan.vehicle.plate ? ", " + plan.vehicle.plate : "") : null;
    return ui.fold({
      word: plan.pass && plan.pass.status === "active" && useLane(at) ? { key: "use-" + plan.pass.id, say: "Use a wash", open: function () { useSlip(at, plan.pass, who); } } : null,
      key: "plan-" + plan.id, name: name, alert: late, soft: !!plan.endsAt, note: [[isInFile ? null : plan.name, car].filter(Boolean).join(". "), state],
      right: given(left) ? left + " left" : plan.works === false ? "Stopped" : isInFile ? "" : "No limit",
      body: function () {
        const nextCents = given(plan.nextBillCents) ? plan.nextBillCents : null;
        return [
          ui.bill([
            nextCents !== null && plan.nextBillAt ? ["Next bill, " + dayOf(at, plan.nextBillAt), nextCents] : null,
            plan.card ? ["Card", cardWords(plan.card, isDemo(at))] : null,
            plan.hint ? ["Pass", "Ending " + plan.hint] : null,
            plan.startedAt ? ["Since", dayOf(at, plan.startedAt)] : null
          ].filter(Boolean), { total: false }),
          plan.why && plan.works === false ? ui.p(plan.why) : null,
          ui.buttons([
            isInFile || !plan.clientId ? null : { key: "who-" + plan.id, say: "Open " + who, go: ["client", plan.clientId] },
            !at.isOwner ? null : { key: "card-" + plan.id, say: "Send the link to change the card", doing: "Sending", do: async function () {
              const got = await at.ask("plan.cardLink", { id: plan.id });
              if (got.ok) at.said("The link went to " + got.sentTo + ". It works for 15 minutes.");
              return got;
            } },
            !at.isOwner || plan.endsAt ? null : { key: "stop-" + plan.id, say: "Stop the plan", open: function () { return stopSlip(at, plan, who); } }
          ])
        ];
      }
    });
  }

  function stopSlip(at, plan, who) {
    return at.slip(function () {
      return {
        head: "Stop " + possessive(who) + " plan", free: true, op: "plan.stop", args: { id: plan.id },
        rows: [["Plan", plan.name], plan.nextBillAt ? upper(who) + " keeps it until " + dayOf(at, plan.nextBillAt) + "." : null, "Nothing more is charged after that. Nothing goes back."],
        button: "Stop the plan", doing: "Stopping", back: "Keep it running", look: async function () {
          const now = await at.ask("plans", {});
          return now.ok && !now.rows.some(function (one) { return one.id === plan.id && !one.endsAt; });
        },
        done: function (got) { return { say: got.message }; }
      };
    });
  }

  function drawMembers(at, data) {
    const ui = at.ui;
    const rank = function (one) { return one.status === "past_due" ? 0 : one.endsAt ? 2 : 1; };
    const rows = data.rows.slice().sort(function (a, b) { return rank(a) - rank(b) || String(a.clientName || "").localeCompare(String(b.clientName || "")); });
    const late = rows.filter(function (one) { return one.status === "past_due"; }).length;
    const going = rows.filter(function (one) { return one.endsAt; }).length;
    const words = ui.sentence(at.plural(rows.length - going, "member") + (going ? ", " + going + " more until their time is up" : "") + "." + (late ? " " + (late === 1 ? "One card" : late + " cards") + " did not go through." : ""));
    return {
      title: "Members",
      body: [ui.el("h1", { tabindex: "-1" }, "Members"),
        rows.length ? [ui.el("p", words), ui.rows(rows.map(function (one) { return planFold(at, one, one.clientName ? at.first(one.clientName) : "this client", false); })), data.more ? ui.soft("Only the newest are here.") : null]
          : ui.p("Nobody has a plan yet. Sell one from a client’s page, or wait for the first one from the site.")]
    };
  }

  // ---------------------------------------------------------- gift cards and codes

  const GIFT_KINDS = [["", "All"], ["gift", "Gift cards"], ["code", "Codes"], ["pass", "Passes"]];

  function giftTitle(at) { return at.shop.gift ? sellsCodes(at) ? "Gift cards and codes" : "Gift cards" : "Codes"; }

  /* A whole code is eight letters and numbers or more. Four are its ending, and only the owner may go through those. */
  function isWholeCode(text) { return /\d/.test(text) && String(text || "").replace(/[^a-z0-9]/gi, "").length >= 8; }

  async function loadGifts(at) {
    const keep = at.keep;
    for (;;) {
      const q = keep.q || "";
      const kind = keep.kind || "";
      let got;
      if (isWholeCode(q) || (!at.isOwner && q)) {
        const seen = await at.ask("voucher.look", { code: q });
        if (!seen.ok && !["not_found", "bad_request"].includes(seen.error.code)) return seen;
        got = { ok: true, rows: seen.ok ? [seen.voucher] : [], why: seen.ok ? null : seen.error.message };
      } else if (at.isOwner) {
        got = await at.ask("vouchers", Object.assign(q ? { q: q } : {}, kind ? { kind: kind } : {}));
        if (!got.ok) return got;
      } else got = { ok: true, rows: null };
      if (q === (keep.q || "") && kind === (keep.kind || "")) return Object.assign({ q: q }, got);
    }
  }

  function giftRow(at, one) {
    const to = one.recipient && one.recipient.name;
    const state = { void: "Stopped", used: "Used up", frozen: "Paused" }[one.status] || null;
    return {
      key: one.id, name: voucherName(at, one), soft: one.status === "void" || one.status === "used", right: one.status === "void" ? "" : worthWords(at, one), go: ["people-gift", one.id], chosen: at.openId === one.id,
      note: [[to ? "For " + to : null, one.boughtBy && one.boughtBy !== to ? "from " + one.boughtBy : null].filter(Boolean).join(", "), state || sentWords(at, one)]
    };
  }

  function sentWords(at, one) {
    if (one.kind === "pass") return one.plan ? one.plan.name : null;
    if (one.deliveredAt) return "Sent " + dayOf(at, one.deliveredAt);
    if (one.deliverAt && one.deliverAt > at.now()) return "Goes out " + dayOf(at, one.deliverAt);
    return one.boughtAt || one.createdAt ? "Bought " + dayOf(at, one.boughtAt || one.createdAt) : null;
  }

  function drawGifts(at, data) {
    const ui = at.ui;
    const keep = at.keep;
    const box = ui.search({ label: at.isOwner ? "The code, its last four, or a name" : "Type the whole code", on: function (text) { if (text === (keep.q || "")) return; keep.q = text; at.again(true); } });
    box.control.setAttribute("autocapitalize", "characters");
    const kinds = GIFT_KINDS.filter(function (one) { return one[0] === "" || (one[0] === "gift" ? !!at.shop.gift : one[0] === "code" ? sellsCodes(at) || list(at.shop.packs).some(function (pack) { return pack.asCode; }) : list(at.shop.plans).some(function (plan) { return plan.asCode; })); });
    const rows = data.rows;
    return {
      title: giftTitle(at),
      body: [
        ui.el("h1", { tabindex: "-1" }, giftTitle(at)), box,
        at.isOwner && kinds.length > 2 && !data.q ? ui.el("div.k-wordrow", { role: "group", "aria-label": "Which ones" }, kinds.map(function (one) { return ui.word({ class: "k-word--short", key: "kind-" + one[0], say: one[1], on: (keep.kind || "") === one[0], open: function () { keep.kind = one[0]; at.again(true); } }); })) : null,
        rows === null ? ui.soft("The code is on the card, or in the email they got.") : rows.length ? ui.rows(rows.map(function (one) { return giftRow(at, one); }))
          : ui.p(data.q ? data.why || "Nothing by that code or name." : keep.kind ? "None of those yet." : "None yet. The first one sold shows up here."),
        data.more ? ui.soft("Only the newest are here. Search for an older one.") : null
      ],
      none: at.wide ? [ui.el("h1", { tabindex: "-1" }, giftTitle(at)), ui.soft("Pick one at the left to see what is on it.")] : null,
      slab: at.isOwner && at.shop.gift ? { say: "Sell a gift card", go: ["people-issue"] } : null
    };
  }

  function drawGift(at, data) {
    const ui = at.ui;
    const one = data.voucher;
    const to = one.recipient || {};
    const isMoney = one.kind === "gift";
    const alive = one.status === "active" || one.status === "used";
    const canUse = one.status === "active" && one.works !== false && (one.kind === "pass" || one.usesLeft > 0) && useLane(at);
    const facts = [
      isMoney && one.initialCents && one.initialCents !== one.balanceCents ? ["It began with", at.exact(one.initialCents)] : null,
      one.what && !isMoney ? ["Good for", one.what.replace(/^Gift card for /, "")] : null,
      to.name ? ["For", to.name] : null, to.email ? ["Email", to.email] : null,
      one.boughtBy && one.boughtBy !== to.name ? ["From", one.boughtBy] : null, one.message ? ["They wrote", one.message] : null,
      one.boughtAt ? ["Bought", dayOf(at, one.boughtAt)] : null,
      one.deliveredAt ? ["Sent", dayOf(at, one.deliveredAt)] : one.deliverAt ? ["Goes out", dayOf(at, one.deliverAt)] : null,
      one.lastUsedAt ? ["Last used", dayOf(at, one.lastUsedAt)] : null, one.expiresAt ? ["Ends", dayOf(at, one.expiresAt)] : isMoney ? ["Ends", "Never"] : null
    ].filter(Boolean);
    // A card that was handed over at the desk went to nobody, so there is nowhere to send it again.
    const email = to.email || one.deliveredAt || one.kind === "code";
    const resend = { say: "Send it again", doing: "Sending", do: function () { return sendAgain(at, one, false); } };
    const canSend = at.isOwner && one.status === "active" && one.kind !== "pass" && !!email;
    const rows = at.isOwner && alive ? [
      canSend ? { key: "again", name: "Send it again", note: to.email ? "Goes to " + to.email + ", where it went the first time" : "Goes where it went the first time", doing: "Sending", do: resend.do } : null,
      canSend ? { key: "new-code", name: "Send it with a new code", note: "The old code stops working. For a card somebody else got hold of", open: function () { newCodeSlip(at, one, to); } } : null,
      one.kind === "pass" ? null : { key: "correct", name: isMoney ? "Correct the balance" : "Correct what is left", open: function () { adjustSlip(at, one); } },
      { key: "stop", name: isMoney || one.kind === "service" ? "Stop this card" : "Stop this code", open: function () { voidSlip(at, one); } }
    ] : [];
    return {
      title: voucherName(at, one),
      body: [
        ui.el("h1", { tabindex: "-1" }, voucherName(at, one)),
        ui.el("p.k-due", one.status === "void" ? "Stopped" : worthWords(at, one) || "In use"),
        one.why ? ui.el("p.is-alert", one.why) : null,
        ui.slabSpot(),
        ui.el("dl.k-facts", facts.map(function (fact) { return ui.el("div", ui.el("dt", fact[0]), ui.el("dd", fact[1])); })),
        one.clientId ? ui.rows([{ key: "owner", name: "Open their file", go: ["client", one.clientId] }]) : null,
        rows.length ? [ui.head("Change it"), ui.rows(rows)] : null
      ],
      slab: canUse ? { say: "Use a wash", open: function () { useSlip(at, one, to.name ? at.first(to.name) : "it"); } } : null
    };
  }

  async function sendAgain(at, one, newCode) {
    const got = await at.ask("voucher.resend", Object.assign({ id: one.id }, newCode ? { newCode: true } : {}));
    if (got.ok) at.said(got.sentTo ? "Sent to " + got.sentTo + "." : "The new code goes out on its day.");
    return got;
  }

  function newCodeSlip(at, one, to) {
    return at.slip({
      head: "A new code for " + (to.name ? at.first(to.name) : "this card"), free: true, op: "voucher.resend", args: { id: one.id, newCode: true },
      rows: ["The code ending " + one.hint + " stops working at once.", "What is on it stays on it.", to.email ? ["Goes to", to.email] : null], button: "Send a new code", doing: "Sending", back: "Keep the old code",
      done: function (got) { return { say: got.sentTo ? "The new code went to " + got.sentTo + "." : "The new code goes out on its day." }; }
    });
  }

  const GIFT_REASONS = REASONS.slice(0, 2).concat([{ id: "replaced", name: "In place of another" }, REASONS[2]]);

  async function adjustSlip(at, seen) {
    const isMoney = seen.kind === "gift";
    delete (at.keep.typed || {})["adjust-by"];
    let box = null;
    return at.slip(async function () {
      const now = await at.ask("voucher.look", { voucherId: seen.id });
      if (!now.ok) return now;
      const one = now.voucher;
      const by = function () {
        const typed = box ? box.control.value.trim() : "";
        const value = isMoney ? at.cents(typed) : /^\d{1,3}$/.test(typed) ? Number(typed) : null;
        return value || null;
      };
      return {
        head: isMoney ? "Correct the balance" : "Correct what is left", op: "voucher.adjust", free: true, doing: "Saving", back: "Go back, change nothing",
        rows: [["Now", worthWords(at, one)]],
        draw: function (state, slip_, ui) {
          if (!state.way) state.way = "add";
          if (!state.reason) state.reason = "goodwill";
          box = ui.box({ name: "adjust-by", label: isMoney ? "How much?" : "How many?", type: isMoney ? "money" : "number", need: isMoney ? "Type an amount, like 13.50." : "Type a number.", big: true, on: function () { slip_.update(); }, check: function (value) { return value > 0 ? null : "It has to be more than nothing."; } });
          return [pick(ui, slip_, "way", "Which way?", [{ id: "add", name: "Add to it" }, { id: "take", name: "Take off" }]), box, pick(ui, slip_, "reason", "Why?", GIFT_REASONS)];
        },
        args: function (state) {
          const value = box.read();
          if (value === undefined) return null;
          const signed = (state.way === "take" ? -1 : 1) * value;
          return Object.assign({ id: one.id, reason: state.reason }, isMoney ? { amountCents: signed } : { uses: signed });
        },
        button: function (state) {
          const value = by();
          const amount = value ? isMoney ? at.exact(value) : String(value) : "it";
          return state.way === "take" ? "Take " + amount + " off" : "Add " + amount;
        },
        done: function (got) { return { say: (isMoney ? at.exact(got.voucher.balanceCents) : at.plural(got.voucher.usesLeft, "use")) + (got.voucher.usesLeft === 1 || isMoney ? " is" : " are") + " on it now." }; }
      };
    });
  }

  function voidSlip(at, seen) {
    return at.slip(async function () {
      const now = await at.ask("voucher.look", { voucherId: seen.id });
      if (!now.ok) return now;
      const one = now.voucher;
      const isMoney = one.kind === "gift";
      const word = isMoney || one.kind === "service" ? "card" : "code";
      return {
        head: "Stop " + lower(voucherName(at, one)), cents: isMoney ? one.balanceCents : undefined, free: true, op: "voucher.void",
        args: function (state) { return { id: one.id, reason: state.reason || "correction" }; },
        rows: [(isMoney ? at.exact(one.balanceCents) + " is still on it. " : one.usesLeft ? at.plural(one.usesLeft, "use") + (one.usesLeft === 1 ? " is" : " are") + " still on it. " : "") + "Stopping it doesn’t refund anyone.", "It can’t be started again."],
        draw: function (state, slip_, ui) { if (!state.reason) state.reason = "correction"; return pick(ui, slip_, "reason", "Why?", GIFT_REASONS); },
        button: "Stop this " + word, doing: "Stopping", back: "Keep it",
        look: async function () { const after = await at.ask("voucher.look", { voucherId: one.id }); return after.ok && after.voucher.status === "void"; },
        done: function () { return { say: "The " + word + " is stopped." }; }
      };
    });
  }

  function drawIssue(at) {
    const ui = at.ui;
    const gift = at.shop.gift;
    const keep = at.keep;
    if (!gift) return { title: "Gift card", body: [ui.el("h1", { tabindex: "-1" }, "There are no gift cards here."), ui.p("They have not been set up for this shop.")] };
    const buyer = at.hand.client || null;
    const typed = keep.typed = keep.typed || {};
    const amounts = list(gift.amountsCents);
    const services = list(gift.services).map(function (id) { return thingOf(at, id); }).filter(Boolean);
    const first = amounts.length ? "c" + amounts[0] : "other";
    const other = ui.box({ name: "other", label: "The amount", type: "money", need: "Type an amount, like 45." });
    other.hidden = (typed.worth || first) !== "other";
    const worth = ui.box({
      name: "worth", label: "What is on it?", type: "choice", value: first, on: function (value) { other.hidden = value !== "other"; if (!other.hidden) other.control.focus(); },
      choices: amounts.map(function (cents) { return { id: "c" + cents, name: at.money(cents) }; }).concat([{ id: "other", name: "Another amount" }], services.map(function (one) { return { id: "s" + one.id, name: one.name, note: at.money(one.priceCents) }; }))
    });
    const to = [
      ui.box({ name: "toName", label: "Who is it for?", need: "Write a name on the card.", max: 80 }),
      ui.box({ name: "toEmail", label: "Their email", type: "email", help: "The card goes there. Leave it empty and it is shown here, to hand over." }),
      ui.box({ name: "message", label: "A few words with it", type: "long", rows: 2, max: 300 })
    ];
    const from = buyer ? [] : [ui.box({ name: "fromName", label: "Who gives it?", help: "Leave it empty when it is from the shop.", max: 80 }), ui.box({ name: "fromEmail", label: "Their email, for the receipt", type: "email" })];
    const form = pageForm(at, [worth, other].concat(to, from), { "to.name": "toName", "to.email": "toEmail", "client.name": "fromName", "client.email": "fromEmail", serviceId: "worth" });
    const read = function () {
      const value = worth.read();
      const amount = value === "other" ? other.read() : null;
      const rest = {};
      if (value === undefined || amount === undefined) return null;
      for (const box of to.concat(from)) { rest[box.boxName] = box.read(); if (rest[box.boxName] === undefined) return null; }
      if (rest.fromEmail && !rest.fromName) { from[0].fail("Write the name too."); return null; }
      const giver = buyer ? personArg(buyer) : rest.fromName ? personArg({ name: rest.fromName, email: rest.fromEmail }) : null;
      const service = value.charAt(0) === "s" ? value.slice(1) : null;
      return {
        service: service, giver: giver,
        args: Object.assign(service ? { serviceId: service } : { amountCents: value === "other" ? amount : Number(value.slice(1)) }, { to: personArg({ name: rest.toName, email: rest.toEmail }) }, giver ? { client: giver } : null, rest.message ? { message: rest.message } : null)
      };
    };
    return {
      title: "Sell a gift card",
      body: [ui.el("h1", { tabindex: "-1" }, "Sell a gift card"), buyer ? ui.p("Bought by " + (buyer.name || buyer.email || buyer.phone) + ".") : null, form],
      slab: { say: "Go on to the money", open: async function () {
        const wanted = read();
        if (!wanted) return;
        const answer = await issueSlip(at, wanted, form);
        if (!answer) return;
        keep.typed = {};
        at.go("people-gift", answer.voucher.id, { replace: true });
      } }
    };
  }

  function personArg(person) {
    return Object.assign({ name: person.name || person.email || person.phone }, person.email ? { email: person.email } : null, person.phone ? { phone: person.phone } : null);
  }

  function issueSlip(at, wanted, form) {
    const args = wanted.args;
    let layer = null;
    return at.slip(async function () {
      // A service costs what it costs on the list. The core's own answer, as for everything on a slip.
      const quote = await at.core.quote(Object.assign({ kind: "gift", to: args.to }, args.serviceId ? { serviceId: args.serviceId } : { amountCents: args.amountCents }));
      const cents = quote.ok ? quote.totalCents : args.amountCents;
      if (!quote.ok && !given(cents)) return quote;
      const name = at.first(args.to.name);
      const what = wanted.service ? thingName(at, wanted.service) : at.exact(cents);
      return {
        head: "A gift card for " + args.to.name, cents: function (state) { return state.pay === "none" ? 0 : cents; }, op: "voucher.issue", doing: "Making it", back: "Go back, sell nothing",
        args: function (state) { return Object.assign({}, args, { pay: state.pay || "cash" }); },
        draw: function (state, slip_, ui) { layer = slip_; return payPart(at, slip_, ui, cents, ["cash", "reader", "none"]); },
        rows: function (state) {
          return [["On it", what], ["From", wanted.giver ? wanted.giver.name : at.shop.name], args.to.email ? ["Goes to", args.to.email] : "The code is shown here, to hand over.", state.pay === "none" ? "You take nothing for it. " + name + " can spend it like any other." : null];
        },
        button: function (state) { return state.pay === "none" ? "Give " + name + " the card" : paidButton(at, cents, state.pay || "cash"); },
        fail: function (error) { if (/^(to|client|message|amountCents|serviceId)/.test(error.field || "") && layer) { layer.close(); form.fail(error); } },
        done: async function (got) {
          return { say: got.emailed ? "The card is on its way to " + name + "." : "The card is ready.", body: await codesToShow(at, [Object.assign({}, got.voucher, { shown: got.shown, qr: got.qr })]) };
        }
      };
    });
  }

  // ---------------------------------------------------------------------
  // 8. A client list from another system. The file is read here in the page and only what is picked goes to the core.
  // ---------------------------------------------------------------------

  const COLUMNS = [["", "Leave it out"], ["name", "Name"], ["first", "First name"], ["last", "Last name"], ["email", "Email"], ["phone", "Phone"], ["note", "Note"], ["tags", "Tags"], ["lastVisit", "Last visit"]];

  /* Rows of cells out of a CSV file, or of what was copied out of a spreadsheet. Quotes hold commas, line ends and,
     doubled, a quote. */
  function readTable(text) {
    const clean = String(text || "").replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
    const between = delimiterOf(clean);
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < clean.length; i += 1) {
      const sign = clean[i];
      if (quoted) {
        if (sign !== "\"") cell += sign;
        else if (clean[i + 1] === "\"") { cell += "\""; i += 1; } else quoted = false;
      } else if (sign === "\"" && !cell.trim()) { quoted = true; cell = ""; } else if (sign === between) { row.push(cell.trim()); cell = ""; } else if (sign === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; } else cell += sign;
    }
    row.push(cell.trim());
    rows.push(row);
    return rows.filter(function (one) { return one.some(Boolean); });
  }

  function delimiterOf(text) {
    const line = text.slice(0, 5000).replace(/"[^"]*"/g, "").split("\n").find(function (one) { return one.trim(); }) || "";
    return ["\t", ";", ","].map(function (sign) { return [line.split(sign).length, sign]; }).sort(function (a, b) { return b[0] - a[0]; })[0][1];
  }

  /* What a column most likely is, by its name and else by what is in it. Every kind only once, except notes. */
  function guessColumns(rows) {
    const head = rows[0] || [];
    const isHead = !head.some(function (cell) { return /@|\d{5,}/.test(cell); }) && head.some(function (cell) { return nameKind(cell) !== ""; });
    const body = isHead ? rows.slice(1) : rows;
    const width = rows.reduce(function (most, row) { return Math.max(most, row.length); }, 0);
    const taken = new Set();
    const columns = [];
    for (let i = 0; i < width; i += 1) {
      let kind = isHead ? nameKind(head[i] || "") : "";
      if (!isHead) {
        const some = body.slice(0, 20).map(function (row) { return row[i] || ""; }).filter(Boolean);
        const most = function (test) { return some.length > 0 && some.filter(test).length * 2 > some.length; };
        kind = most(function (cell) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cell); }) ? "email" : most(function (cell) { return readDate(cell) !== null; }) ? "lastVisit"
          : most(function (cell) { return /^[\d\s()+.-]+$/.test(cell) && cell.replace(/\D/g, "").length >= 7; }) ? "phone" : most(function (cell) { return /^[\p{L}][\p{L}\s'.-]+$/u.test(cell); }) ? "name" : "";
      }
      if (kind !== "note" && taken.has(kind)) kind = "";
      if (kind) taken.add(kind);
      columns.push(kind);
    }
    // "Name" beside "Last name" holds the first name.
    if (columns.includes("last") && !columns.includes("first") && columns.includes("name")) columns[columns.indexOf("name")] = "first";
    return { isHead: isHead, columns: columns };
  }

  function nameKind(title) {
    const word = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (/^(first|given|fore) ?name$|^first$/.test(word)) return "first";
    if (/^(last|family|sur) ?name$|^last$/.test(word)) return "last";
    if (/last (visit|appointment|seen|booking|service)|most recent/.test(word)) return "lastVisit";
    if (/opt|marketing|consent|subscri|birth/.test(word)) return "";
    if (/e ?mail/.test(word)) return "email";
    if (/phone|mobile|cell|^tel/.test(word)) return "phone";
    if (/note|comment|remark/.test(word)) return "note";
    if (/^(tags?|labels?|groups?)$/.test(word)) return "tags";
    return /^((client|customer|full|contact|display|guest) )?name$|^(client|customer|guest)$/.test(word) ? "name" : "";
  }

  /* "12/8/2026", "2026-12-08 14:30", "Dec 8, 2026", "8 December 2026" -> "2026-12-08", or null. The month comes first
     as in the United States, unless that can not be, or another date of the same list has shown that the day does. */
  function readDate(text, isDayFirst) {
    const value = String(text || "").trim();
    const names = MONTHS.map(function (one) { return one.slice(0, 3).toLowerCase(); });
    let found = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\D|$)/.exec(value);
    if (found) return dateOf(found[1], found[2], found[3]);
    found = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\D|$)/.exec(value);
    if (found) return isDayFirst || Number(found[1]) > 12 ? dateOf(found[3], found[2], found[1]) : dateOf(found[3], found[1], found[2]);
    found = /^(?:[a-z]{3,9},?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(value);
    if (found) return dateOf(found[3], names.indexOf(found[1].slice(0, 3).toLowerCase()) + 1, found[2]);
    found = /^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})\b/i.exec(value);
    return found ? dateOf(found[3], names.indexOf(found[2].slice(0, 3).toLowerCase()) + 1, found[1]) : null;
  }

  function dateOf(year, month, day) {
    const full = Number(year) < 100 ? 2000 + Number(year) : Number(year);
    const date = new Date(Date.UTC(full, month - 1, day));
    return month >= 1 && date.getUTCMonth() === month - 1 && date.getUTCDate() === Number(day) ? date.toISOString().slice(0, 10) : null;
  }

  function dayComesFirst(rows, column) {
    return rows.some(function (row) { const found = /^(\d{1,2})[-/.]\d{1,2}[-/.]\d{2,4}/.exec(row[column] || ""); return !!found && Number(found[1]) > 12; });
  }

  /* "Orozco, Danny" is how some systems write it. Nobody is greeted that way. */
  function plainName(name) {
    const found = /^([^,]+),\s*([^,]+)$/.exec(name);
    return found && !/^(jr|sr|ii|iii|iv|inc|llc|ltd|co|md|phd|dds)\.?$/i.test(found[2].trim()) ? found[2].trim() + " " + found[1].trim() : name;
  }

  /* One row as the core takes it. Empty cells are left out. */
  function personOf(cells, columns, isDayFirst) {
    const of = function (kind) { return columns.map(function (one, i) { return one === kind ? (cells[i] || "").trim() : ""; }).filter(Boolean); };
    const out = {};
    const name = plainName(of("name")[0] || "") || of("first").concat(of("last")).join(" ");
    if (name) out.name = name;
    if (of("email")[0]) out.email = of("email")[0];
    if (of("phone")[0]) out.phone = of("phone")[0];
    const note = of("note").join("\n");
    if (note) out.note = note;
    const tags = of("tags")[0] ? tagsOf(of("tags")[0].replace(/[;|]/g, ",")) : [];
    if (tags.length) out.tags = tags.slice(0, 20);
    const last = of("lastVisit")[0] ? readDate(of("lastVisit")[0], isDayFirst) : null;
    if (last) out.lastVisit = last;
    return out;
  }

  function takeList(at, text, name) {
    const keep = at.keep;
    const rows = readTable(text);
    const guess = guessColumns(rows);
    const people = rows.length - (guess.isHead ? 1 : 0);
    keep.listError = !rows.length || people < 1 ? "There is nobody in it. The list needs one person on every line." : !guess.columns.some(Boolean) && rows[0].length < 2 ? "We could not make out a list in this. Export it as CSV and try again."
      : people > IMPORT_MOST ? "That is more than " + IMPORT_MOST.toLocaleString("en-US") + " people. Bring it in as two files." : null;
    keep.list = keep.listError ? null : { rows: rows, isHead: guess.isHead, columns: guess.columns, name: name };
    keep.run = null;
    at.redraw();
  }

  function drawImport(at) {
    const keep = at.keep;
    if (keep.run) return drawRun(at, keep.run);
    return keep.list ? drawLook(at, keep.list) : drawPickList(at);
  }

  function drawPickList(at) {
    const ui = at.ui;
    const keep = at.keep;
    const file = ui.el("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/plain", class: "k-hide", id: "k-list-file", "data-name": "list-file", "data-drawn": String(drawn += 1), onchange: function () {
      const one = file.files && file.files[0];
      if (!one) return;
      if (one.size > 12 * 1024 * 1024) { keep.listError = "That file is too large for a client list."; at.redraw(); return; }
      const reader = new root.FileReader();
      reader.onload = function () {
        // A spreadsheet file is a zip file and starts with PK. Older ones start with D0 CF.
        const bytes = new Uint8Array(reader.result);
        if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) { keep.listError = "That is a spreadsheet file. Open it, save it as CSV, and pick that one."; at.redraw(); return; }
        takeList(at, textOf(bytes), one.name);
      };
      reader.onerror = function () { keep.listError = "That file could not be read."; at.redraw(); };
      reader.readAsArrayBuffer(one);
    } });
    const paste = ui.box({ name: "paste", label: "Or paste it here", help: "Straight out of a spreadsheet works too.", type: "long", rows: 6, need: "Pick a file, or paste the list.", attrs: { autocomplete: "off", spellcheck: "false" } });
    return {
      title: "Bring in a client list",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Bring in a client list"),
        ui.p("Export the clients from your old booking system as a CSV file. The next page shows how we read it. Nothing is saved before you say so."),
        ui.el("div.k-btns.k-pickfile", file, ui.el("label.k-btn.k-btn--main", { for: "k-list-file" }, ui.el("span", "Pick the file"))),
        ui.el("p.k-box__error", { role: "alert", hidden: !keep.listError }, keep.listError || ""), paste
      ],
      slab: { say: "Look at the list", open: function () { const text = paste.read(); if (text !== undefined) takeList(at, text, null); } }
    };
  }

  /* Most files are UTF-8. An old Windows one is not, and shows itself by letters that can not be. */
  function textOf(bytes) {
    try {
      return new root.TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : "utf-8", { fatal: true }).decode(bytes);
    } catch (err) {
      return new root.TextDecoder("windows-1252").decode(bytes);
    }
  }

  /* A cell as it will stand in the book: a date in words, so that a day taken for a month is seen. */
  function cellWords(at, kind, cell, isDayFirst) {
    if (kind === "name") return plainName(cell);
    if (kind !== "lastVisit" || !cell) return cell;
    const date = readDate(cell, isDayFirst);
    return date ? MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3) + " " + Number(date.slice(8)) + ", " + date.slice(0, 4) : "Can’t read " + cell;
  }

  function bodyOf(found) { return found.isHead ? found.rows.slice(1) : found.rows; }

  function drawLook(at, found) {
    const ui = at.ui;
    const keep = at.keep;
    const body = bodyOf(found);
    const columns = found.columns;
    const isDayFirst = dayComesFirst(body, columns.indexOf("lastVisit"));
    const canGo = ["name", "first", "last", "email", "phone"].some(function (one) { return columns.includes(one); });
    const badDates = columns.includes("lastVisit") && body.slice(0, 50).every(function (row) { const cell = row[columns.indexOf("lastVisit")]; return !cell || !readDate(cell); });
    const say = "Bring in " + at.plural(body.length, "person", "people");
    return {
      title: "Bring in a client list", class: "k-page--import",
      body: [
        ui.el("h1", { tabindex: "-1" }, "Is this right?"),
        ui.p(at.plural(body.length, "person", "people") + (found.name ? " in " + found.name : "") + ". Check what every column is. These are the first three lines."),
        ui.el("div.k-columns", columns.map(function (kind, i) {
          const id = "k-column-" + i;
          const title = found.isHead && found.rows[0][i] ? found.rows[0][i] : "Column " + (i + 1);
          return ui.el("div.k-column", { class: kind ? null : "is-out" },
            ui.el("label", { for: id }, title),
            ui.el("select", { id: id, "data-name": "column-" + i, onchange: function (event) {
              const wanted = event.target.value;
              if (wanted && wanted !== "note") columns.forEach(function (one, j) { if (one === wanted && j !== i) columns[j] = ""; });
              columns[i] = wanted;
              at.redraw();
              const again = root.document.getElementById(id);
              if (again) again.focus();
            } }, COLUMNS.map(function (one) { return ui.el("option", { value: one[0], selected: one[0] === kind }, one[1]); })),
            ui.el("ul", body.slice(0, 3).map(function (row) { return ui.el("li", cellWords(at, kind, row[i], isDayFirst) || "\u00a0"); })));
        })),
        ui.box({ name: "isHead", label: "The first line has the names of the columns", type: "check", value: found.isHead, on: function (value) { found.isHead = value; at.redraw(); } }),
        canGo ? null : ui.el("p.is-alert", "Pick the column with the name, the email or the phone."),
        badDates ? ui.el("p.is-alert", "We can’t read those dates, so the last visit is left out.") : null,
        ui.p("Nobody is signed up for reminders by this. They have to say yes themselves."),
        ui.buttons([{ key: "other-list", say: "Take another list", open: function () { keep.list = null; keep.typed = {}; at.redraw(); } }])
      ],
      slab: canGo && body.length ? { say: say, doing: "Starting", open: function () { runList(at, found); } } : null
    };
  }

  /* In lots, so that a long list never waits for one answer. A lot that was already saved adds nobody the second time:
     the core knows people by their email or their number. */
  async function runList(at, found) {
    const keep = at.keep;
    const body = bodyOf(found);
    const run = keep.run && !keep.run.isOver ? keep.run : { added: 0, updated: 0, unchanged: 0, skipped: [], done: 0, total: body.length };
    if (run.isGoing) return;
    keep.run = run;
    const isDayFirst = dayComesFirst(body, found.columns.indexOf("lastVisit"));
    const read = function (cells) { return personOf(cells, found.columns, isDayFirst); };
    run.isGoing = true;
    run.error = null;
    at.redraw();
    while (run.done < run.total) {
      const lot = body.slice(run.done, run.done + IMPORT_LOT);
      const got = await at.ask("clients.import", { rows: lot.map(read) });
      if (!got.ok) { run.error = got.error.message; break; }
      ["added", "updated", "unchanged"].forEach(function (key) { run[key] += got[key]; });
      got.skipped.forEach(function (one) {
        const at_ = run.done + one.row;
        run.skipped.push({ line: at_ + (found.isHead ? 1 : 0), why: one.why, name: read(body[at_ - 1]).name || read(body[at_ - 1]).email || null });
      });
      run.done += lot.length;
      at.redraw();
    }
    run.isGoing = false;
    run.isOver = run.done >= run.total;
    if (run.isOver) { keep.list = null; keep.typed = {}; }
    at.redraw();
    at.app.reload();
  }

  function drawRun(at, run) {
    const ui = at.ui;
    const keep = at.keep;
    if (!run.isOver) {
      return {
        title: "Bring in a client list",
        body: [
          ui.el("h1", { tabindex: "-1" }, run.error ? "It stopped part of the way" : "Bringing them in"),
          ui.el("p.k-due", { role: "status" }, run.done.toLocaleString("en-US") + " of " + run.total.toLocaleString("en-US")),
          run.error ? [ui.el("p.is-alert", run.error), ui.p("Going on adds nobody twice.")] : ui.p("Stay on this page until it is done.")
        ],
        slab: run.error ? { say: "Go on", open: function () { runList(at, keep.list); } } : null
      };
    }
    const here = run.updated + run.unchanged;
    const why = new Map();
    run.skipped.forEach(function (one) { why.set(one.why, (why.get(one.why) || []).concat([one])); });
    return {
      title: "Bring in a client list",
      body: [
        ui.el("h1", { tabindex: "-1" }, run.added + " added" + (here ? ", " + here + " already here" : "") + (run.skipped.length ? ", " + run.skipped.length + " skipped" : "") + "."),
        run.updated ? ui.p(at.plural(run.updated, "person", "people") + " who " + (run.updated === 1 ? "was" : "were") + " here already got something that was missing.") : null,
        why.size ? [ui.head("Skipped"), ui.rows(Array.from(why.keys()).map(function (words) {
          const some = why.get(words);
          return { key: words, name: words, note: some.slice(0, 8).map(function (one) { return "Line " + one.line + (one.name ? ": " + one.name : ""); }).concat(some.length > 8 ? ["and " + (some.length - 8) + " more"] : []) };
        }))] : null,
        ui.p("Nobody is signed up for reminders by this. They have to say yes themselves."),
        ui.buttons([{ key: "more-list", say: "Bring in another list", open: function () { keep.run = null; at.redraw(); } }])
      ],
      slab: { say: "See the clients", go: ["clients"] }
    };
  }

  // ---------------------------------------------------------------------
  // 9. The screens
  // ---------------------------------------------------------------------

  function clientOf(at) { return at.ask("client.get", { id: String(at.id || "").split(":")[0] }); }

  // The frame draws the free middle of a desktop again once the list has loaded, but only for a list that has beside.
  const nobody = function () { return null; };
  const gifts = { place: "list", beside: nobody, title: "Gift cards", getting: "the cards", load: loadGifts, draw: drawGifts };
  const members = { place: "main", under: "clients", title: "Members", getting: "the members", load: function (at) { return at.ask("plans", {}); }, draw: drawMembers };
  const bringIn = { place: "main", under: "clients", title: "Bring in a client list", who: "owner", draw: drawImport };

  Console.add({
    screens: {
      clients: { place: "list", beside: nobody, title: "Clients", getting: "the clients", load: loadClients, draw: drawClients },
      client: { place: "main", under: "clients", title: "Client", getting: "the client", load: loadClient, draw: drawClient },
      "new-client": { place: "main", under: "clients", title: "Add a client", draw: drawNewClient },
      photo: { place: "main", under: "any", title: "Add a photo", getting: "the photos", load: loadPhoto, draw: drawPhoto },
      "people-fix": { place: "main", under: "clients", title: "Fix their details", getting: "the client", load: clientOf, draw: drawFix },
      "people-car": { place: "main", under: "clients", title: "Vehicle", getting: "the vehicle", load: clientOf, draw: drawCar },
      "people-join": { place: "main", under: "clients", title: "Join two records", getting: "the records", who: "owner", load: loadJoin, draw: drawJoin },
      "people-sell": { place: "main", under: "clients", title: "Sell", getting: "the packs", load: loadSell, draw: drawSell },
      "people-gifts": gifts,
      "people-gift": { place: "main", under: "people-gifts", title: "Gift card", getting: "the card", load: function (at) { return at.ask("voucher.look", { voucherId: at.id }); }, draw: drawGift },
      "people-issue": { place: "main", under: "people-gifts", title: "Sell a gift card", who: "owner", draw: drawIssue },
      "people-members": members,
      "people-import": bringIn
    }
  });

  Console.people = Object.freeze({ photos: photoGrid, bodyMap: bodyMap, mapWords: mapWords, readTable: readTable, guessColumns: guessColumns, personOf: personOf, readDate: readDate });
})(typeof globalThis !== "undefined" ? globalThis : this);
