/* The owner console. One file for every shop: sign in, the lock, the frame, the slab, the slip, and the screens
   Today, Needs you, Visit, Checkout, Fix a detail and This phone. The other files in this folder add the rest.
   It needs ../engine.js and ../core.js, and the shop's own shop.js. It starts itself on <div id="console"></div>,
   links console.css, and takes the shop's name, mark and three colours from shop.console.

   Two rules for every screen. A stranger's words go into the page as text: build with at.ui, never with innerHTML.
   Money moves only from at.slip, and the amounts on it are the core's own answer.

   1. ADD A SCREEN  (in people.js, book.js, money.js, ...)

     CoreConsole.add({ screens: {
       client: {
         place: "main",                    // "list": the left column of a desktop, and a page of its own on a phone
                                           // "main": the middle column. "wide": all of the desktop, no list beside it
         under: "clients",                 // the list it belongs to. "any": it stays beside the list it was opened from
         title: "Client",                  // or "" and a title in the answer of draw. The tab says "Client, Shop name"
         getting: "their book",            // "Getting their book", until load answers
         load: (at) => at.ask("client.get", { id: at.id }),       // {ok:false} is drawn for you. Leave load out if there is nothing to ask
         draw: (at, data) => ({
           title: data.client.name,
           body: [at.ui.el("h1", data.client.name), ...],          // nodes, texts and lists of them. null is left out
           slab: { say: "Book Danny", go: ["book", null, { hand: { clientId: at.id } }] },   // null or nothing: no slab
           side: { title: "Danny’s book", body: [...] }            // the third column of a wide desktop. Optional
         })
       }
     } });

     More, all optional:  wide: "grid"           another screen takes its place from 1024 px up (calendar -> grid)
                          who: "owner"           staff get one sentence instead
                          word: "clients"        which of the five words is underlined, when `under` does not say it
                          clock: true            draw again every 15 seconds without asking (for "in 16 minutes")
                          every: 10000           live: ask again this often while it is on the screen. 30000 otherwise
                          beside(at, data)       a list: { name, id, hand } of what stands beside it when nothing is opened
                          news(at, old, data)    a list: something came in from elsewhere. Use at.said
     Names and files. clients, client, new-client, photo are looked for in people.js; book, move, change, repeat,
     waits, calendar, block, close-day in book.js; grid, roster in calendar.js; the rest of the names of FILE_OF below.
     Any other name belongs to the file named before its first dash: "money-day" is looked for in money.js.
     A file is loaded the first time one of its screens is opened. Its place in history, the Back button, the scroll
     position and "Back to ..." are done for you.

   2. `at`, WHAT A SCREEN GETS

     at.id, at.name, at.hand   from the address, and what at.go handed over. hand is lost by a reload
     at.keep                   an object that lives as long as the screen does in this tab. What is typed and unfolded is in it
     at.ask(op, args)          core.admin(op, args): at.ask("booking.get", { id }). Always through this: it knows about no connection
                               and an ended session. Answers {ok:true, ...} or {ok:false, error:{code, message, field}}
     at.go(name, id, { hand, replace })     opens a screen
     at.again(true)            asks and draws again, now. After at.ui buttons with `do` it happens by itself
     at.redraw()               draws again without asking (something in at.keep changed)
     at.core .shop .me .isOwner .plan .prefs     me = { staff, role: "owner" | "staff" | "station", can: { refund, waiveFee, ... } }
     at.wide .cols .size .isOffline .openId      openId: the visit or client that is open, for { chosen: at.openId === row.id }
     at.money(cents) "$45", at.exact(cents) "$45.00", at.label(ms, "time" | "day"), at.now(), at.today()
     at.first("Danny Orozco") "Danny", at.last(name), at.plural(2, "visit"), at.cents("13.50") 1350 or null
     at.said, at.slip, at.sheet, at.minutes, at.print: below

   3. DOING SOMETHING. The slab, a row, a button and a word all take the same action, with one of

     go: ["client", id]        opens a screen            open: () => {}    anything here on the page: unfold, a slip, a sheet
     href: "tel:+1..."         call, directions, a link  do: async () => at.ask(...)     changes the shop

     `do` must give back the core's answer, or null for "nothing was done". While it runs the words become `doing`; after
     eight seconds "Still trying"; a second tap is not taken; {ok:false} is said above the slab; then the screen asks
     again. Without a connection `do` can not be pressed. For money use open: () => at.slip(...), never `do`.

   4. at.ui, THE PARTS. All give back a node

     el("p.k-soft", { id, onclick }, "text", node, [more])      p("You owe $5")  a sentence, amounts in bold     soft("...")
     head("Notes", { word: { say: "Add", open } })              a section: 2 px rule and an h2
     rows([ { key, left: "2:30", name, note: "small" or [..], right: "$45", go / open / do / href, chosen, soft, alert, tall,
              word: { say: "Take off", do } } ])                `key` must be the row's own: scroll and focus are kept by it
     fold({ key, name, note, right, isOpen, body: () => nodes })    a row that opens in place. Goes into rows([...])
     buttons([ { say: "Call", href }, { say, open, main: true } ])  56 px, outlined. word({ say, open, on })  a word to tap
     bill([ ["Skin fade", 6500], ["Deposit", -3250, { note: "Dec 28", word }], ["Due", 3250] ])   cents. The last one is the total
     table({ caption, head: ["", "Taken", "Tips"], rows: [["Ana", 12000, 2000]], total: true })
     first(["Latex allergy"], "Read before you start")          bold on grey, before anything else
     search({ label: "Type a name, a phone number or a plate", on: (text) => {} })      on is called once the typing rests
     box({ name, label, type, value, help, need, choices, check, on, saved })           one question, see makeUi
       type: text long email tel number money date time code choice check.   box.read() -> the value (money in cents), or
       undefined after showing what is wrong.  box.fail("sentence").  saved: (value) => {} when the box is left changed
     form([boxes])   form.read() -> { name: value } or null.  form.fail(error) puts the core's sentence under its box
     slabSpot()      where the slab goes when the page is too narrow to pin it: put it right under the name

   5. THE SLAB    slab: { say: "Check in Danny", doing: "Checking in", do or go or open,
                          other: [rows] or () => rows (may be async),      the 72 px button beside it
                          also: [{ say: "Move", go }] on a desktop,  beside: { say: "Directions", href } on a phone }
     It rests for 700 ms after its words change. A dollar amount on it must open a slip or Checkout.

   6. UNDO        at.said("Danny is checked in.", { word: "Undo", do: () => at.ask("booking.status", { id, status: "confirmed" }) })
                  Six seconds above the slab. { alert: true } for something that went wrong. Never an undo for money.

   7. THE SLIP    const answer = await at.slip(async () => {
                    const bill = await at.ask("checkout.get", { bookingId });      // asked again after a conflict
                    if (!bill.ok) return bill;                                      // said in place, no slip
                    return {
                      head: "Charge Danny Orozco", cents: bill.dueCents,           // the amount in large. null: none
                      op: "checkout.pay", args: { bookingId, method: "saved_card", tipCents: 0 },
                      rows: [["Card", "Visa ending 4242"], "A sentence over the whole width"],
                      sum: [["The visit", 6500], ["Charge now", 3250]],
                      button: "Charge Visa 4242 $32.50", doing: "Charging", back: "Go back, charge nothing",
                      done: (answer) => answer.message                              // or { say, more, alert, lines, body }
                    };
                  });                                                               // the core's answer, or null: nothing was done
     The slip adds idem and expectCents itself, where the operation has them. expect: another number than cents.
     free: true for one that moves no money.  head, cents, button, rows, sum, args and expect may be functions of `state`;
     draw: (state, slip, ui) => nodes puts boxes into it, slip.redraw() draws it again, and slip.update() changes
     only the amount and the button, for a box somebody is typing in. args may answer null when a box is
     not filled in.  second: { say: "Mark it, charge nothing", slip: async () => ({...}) } is another slip in its place.
     look: async () => true or false, whether it happened, for an operation without idem when the connection is lost.

   8. THE REST    at.sheet({ head, say, rows, body, close: "Go back" }) -> { close() }     a list or a small form over the page
                  await at.minutes({ head: "How many minutes late?", minutes: [5, 10, 15] }) -> 10 or null
                  at.print(node)      prints only this, 72 mm wide

   WHAT THE OTHER FILES ARE HANDED. The screens here open yours with at.hand filled in; after a reload it is empty, so
   every screen must also work without it.
     book      { clientId, name, lines, resourceId, again: true }  the same again
               { date, start, resourceId, walkIn }                 an opening on the day. walkIn: it starts now
     photo     id is the booking. { bookingId, clientId }
     clients   { q }  what was typed in the search box of the header.   code  { code }  the same for a wash code
     move, change, repeat, fix, visit, checkout   id is the booking.    client  id is the client.   order  id is the order
     refund    id is the payment (py_...).    sold-out, waits, messages   no id
   This phone is a screen here: go: ["phone"]. at.prefs.bell is whether the shop wants a ring for new orders.

   Pure, and tested without a page: CoreConsole.plan, palette, top, step, openings, prep, firstName, lastName, centsOf. */

(function (root) {
  "use strict";

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;

  const SLAB_REST = 700;          // after its words change the slab takes no tap for this long
  const SLIP_REST = 600;          // the button that moves money takes no tap until it has been on screen this long
  const UNDO_TIME = 6 * SECOND;
  const SLOW = 8 * SECOND;
  const ASK_AGAIN = [2 * SECOND, 5 * SECOND, 10 * SECOND];   // after a lost connection. The last one repeats
  const LOCK_AFTER = 30 * MINUTE;
  const FOLD_AFTER = 2 * MINUTE;  // the client's book, on a counter screen
  const SOON = 10 * MINUTE;       // from here on the next person stands beside the one in the chair
  const LOCK_TRIES = 5;
  const LOCK_ROUNDS = 200000;

  // ---------------------------------------------------------------------
  // 1. Small things
  // ---------------------------------------------------------------------

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function list(value) {
    return Array.isArray(value) ? value : given(value) ? [value] : [];
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many || one + "s");
  }

  function wait(ms) {
    return new Promise(function (resolve) { root.setTimeout(resolve, ms); });
  }

  function lower(text) {
    return String(text || "").charAt(0).toLowerCase() + String(text || "").slice(1);
  }

  function upper(text) {
    return String(text || "").charAt(0).toUpperCase() + String(text || "").slice(1);
  }

  /* "Danny" for Danny Orozco. A preview calls people "Sample client 1": there the short name is the last two words. */
  function firstName(name) {
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length || /^walk-?in$/i.test(words.join(""))) return "the walk-in";
    if (/^sample$/i.test(words[0]) && words.length > 1) return words.slice(1).join(" ");
    return words[0];
  }

  /* "Rivera" for a party at a table. "Kofi Q." has no last name to call out, so it stays whole. */
  function lastName(name) {
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (words.length < 2 || /^(sample|walk)/i.test(words[0]) || /^.\.?$/.test(words[words.length - 1])) return words.length < 2 ? firstName(name) : /^sample$/i.test(words[0]) ? firstName(name) : words.join(" ");
    return words[words.length - 1];
  }

  /* "13", "13.5", "$1,300.00" to cents. Null when it is not an amount. */
  function centsOf(text) {
    const plain = String(text || "").replace(/[\s,$]/g, "");
    if (!/^-?\d{1,7}(\.\d{0,2})?$/.test(plain)) return null;
    const parts = plain.replace("-", "").split(".");
    const cents = Number(parts[0]) * 100 + Number(((parts[1] || "") + "00").slice(0, 2));
    return plain.startsWith("-") ? -cents : cents;
  }

  // ---------------------------------------------------------------------
  // 2. What the console is for this shop. Pure: no page, no storage, no clock
  // ---------------------------------------------------------------------

  const ALWAYS = [{ name: "clients", say: "Clients" }, { name: "money", say: "Money" }, { name: "shop", say: "Shop" }];

  /* Which file adds a screen. A name that is not here belongs to the file named before its first dash:
     "money-day" is looked for in money.js. */
  const FILE_OF = {
    line: "line", codes: "line", scan: "scan", code: "scan", "sold-out": "orders", orders: "orders", order: "orders", "take-order": "orders", kitchen: "orders",
    tables: "tables", room: "tables", stops: "stops", rain: "stops",
    calendar: "book", book: "book", move: "book", change: "book", repeat: "book", waits: "book", block: "book", "close-day": "book",
    grid: "calendar", roster: "calendar",
    clients: "people", client: "people", "new-client": "people", photo: "people",
    money: "money", payments: "money", payment: "money", refund: "money", prices: "money", gifts: "money", members: "money", export: "money",
    shop: "settings", hours: "settings", "days-off": "settings", staff: "settings", rules: "settings", discounts: "settings", photos: "settings", messages: "settings",
    connected: "settings", audit: "settings", "my-visits": "settings", "my-days-off": "settings", import: "settings", station: "settings"
  };

  /* The slab's words, by what a visit is. {who} is the name to call, {due} the core's own amount. */
  const STEPS = {
    visit: { arrive: "Check in {who}", pay: "Check out {who}, {due}", finish: "Finish {who}", again: "Book {who} again" },
    table: { arrive: "Seat {party}, {count}", pay: "Check out {party}, {due}", finish: "{table} is clear", again: "Book {party} again" },
    van: { way: "On my way to {who}", arrive: "I’m here", pay: "Check out {who}, {due}", finish: "Finish {who}", again: "Book {who} again" },
    session: { arrive: "Check in {who}, {places}", pay: "Check out {who}, {due}", finish: "Finish {who}", again: "Book {who} again" },
    days: { arrive: "Check in {car}", ready: "Tell {who} it’s ready", pay: "Check out {who}, {due}", finish: "Finish {who}", again: "Book {who} again" },
    day: { pay: "Check out {who}, {due}", finish: "Finish {who}", again: "Book {who} again" }
  };
  const BUSY = { arrive: "Checking in", way: "Telling them", ready: "Telling them", finish: "Finishing" };

  function servicesOf(config) {
    return list(config.services).filter(function (service) { return service && !service.hidden; });
  }

  /* The first words, the first screen, the files it needs and what the slab says, from shop.js. The rows are
     tried in order and the first that fits wins. */
  function plan(config) {
    const services = servicesOf(config);
    const kinds = new Set(list(config.resources).map(function (resource) { return resource.kind || "staff"; }));
    const has = function (mode) { return services.some(function (service) { return (service.mode || "appointment") === mode; }); };
    const sells = list(config.items).some(function (item) { return item && item.sell !== false; }) && config.order !== null && config.order !== undefined;
    // normalize fills in `order` for every shop that sells something. A barber with a jar of clay on the shelf
    // still has a day of people and not a queue of tickets.
    const chairs = services.some(function (service) { return (service.mode || "appointment") === "appointment" && !["van"].includes(service.resourceKind || "staff"); }) || has("session") || has("days");
    const calendar = { name: "calendar", say: "Calendar" };
    const orders = { name: "orders", say: "Orders" };
    let kind = "chairs";
    let words = [{ name: "today", say: "Today" }, calendar];
    let steps = STEPS.visit;
    if (config.queue && list(config.queue.lanes).length) {
      kind = "line";
      words = [{ name: "line", say: "Line" }, { name: "codes", say: "Codes" }];
      steps = { scan: "Scan a code" };
    } else if (sells && !has("table") && !chairs && !kinds.has("van")) {
      kind = "orders";
      words = [orders, { name: "sold-out", say: "Sold out" }];
      steps = { start: "Start {number}", ready: "{number} is ready", handed: "{number} picked up" };
    } else if (has("table")) {
      kind = "tables";
      words = [{ name: "tables", say: "Tables" }, sells ? orders : calendar];
      steps = STEPS.table;
    } else if (kinds.has("van")) {
      kind = "stops";
      words = [{ name: "stops", say: "Stops" }, calendar];
      steps = STEPS.van;
    } else if (has("session")) {
      kind = "sessions";
      steps = STEPS.session;
    } else if (has("days")) {
      kind = "days";
      steps = STEPS.days;
    }
    const names = words.map(function (word) { return word.name; });
    const also = [];
    // What this shop has and the bar has no room for: rows in Shop.
    if (!names.includes("today") && services.length && kind !== "tables" && kind !== "stops") also.push("today");
    if (!names.includes("calendar") && services.length) also.push("calendar");
    if (!names.includes("orders") && sells) also.push("orders");
    if (!names.includes("sold-out") && list(config.items).length) also.push("sold-out");
    if (kind === "line" && kinds.has("van")) also.push("stops");
    return {
      kind: kind, first: words[0].name, second: words[1].name, words: words.concat(ALWAYS), also: also,
      files: FILE_OF[words[0].name] ? [FILE_OF[words[0].name]] : [],
      slab: Object.keys(steps).filter(function (step) { return step !== "again"; }).map(function (step) { return steps[step]; }),
      labels: steps
    };
  }

  /* The words of a tablet that belongs to the counter or the kitchen and not to a person. */
  function stationWords(made) {
    const say = { line: "Line", codes: "Codes", orders: "Orders", "sold-out": "Sold out" };
    const has = made.words.map(function (word) { return word.name; }).concat(made.also);
    return Object.keys(say).filter(function (name) { return has.includes(name); }).slice(0, 2).map(function (name) { return { name: name, say: say[name] }; });
  }

  /* What a visit is, for its words. Looks at the visit and not at the shop: one shop can have a van and a bay. */
  function visitKind(config, row) {
    if (["table", "session", "days", "day"].includes(row.mode)) return row.mode;
    const resource = list(config.resources).find(function (one) { return one.id === row.resourceId; });
    return resource && resource.kind === "van" ? "van" : "visit";
  }

  function placesOf(row) {
    return list(row.lines).reduce(function (sum, line) { return sum + (line.qty || 1); }, 0) || 1;
  }

  /* The next step for one visit. `row` is a row of admin.today, or a booking of admin.booking.get with `dueCents`.
     more: { told: ["on_the_way", "ready"] what the customer has been told already, money: (cents) => text }
     -> { step, say, doing } or null when there is nothing left to do. */
  function step(config, row, more) {
    const words = STEPS[visitKind(config, row)];
    const told = (more && more.told) || [];
    const due = row.dueCents || 0;
    let name = null;
    if (row.status === "confirmed") name = words.way && !told.includes("on_the_way") ? "way" : words.arrive ? "arrive" : due > 0 ? "pay" : "finish";
    else if (row.status === "arrived") name = words.ready && !told.includes("ready") ? "ready" : due > 0 ? "pay" : "finish";
    else if (row.status === "done") name = due > 0 ? "pay" : "again";
    if (!name) return null;
    const party = lastName(row.name);
    const places = placesOf(row);
    const fill = {
      who: firstName(row.name), party: party, count: row.partySize || 1, table: row.resourceName || "The table",
      places: plural(places, "place"), car: row.vehicle && row.vehicle.model ? "the " + row.vehicle.model : firstName(row.name),
      due: more && more.money ? more.money(due) : "$" + (due / 100).toFixed(2)
    };
    const say = words[name].replace(/\{(\w+)\}/g, function (all, key) { return fill[key]; });
    return { step: name, say: upper(say), doing: name === "arrive" && words.arrive.startsWith("Seat") ? "Seating them" : BUSY[name] || null };
  }

  /* Who stands at the top of Today. In the chair first; from ten minutes before the next start, or once the next
     person is here, both, with the one in the chair chosen; with nobody in the chair, the next one.
     resourceId: whose day is shown, null for everyone. -> { ids: [..], chosen: id | null } */
  function top(today, resourceId, nowMs) {
    const rows = list(today && today.bookings).filter(function (row) { return !resourceId || row.resourceId === resourceId; });
    const byStart = function (a, b) { return a.start - b.start; };
    const here = rows.filter(function (row) { return row.status === "arrived"; }).sort(byStart);
    const next = rows.filter(function (row) { return row.status === "confirmed" && row.end > nowMs; }).sort(byStart)[0] || null;
    if (!here.length) return { ids: next ? [next.id] : [], chosen: next ? next.id : null };
    const beside = here[1] || (next && next.start - nowMs <= SOON ? next : null);
    return { ids: beside ? [here[0].id, beside.id] : [here[0].id], chosen: here[0].id };
  }

  /* The free stretches of a day, from admin.calendar: open hours less visits and time off.
     -> [{ resourceId, name, start, end, minutes }] by start. `least`: shorter ones are left out. */
  function openings(calendar, date, nowMs, least) {
    const out = [];
    list(calendar && calendar.resources).filter(function (resource) { return !["session", "day"].includes(resource.kind); }).forEach(function (resource) {
      const day = list(resource.days).find(function (one) { return one.date === date; });
      const taken = list(calendar.bookings).concat(list(calendar.blocks)).filter(function (row) { return row.resourceId === resource.id && row.status !== "no_show"; })
        .map(function (row) { return [row.start, row.end]; }).sort(function (a, b) { return a[0] - b[0]; });
      list(day && day.open).forEach(function (range) {
        // The next five minutes: "3:47 Open" is no time to tell anyone.
        let from = Math.max(range.start, Math.ceil(nowMs / (5 * MINUTE)) * 5 * MINUTE);
        const add = function (until) {
          const minutes = Math.floor((until - from) / MINUTE);
          if (minutes >= least) out.push({ resourceId: resource.id, name: resource.name, start: from, end: until, minutes: minutes });
        };
        taken.forEach(function (one) {
          if (one[1] <= from || one[0] >= range.end) return;
          add(one[0]);
          from = Math.max(from, one[1]);
        });
        add(range.end);
      });
    });
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  /* What to have ready for a day, from the shop's own `prep` numbers: quantity times each, added up by id and
     rounded up. -> [{ id, name, unit, amount }], empty when the shop has none. */
  function prep(config, bookings, orders) {
    const sums = new Map();
    const things = new Map();
    list(config.services).concat(list(config.items)).forEach(function (thing) { if (list(thing.prep).length) things.set(thing.id, thing.prep); });
    list(bookings).concat(list(orders)).forEach(function (row) {
      if (["cancelled", "no_show", "expired", "pending"].includes(row.status)) return;
      list(row.lines).forEach(function (line) {
        list(things.get(line.id)).forEach(function (part) {
          const known = sums.get(part.id) || { id: part.id, name: part.name, unit: part.unit || "", round: part.round || 1, amount: 0 };
          known.amount += (line.qty || 1) * part.each;
          sums.set(part.id, known);
        });
      });
    });
    return Array.from(sums.values()).map(function (one) {
      // 57 times 0.1 is 5.7 and a little more: without the small step back it would round up once too often.
      return { id: one.id, name: one.name, unit: one.unit, amount: Math.ceil(one.amount / one.round - 1e-9) * one.round };
    });
  }

  // ---------------------------------------------------------------------
  // 3. The shop's three colours, and the two that follow from them. Pure
  // ---------------------------------------------------------------------

  const PLAIN = { ground: "#FBFBF8", ink: "#1D1F1E", alert: "#9A1F12", dimAlert: "#FFB3A6" };

  function rgbOf(hex) {
    const found = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(typeof hex === "string" ? hex.trim() : "");
    if (!found) return null;
    const text = found[1].length === 3 ? found[1].replace(/./g, "$&$&") : found[1];
    return [0, 2, 4].map(function (at) { return parseInt(text.slice(at, at + 2), 16); });
  }

  function hexOf(rgb) {
    return "#" + rgb.map(function (part) { return Math.round(part).toString(16).padStart(2, "0"); }).join("");
  }

  /* So much of a, the rest b. The same sum as color-mix(in srgb, ...). */
  function mix(a, b, share) {
    const x = rgbOf(a);
    const y = rgbOf(b);
    return hexOf(x.map(function (part, at) { return part * share + y[at] * (1 - share); }));
  }

  function luminance(hex) {
    const parts = rgbOf(hex).map(function (part) {
      const value = part / 255;
      return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
  }

  function contrast(a, b) {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  /* shop.console -> every colour the console uses, the contrasts, and what was wrong with what the shop gave. */
  function palette(wanted) {
    const from = isObject(wanted) ? wanted : {};
    const warnings = [];
    const pick = function (name, plain) {
      if (!given(from[name])) return plain;
      if (rgbOf(from[name])) return hexOf(rgbOf(from[name]));
      warnings.push(name + " is not a colour: " + String(from[name]).slice(0, 30));
      return plain;
    };
    let ground = pick("ground", PLAIN.ground);
    let ink = pick("ink", PLAIN.ink);
    if (luminance(ground) < 0.6) {
      warnings.push("ground " + ground + " is too dark for a working screen. The default is used");
      ground = PLAIN.ground;
    }
    if (contrast(ink, ground) < 7) {
      warnings.push("ink " + ink + " is hard to read on the ground. The default is used");
      ink = PLAIN.ink;
    }
    let accent = pick("accent", ink);
    let onAccent = contrast(ground, accent) >= 4.5 ? ground : contrast(ink, accent) >= 4.5 ? ink : null;
    if (!onAccent) {
      warnings.push("neither ground nor ink can be read on the accent " + accent + ". The button is ink");
      accent = ink;
      onAccent = ground;
    }
    const dimGround = mix(ink, "#000000", 0.6);
    const light = {
      ground: ground, ink: ink, accent: accent, onAccent: onAccent, edge: contrast(accent, ground) < 3,
      soft: mix(ink, ground, 0.72), hair: mix(ink, ground, 0.2), press: mix(ink, ground, 0.08), alert: PLAIN.alert, down: mix(accent, "#000000", 0.88)
    };
    const dim = {
      ground: dimGround, ink: ground, accent: accent, onAccent: onAccent, edge: contrast(accent, dimGround) < 3,
      soft: mix(ground, dimGround, 0.72), hair: mix(ground, dimGround, 0.2), press: mix(ground, dimGround, 0.12), alert: PLAIN.dimAlert, down: mix(accent, "#000000", 0.88)
    };
    const ratios = function (set) {
      return {
        ink: contrast(set.ink, set.ground), soft: contrast(set.soft, set.ground), alert: contrast(set.alert, set.ground),
        button: contrast(set.onAccent, set.accent), edge: contrast(set.accent, set.ground)
      };
    };
    return Object.assign({}, light, { contrast: ratios(light), dim: Object.assign({}, dim, { contrast: ratios(dim) }), warnings: warnings });
  }

  // ---------------------------------------------------------------------
  // 4. Building the page. Text goes in as text, always: a client's name is a stranger's words
  // ---------------------------------------------------------------------

  const SAFE_LINK = /^(https:|tel:|mailto:|sms:|#|\.{0,2}\/|[a-z0-9_-]+(\.html|\/))/i;
  let loose = 0;
  let idScope = { prefix: "x", n: 0 };   // ids are the same on every drawing of a screen, so that two drawings can be compared

  function newId(word) {
    idScope.n += 1;
    if (idScope.prefix === "x") loose = idScope.n;
    return "k-" + word + "-" + idScope.prefix + idScope.n;
  }

  function put(node, kids) {
    list(kids).forEach(function (kid) {
      if (Array.isArray(kid)) put(node, kid);
      else if (kid === false || !given(kid) || kid === "") return;
      else node.appendChild(typeof kid === "object" ? kid : root.document.createTextNode(String(kid)));
    });
    return node;
  }

  /* el("p.k-soft", { id: "x", onclick: fn, hidden: true }, "text", node, [more]) */
  function el(tag, props) {
    const parts = tag.split(".");
    const node = root.document.createElement(parts[0]);
    let kids = Array.prototype.slice.call(arguments, 2);
    let attributes = props;
    if (!isObject(props) || typeof props.nodeType === "number") {
      if (arguments.length > 1) kids = [props].concat(kids);
      attributes = {};
    }
    if (parts.length > 1) node.className = parts.slice(1).join(" ");
    Object.keys(attributes).forEach(function (name) {
      const value = attributes[name];
      if (value === null || value === undefined || value === false) return;
      if (name.startsWith("on")) { node.addEventListener(name.slice(2), value); return; }
      if (name === "href" && !SAFE_LINK.test(String(value))) return;
      if (name === "value" || name === "checked") { node[name] = value; return; }
      if (name === "class") { node.className = (node.className + " " + value).trim(); return; }
      node.setAttribute(name, value === true ? "" : String(value));
    });
    return put(node, kids);
  }

  function svg(tag, props) {
    const node = root.document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(props || {}).forEach(function (name) { if (given(props[name])) node.setAttribute(name, String(props[name])); });
    Array.prototype.slice.call(arguments, 2).forEach(function (kid) { put(node, kid); });
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  const AMOUNT = /(-?[$\u20ac\u00a3]\s?\d[\d,]*(?:\.\d+)?)/;

  /* A sentence with money in it: the amounts are set in bold. */
  function sentence(text) {
    return String(text).split(AMOUNT).map(function (piece, at) { return at % 2 ? el("b", piece) : piece; });
  }

  /* The builder a screen gets as at.ui. What was typed or unfolded is kept in at.keep, so a screen can be drawn again
     while somebody is in the middle of it. */
  function makeUi(at) {
    const app = at.app;
    const keep = at.keep;

    /* Makes a button or a link do something: { say, go, open, do, doing, href }. See the top of this file. */
    function act(node, action) {
      if (action.href) return node;
      if (action.do) node.setAttribute("data-does", "");
      node.addEventListener("click", function (event) {
        event.preventDefault();
        if (node.getAttribute("aria-disabled") === "true" || node.getAttribute("aria-busy") === "true") return;
        app.act(at, action, node);
      });
      return node;
    }

    function control(tag, action, props, kids) {
      const more = Object.assign({}, props);
      if (action.href) {
        Object.assign(more, { href: action.href });
        if (/^https:/i.test(action.href)) Object.assign(more, { target: "_blank", rel: "noopener noreferrer" });
      } else {
        more.type = "button";
      }
      if (action.key) more["data-key"] = action.key;
      if (action.label) more["aria-label"] = action.label;
      return act(el.apply(null, [(action.href ? "a." : "button.") + tag, more].concat(kids)), action);
    }

    /* The outlined button: 56 px tall. main: the one solid button of a ticket. */
    function button(action) {
      return control("k-btn" + (action.main ? ".k-btn--main" : ""), action, { class: action.class, "aria-pressed": given(action.on) ? String(!!action.on) : null }, [el("span", action.say)]);
    }

    function buttons(actions, className) {
      return el("div.k-btns", { class: className }, list(actions).filter(Boolean).map(button));
    }

    /* A word to tap inside a line: "Show", "Change". */
    function word(action) {
      return control("k-word", action, { class: action.class, "aria-expanded": given(action.expanded) ? String(action.expanded) : null, "aria-pressed": given(action.on) ? String(!!action.on) : null }, [action.say]);
    }

    /* One ruled row. { key, left, name, note, right, under, chosen, soft, alert, word } and one of go, open, do, href.
       note: text, or a list of texts, one line each. word: a button of its own at the end, in place of the whole row. */
    function row(spec) {
      const kids = [
        given(spec.left) ? el("span.k-row__left", spec.left) : null,
        el("span.k-row__mid", el("span.k-row__name", spec.name), list(spec.note).filter(Boolean).map(function (text) { return el("span.k-row__note", text); })),
        given(spec.right) && spec.right !== "" ? el("span.k-row__right", spec.right) : null
      ];
      const does = spec.go || spec.open || spec.do || spec.href;
      const box = el("li.k-row", { "data-row": spec.key, class: [spec.soft && "is-soft", spec.alert && "is-alert", spec.chosen && "is-chosen", spec.tall && "is-tall", spec.class].filter(Boolean).join(" ") });
      const label = spec.label || null;
      if (does) box.appendChild(control("k-row__hit", spec, { "aria-label": label, "aria-current": spec.chosen ? "true" : null, "aria-expanded": given(spec.expanded) ? String(spec.expanded) : null }, kids));
      else box.appendChild(el("div.k-row__hit", kids));
      if (spec.word) box.appendChild(word(spec.word));
      put(box, spec.under);
      return box;
    }

    function rows(specs, props) {
      return el("ul.k-rows", props || {}, list(specs).filter(Boolean).map(function (spec) { return typeof spec.nodeType === "number" ? spec : row(spec); }));
    }

    /* A heading over a section, with a 2 px rule above it. more: { level: 2, word: action, plain: true (no rule) } */
    function head(text, more) {
      const spec = more || {};
      return el("div.k-head2", { class: spec.plain ? "is-plain" : null }, el("h" + (spec.level || 2), text), spec.word ? word(spec.word) : null);
    }

    function p(text, className) {
      return el("p", { class: className || null }, sentence(text));
    }

    /* A row that opens in place. { key, name, note, right, body: () => nodes, isOpen } */
    function fold(spec) {
      const state = keep.folds = keep.folds || {};
      const open = given(state[spec.key]) ? state[spec.key] : !!spec.isOpen;
      return row(Object.assign({}, spec, {
        expanded: open, right: given(spec.right) ? spec.right : open ? "Hide" : "Show",
        open: function () { state[spec.key] = !open; at.redraw(); },
        under: open ? el("div.k-fold", spec.body()) : null
      }));
    }

    /* The bill: [["Skin fade", 6500], ["Deposit", -3250, { note: "Dec 28" }], ["Due", 3250]]. Cents or text. The last one is the total. */
    function bill(lines, more) {
      const spec = more || {};
      const shown = list(lines).filter(Boolean);
      return el("dl.k-bill", { class: spec.class || null }, shown.map(function (line, i) {
        const extra = line[2] || {};
        return el("div.k-bill__row", { class: i === shown.length - 1 && spec.total !== false ? "is-total" : null },
          el("dt", line[0], extra.note ? el("span.k-row__note", extra.note) : null, extra.word ? word(extra.word) : null),
          el("dd", typeof line[1] === "number" ? app.exact(line[1]) : line[1]));
      }));
    }

    /* A table for figures. { caption, head: ["", "Taken", "Tips"], rows: [["Ana", "$120.00", "$20.00"]], total: true }.
       The first column is text and the rest line up at the right. A number is taken as cents. */
    function table(spec) {
      const cell = function (tag, value, at_) {
        const words = typeof value === "number" ? app.exact(value) : value;
        return el(at_ === 0 ? "th" : tag, { scope: at_ === 0 ? "row" : null, class: at_ ? "k-num" : null }, words);
      };
      return el("div.k-tablebox", el("table.k-table",
        spec.caption ? el("caption", spec.caption) : null,
        spec.head ? el("thead", el("tr", spec.head.map(function (text, i) { return el("th", { scope: "col", class: i ? "k-num" : null }, text); }))) : null,
        el("tbody", list(spec.rows).map(function (line, i) {
          return el("tr", { class: spec.total && i === spec.rows.length - 1 ? "is-total" : null }, line.map(function (value, j) { return cell("td", value, j); }));
        }))));
    }

    /* ---------- boxes ---------- */

    const INPUTS = {
      text: {}, long: {}, email: { type: "email", inputmode: "email", autocomplete: "off", autocapitalize: "none", spellcheck: "false" },
      tel: { type: "tel", inputmode: "tel", autocomplete: "off" }, number: { inputmode: "numeric", autocomplete: "off" }, money: { inputmode: "decimal", autocomplete: "off" },
      date: { type: "date" }, time: { type: "time" }, code: { autocomplete: "off", autocapitalize: "characters", spellcheck: "false" }
    };

    /* One question with its label above, its help and its error under it. The node has
         read()        the value, or undefined after showing what is wrong. money: cents. number: a number. check: true or false
         fail(text)    shows a sentence under the box. fail(null) takes it away
         control       the input itself
       spec: { name, label, type, value, help, need, choices: [{ id, name }] or ["Short"], check: (value) => sentence or null, on: (value) => {},
               saved: (value) => {} on leaving the box when it changed, max, rows, big, attrs }
       type: text | long | email | tel | number | money | date | time | code | choice | check */
    function box(spec) {
      const type = spec.type || "text";
      const id = newId("box");
      const typed = keep.typed = keep.typed || {};
      const has = Object.prototype.hasOwnProperty.call(typed, spec.name);
      const first = has ? typed[spec.name] : given(spec.value) ? spec.value : type === "check" ? false : "";
      const shown = type === "money" && typeof first === "number" ? app.exact(first).replace(/[^\d.,-]/g, "") : first;
      const problem = el("p.k-box__error", { id: id + "-error", role: "alert", hidden: true });
      const help = spec.help ? el("p.k-box__help", { id: id + "-help" }, spec.help) : null;
      const says = [spec.help ? id + "-help" : null, id + "-error"].filter(Boolean).join(" ");
      let input;
      let node;
      let before = shown;

      const keepIt = function (value) {
        typed[spec.name] = value;
        if (!problem.hidden) fail(null);
        if (spec.on) spec.on(value);
      };
      const leave = function (value) {
        if (!spec.saved || value === before) return;
        before = value;
        spec.saved(value);
      };

      if (type === "check") {
        input = el("input", { type: "checkbox", id: id, "data-name": spec.name, "aria-describedby": says, checked: shown === true, onchange: function () { keepIt(input.checked); leave(input.checked); } });
        node = el("div.k-box.k-box--check", el("label", { for: id }, input, el("span", spec.label)), help, problem);
      } else if (type === "choice") {
        const choices = list(spec.choices).map(function (one) { return isObject(one) ? one : { id: one, name: one }; });
        input = el("div.k-picks", choices.map(function (one) {
          const pick = el("input", { type: "radio", name: id, value: one.id, "data-name": spec.name + ":" + one.id, checked: String(shown) === String(one.id), onchange: function () { keepIt(one.id); leave(one.id); } });
          return el("label.k-pick", pick, el("span", one.name, one.note ? el("span.k-row__note", one.note) : null));
        }));
        node = el("fieldset.k-box", { "aria-describedby": says }, el("legend", { class: spec.quiet ? "k-hide" : null }, spec.label), help, input, problem);
      } else {
        const props = Object.assign({ id: id, "data-name": spec.name, "aria-describedby": says, maxlength: spec.max || null, value: String(shown) }, INPUTS[type], spec.attrs);
        props.oninput = function () { keepIt(input.value); };
        props.onblur = function () { leave(input.value); };
        if (type === "long") props.rows = spec.rows || 3;
        input = el(type === "long" ? "textarea" : "input", type === "long" ? props : Object.assign({ type: "text" }, props));
        node = el("div.k-box", { class: spec.big ? "k-box--big" : null }, el("label", { for: id, class: spec.quiet ? "k-hide" : null }, spec.label), help, input, problem);
      }

      function fail(text) {
        problem.textContent = text || "";
        problem.hidden = !text;
        node.classList.toggle("is-wrong", !!text);
        const target = type === "choice" ? node : input;
        if (text) target.setAttribute("aria-invalid", "true"); else target.removeAttribute("aria-invalid");
      }

      function valueNow() {
        if (type === "check") return input.checked;
        if (type === "choice") { const on = input.querySelector("input:checked"); return on ? on.value : ""; }
        return input.value.trim();
      }

      node.fail = function (text) { fail(text); if (text) focusOn(type === "choice" ? input.querySelector("input") : input); };
      node.control = input;
      node.boxName = spec.name;
      node.read = function () {
        let value = valueNow();
        let wrong = null;
        if (value === "" && spec.need) wrong = typeof spec.need === "string" ? spec.need : "This one is needed.";
        else if (type === "money" && value !== "") { value = centsOf(value); if (value === null) wrong = "Type an amount, like 13.50."; }
        else if (type === "number" && value !== "") { value = Number(value); if (!Number.isFinite(value)) wrong = "Type a number."; }
        if (!wrong && spec.check) wrong = spec.check(value);
        if (wrong) { node.fail(wrong); return undefined; }
        fail(null);
        return value;
      };
      return node;
    }

    /* Several boxes read together. -> node with read() -> { name: value } or null, and fail(error) that puts the core's
       sentence under the box it is about (names: { "client.email": "email" } when they are called something else). */
    function form(boxes, names) {
      const node = el("div.k-form", boxes);
      const own = list(boxes).filter(function (one) { return one && typeof one.read === "function"; });
      node.read = function () {
        const out = {};
        let ok = true;
        own.forEach(function (one) {
          if (!ok) return;
          const value = one.read();
          if (value === undefined) ok = false;
          else out[one.boxName] = value;
        });
        return ok ? out : null;
      };
      node.fail = function (error) {
        const field = String((error && error.field) || "");
        const name = (names && names[field]) || field;
        const found = own.find(function (one) { return one.boxName === name || one.boxName === name.split(".").pop(); });
        if (found) found.fail(error.message);
        else app.said(error ? error.message : "", { alert: true });
      };
      return node;
    }

    /* A search box that calls on(text) once the typing rests. */
    function search(spec) {
      let timer = null;
      const id = newId("search");
      const typed = keep.typed = keep.typed || {};
      const input = el("input", {
        id: id, type: "search", "data-name": spec.name || "q", placeholder: spec.label, autocomplete: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "search",
        value: typed[spec.name || "q"] || spec.value || "",
        oninput: function () {
          typed[spec.name || "q"] = input.value;
          root.clearTimeout(timer);
          timer = root.setTimeout(function () { spec.on(input.value.trim()); }, 180);
        }
      });
      const node = el("div.k-search", el("label.k-hide", { for: id }, spec.label), input);
      node.control = input;
      return node;
    }

    return {
      el: el, svg: svg, put: put, clear: clear, sentence: sentence, act: act, p: p, head: head, row: row, rows: rows, fold: fold, bill: bill, table: table,
      button: button, buttons: buttons, word: word, box: box, form: form, search: search,
      /* Where the slab goes when the page is too narrow to pin it. Put it right under the person. */
      slabSpot: function () { return el("div", { "data-slab-spot": true }); },
      /* A line for reading only, in soft ink. */
      soft: function (text) { return p(text, "k-soft"); },
      /* A thing to read before anything else: bold, on grey, full width. */
      first: function (lines, title) { return el("div.k-first", title ? el("h2", title) : null, list(lines).map(function (text) { return el("p", text); })); }
    };
  }

  function focusOn(node) {
    if (!node) return;
    try { node.focus({ preventScroll: false }); } catch (err) { node.focus(); }
  }

  // ---------------------------------------------------------------------
  // 5. Files and screens
  // ---------------------------------------------------------------------

  const screens = new Map();
  const files = new Map();      // name -> promise of true or false
  const cameFrom = root.document && root.document.currentScript ? root.document.currentScript.src : "";

  function folder() {
    return new URL(".", cameFrom || new URL("../core/console/console.js", root.document.baseURI)).href;
  }

  /* Another file adds its screens: CoreConsole.add({ screens: { client: { ... } } }). */
  function add(pack) {
    Object.keys((pack && pack.screens) || {}).forEach(function (name) { screens.set(name, pack.screens[name]); });
  }

  function loadFile(name) {
    if (files.has(name)) return files.get(name);
    const promise = new Promise(function (resolve) {
      const tag = root.document.createElement("script");
      tag.src = folder() + name + ".js";
      tag.onload = function () { resolve(true); };
      // Tried again the next time somebody asks: the connection may only have dropped.
      tag.onerror = function () { files.delete(name); tag.remove(); resolve(false); };
      root.document.head.appendChild(tag);
    });
    files.set(name, promise);
    return promise;
  }

  async function screenOf(name) {
    if (screens.has(name)) return screens.get(name);
    const file = Object.prototype.hasOwnProperty.call(FILE_OF, name) ? FILE_OF[name] : name.split("-")[0];
    if (/^[a-z]+$/.test(file) && file !== "console") await loadFile(file);
    return screens.get(name) || null;
  }

  // ---------------------------------------------------------------------
  // 6. The app: one per page
  // ---------------------------------------------------------------------

  const IDEM = ["booking.new", "order.new", "checkout.pay", "checkout.extra", "refund", "purchase.new", "credit.adjust", "voucher.issue", "voucher.redeem", "voucher.adjust",
    "day.close", "queue.add", "client.save", "client.note.add", "client.photo.add"];
  const EXPECT = ["checkout.pay", "booking.cancel", "booking.noShow", "refund", "order.cancel", "order.status", "day.close"];

  function storage(kind) {
    const held = new Map();   // for a private window, where nothing may be stored
    return {
      get: function (key) {
        try { const text = root[kind].getItem(key); return JSON.parse(text !== null ? text : held.get(key) || "null"); } catch (err) { return null; }
      },
      set: function (key, value) {
        const text = JSON.stringify(value);
        try { if (value === null) root[kind].removeItem(key); else root[kind].setItem(key, text); held.delete(key); } catch (err) { held.set(key, text); }
        if (value === null) held.delete(key);
      }
    };
  }

  function parseRoute(hash) {
    const found = /^#\/([a-z][a-z-]{0,39})(?:\/([^/]{1,120}))?$/.exec(hash || "");
    if (!found) return null;
    let id = null;
    try { id = found[2] ? decodeURIComponent(found[2]) : null; } catch (err) { return null; }
    return id !== null && !/^[\w:.-]{1,80}$/.test(id) ? null : { name: found[1], id: id };
  }

  function hashOf(route) {
    return "#/" + route.name + (given(route.id) ? "/" + encodeURIComponent(route.id) : "");
  }

  function makeApp(core, place) {
    const doc = root.document;
    const local = storage("localStorage");
    const session = storage("sessionStorage");
    const prefix = "core:" + core.shop.id + ":";
    const still = function () { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); };

    const app = {};
    let stage = "opening";      // opening | signin | digits | hand | lock | open
    let me = null;              // { staff, role, can }
    let current = null;         // { name, id, k, under, hand }
    let size = {};
    let offlineSince = null;
    let lastTouch = Date.now();
    let pressed = false;
    let away = false;           // the session ended by itself
    let thePlan = plan(core.shop);
    const prefs = Object.assign({ dim: false, bell: false, awake: false, keys: true, person: null }, local.get(prefix + "console"));
    const layers = [];
    const keeps = new Map();
    const answers = new Map();  // route -> the last answer of its load, for coming back at once
    let nextKey = Date.now() % 1e9;

    // ----------------------------------------------------------- the shell

    const frame = {
      strip: el("div.k-strip", { role: "note", hidden: true }),
      offline: el("div.k-strip.k-strip--offline", { role: "alert", hidden: true }),
      header: el("header.k-top"),
      menu: el("a.k-menu", { href: "#k-words" }, "Menu"),
      cols: el("div.k-cols"),
      left: el("section.k-col.k-col--list", { "aria-label": "The list" }),
      main: el("main.k-col.k-col--main"),
      side: el("aside.k-col.k-col--side", { "aria-label": "More about them" }),
      foot: el("div.k-foot"),
      said: el("div.k-said", { hidden: true }),
      slab: el("div.k-slab", { hidden: true }),
      words: el("nav.k-words", { id: "k-words", "aria-label": "Console" }),
      live: el("p.k-hide", { "aria-live": "polite" }),
      print: el("div.k-print")
    };
    const probe = el("i.k-probe", { "aria-hidden": "true" });

    function buildShell() {
      clear(place);
      place.classList.add("k");
      put(frame.foot, [frame.said, frame.slab]);
      put(place, [frame.strip, frame.offline, frame.header, frame.menu, frame.cols, frame.words, frame.live, frame.print, probe]);
      put(frame.cols, [frame.left, frame.main, frame.side]);
      frame.menu.addEventListener("click", function (event) { event.preventDefault(); frame.words.scrollIntoView(); focusOn(frame.words.querySelector("a")); });
      frame.header.addEventListener("click", function (event) {
        if (!event.target.closest(".k-top__me")) return;
        if (stage === "open") go("phone");
      });
    }

    /* The widths are counted in root sizes and not in pixels, so a phone with doubled text gets the narrow page and a
       desktop with doubled text gets the page of a tablet. */
    function measure() {
      const rem = probe.getBoundingClientRect().width || 16;
      const width = place.clientWidth / rem * 16;
      const height = root.innerHeight / rem * 16;
      const now = {
        cols: width >= 1280 ? 3 : width >= 1024 ? 2 : 1,
        name: width < 320 ? "narrow" : width < 600 ? "phone" : width < 1024 ? "tablet" : width < 1280 ? "two" : "three",
        short: height < 480
      };
      if (now.name === size.name && now.short === size.short) return false;
      size = now;
      place.setAttribute("data-size", now.name);
      place.toggleAttribute("data-short", now.short && now.cols === 1);
      return true;
    }

    function isPinned() {
      return size.name !== "narrow" && !(size.short && size.cols === 1);
    }

    function paint() {
      const colours = palette(core.shop.console);
      if (colours.warnings.length && !paint.told) {
        paint.told = true;
        colours.warnings.forEach(function (text) { root.console.warn("shop.console: " + text); });
      }
      const set = prefs.dim ? colours.dim : colours;
      ["ground", "ink", "soft", "hair", "press", "alert", "accent", "onAccent", "down"].forEach(function (name) { place.style.setProperty("--" + name.toLowerCase(), set[name]); });
      place.style.setProperty("--edge", set.edge ? set.ink : set.accent);
      place.style.setProperty("color-scheme", prefs.dim ? "dark" : "light");
      doc.documentElement.style.backgroundColor = set.ground;
      const theme = doc.querySelector("meta[name=theme-color]");
      if (theme) theme.setAttribute("content", set.ground);
    }

    /* What the strip says. In a demo or a preview it is on every screen. */
    async function drawStrip() {
      const shop = core.shop;
      let text = "";
      if (shop.preview) text = "Preview: sample clients and sample money. None of this is real.";
      else if (core.mode === "demo") text = "Demo: sample " + (thePlan.kind === "line" ? "line" : thePlan.kind === "orders" ? "orders" : "clients") + ". Nothing here was charged.";
      else {
        const catalog = await core.catalog();
        if (catalog.ok && catalog.pay && catalog.pay.livemode === false) text = "Test mode. Cards are not really charged.";
      }
      frame.strip.textContent = text;
      frame.strip.hidden = !text;
    }

    function markOf() {
      const path = core.shop.console && core.shop.console.mark;
      if (typeof path !== "string" || !path || /^[a-z]+:|^\/\/|[\\<>"]/i.test(path)) return null;
      const image = el("img.k-mark", { src: path, alt: "" });
      image.addEventListener("error", function () { image.remove(); });
      return image;
    }

    function drawHeader() {
      const open = stage === "open";
      const name = el("p.k-top__shop", markOf(), el("span", core.shop.name));
      const today = core.time.label(core.time.now(), "day").replace(",", "");
      let who = null;
      if (open && me) {
        const until = me.role === "station" ? sessionEnds() : null;
        const words = me.role === "station" ? me.staff.name + (until ? ", until " + core.time.label(until, "time") : "") : firstName(me.staff.name) + (size.cols === 2 ? "" : ", " + today);
        who = me.role === "station" ? el("p.k-top__me", words) : el("button.k-top__me", { type: "button", "aria-label": words + ". This phone" }, words);
      }
      const key = JSON.stringify([open, size.cols, who && who.textContent, core.shop.name, current && wordOf(), thePlan.first, me && me.role]);
      if (drawHeader.key === key) return;
      drawHeader.key = key;
      clear(frame.header);
      frame.header.hidden = !open;
      put(frame.header, [name, open && size.cols > 1 ? wordList() : null, open && size.cols > 1 && me.role !== "station" ? searchBox() : null, who]);
      clear(frame.words);
      frame.words.hidden = !open || size.cols > 1;
      frame.menu.hidden = !open || size.name !== "narrow";
      if (open && size.cols === 1) put(frame.words, wordList());
    }

    function myWords() {
      if (!me) return [];
      // The core keeps the day and the clients for people. A station takes orders and scans codes.
      if (me.role === "station") return stationWords(thePlan);
      return thePlan.words.filter(function (word) { return word.name !== "money" || me.role === "owner"; });
    }

    function firstWord() {
      const words = myWords();
      return words.length ? words[0].name : thePlan.first;
    }

    function wordList() {
      const now = wordOf();
      return el("ul", myWords().map(function (word) {
        const link = el("a", { href: "#/" + word.name, "aria-current": word.name === now ? "page" : null }, word.say);
        link.addEventListener("click", function (event) { event.preventDefault(); go(word.name); });
        return el("li", link);
      }));
    }

    /* Which of the five words is underlined. */
    function wordOf() {
      if (!current) return null;
      const def = screens.get(current.name);
      const names = myWords().map(function (word) { return word.name; });
      if (names.includes(current.name)) return current.name;
      const said = def && def.word;
      if (said && names.includes(said)) return said;
      const under = def && def.under && def.under !== "any" ? def.under : current.under;
      return under && names.includes(under) ? under : said === null ? null : def && def.under === "any" ? firstWord() : "shop";
    }

    // ----------------------------------------------------------- asking the core

    function heard(answer) {
      if (answer && answer.ok) { online(); return answer; }
      const error = (answer && answer.error) || {};
      if (error.noAnswer) lost();
      if (error.code === "sign_in" && me) { away = true; signedOut(); }
      return answer;
    }

    /* Every question and every change goes through here: ask("booking.get", { id }) is core.admin.booking.get({ id }). */
    async function ask(op, args) {
      return heard(await core.admin(op, args || {}));
    }

    async function askStaff(op, args) {
      return heard(await core.staff(op, args || {}));
    }

    function isOffline() {
      return offlineSince !== null;
    }

    function lost() {
      if (offlineSince !== null) return;
      offlineSince = core.time.now();
      drawOffline();
      tryAgain();
    }

    function online() {
      if (offlineSince === null || root.navigator.onLine === false) return;
      offlineSince = null;
      drawOffline();
      reload();
    }

    async function tryAgain() {
      while (offlineSince !== null) {
        await wait(10 * SECOND);
        if (offlineSince !== null && root.navigator.onLine !== false && doc.visibilityState !== "hidden") {
          const answer = await core.staff("me", {});
          if (answer.ok || !answer.error.noAnswer) online();
        }
      }
    }

    function drawOffline() {
      const off = isOffline();
      frame.offline.hidden = !off || stage !== "open";
      frame.offline.textContent = off ? "No connection since " + core.time.label(offlineSince, "time") + ". You can read what’s here. Nothing can be changed or charged." : "";
      place.toggleAttribute("data-offline", off);
      place.querySelectorAll("[data-does]").forEach(function (node) {
        if (off) node.setAttribute("aria-disabled", "true"); else node.removeAttribute("aria-disabled");
      });
    }

    // ----------------------------------------------------------- one line above the slab

    let saidTimer = null;

    /* "Danny is checked in. Undo". more: { word, do or open or go, alert, ms, at } */
    function said(text, more) {
      const spec = more || {};
      root.clearTimeout(saidTimer);
      clear(frame.said);
      frame.said.hidden = !text;
      if (!text) return;
      frame.said.className = "k-said" + (spec.alert ? " is-alert" : "");
      const button = spec.word ? el("button.k-said__do", { type: "button", "data-does": spec.do ? true : null }, spec.word) : null;
      put(frame.said, [el("p", { role: spec.alert ? "alert" : "status" }, sentence(text)), button]);
      if (button) {
        button.addEventListener("click", async function () {
          if (button.getAttribute("aria-busy") === "true") return;
          if (spec.do) {
            if (isOffline()) return;
            root.clearTimeout(saidTimer);
            button.setAttribute("aria-busy", "true");
            const answer = await spec.do();
            if (answer && answer.ok === false) { said(answer.error.message, { alert: true }); return; }
            said("");
            await reload(true);
          } else {
            said("");
            if (spec.open) spec.open(); else if (spec.go) go.apply(null, list(spec.go));
          }
        });
      }
      const end = function () {
        // Not under a finger or a screen reader that is on its way to it.
        if (button && button === doc.activeElement) { saidTimer = root.setTimeout(end, UNDO_TIME); return; }
        said("");
      };
      saidTimer = root.setTimeout(end, spec.ms || (spec.alert ? 12 * SECOND : UNDO_TIME));
    }

    // ----------------------------------------------------------- doing something

    async function act(at, action, node) {
      if (action.do) return run(at, action, node);
      if (action.open) return action.open(node);
      if (action.go) go.apply(null, list(action.go));
      return null;
    }

    /* Runs something that changes the shop: one at a time for each button, with its words changed while it waits. */
    async function run(at, action, node) {
      if (isOffline() || (node && node.getAttribute("aria-busy") === "true")) return null;
      const label = node ? node.querySelector(".k-row__name") || node.querySelector("span") || node : null;
      const before = label ? label.textContent : "";
      const say = function (text) { if (label && text) label.textContent = text; };
      if (node) node.setAttribute("aria-busy", "true");
      say(action.doing);
      const timer = root.setTimeout(function () { say("Still trying"); }, SLOW);
      let answer = null;
      try {
        answer = await action.do(node);
      } catch (err) {
        root.console.error(err);
        answer = { ok: false, error: { code: "server", message: "That did not work. Look at the screen again before you try once more.", field: null } };
      } finally {
        root.clearTimeout(timer);
        say(before);
        if (node) node.removeAttribute("aria-busy");
      }
      if (answer && answer.ok === false) {
        if (action.fail) action.fail(answer.error); else said(answer.error.message, { alert: true });
        if (answer.error.code === "conflict" && at && at.again) at.again();
      } else if (at && at.again && answer !== null) await at.again(true);
      return answer;
    }

    // ----------------------------------------------------------- the slab

    const slab = { at: null, spec: null, say: null, rest: 0, busy: false, go: null, box: null, extra: null };

    function rests() {
      return Date.now() < slab.rest;
    }

    function buildSlab() {
      slab.box = el("span.k-slab__box", el("span.k-slab__say"));
      slab.go = el("button.k-slab__go", { type: "button" }, slab.box);
      slab.extra = el("div.k-slab__extra");
      slab.go.addEventListener("click", pressSlab);
      put(frame.slab, [slab.go, slab.extra]);
    }

    /* The words change inside a box that stays the same size. While they do, a tap is not taken and not kept. */
    function saySlab(text, quietly) {
      if (slab.say === text) return;
      const first = slab.say === null;
      slab.say = text;
      if (!quietly) slab.rest = Date.now() + SLAB_REST;
      const old = slab.box.lastChild;
      const fresh = el("span.k-slab__say", text);
      Array.from(slab.box.children).forEach(function (node) { if (node !== old) node.remove(); });
      if (first || still() || !old.animate) { clear(slab.box).appendChild(fresh); return; }
      old.setAttribute("aria-hidden", "true");
      slab.box.appendChild(fresh);
      const out = old.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 90, easing: "ease-in", fill: "forwards" });
      fresh.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 140, delay: 90, easing: "ease-out", fill: "backwards" });
      out.onfinish = function () { old.remove(); };
    }

    async function pressSlab() {
      const spec = slab.spec;
      if (!spec || slab.busy || rests() || slab.go.getAttribute("aria-disabled") === "true") return;
      if (!spec.do) { act(slab.at, spec, slab.go); return; }
      if (isOffline()) return;
      slab.busy = true;
      slab.go.setAttribute("aria-busy", "true");
      saySlab(spec.doing || spec.say, true);
      const slow = root.setTimeout(function () { saySlab("Still trying", true); }, SLOW);
      let answer = null;
      try {
        answer = await run(slab.at, Object.assign({}, spec, { doing: null }), null);
      } finally {
        root.clearTimeout(slow);
        slab.busy = false;
        slab.go.removeAttribute("aria-busy");
      }
      // The screen was drawn again with the next step, or the old words come back. Either way the slab rests.
      showSlab();
      if (answer) slab.rest = Date.now() + SLAB_REST;
    }

    function setSlab(at, spec) {
      slab.at = at;
      slab.spec = spec || null;
      if (!slab.busy) showSlab();
    }

    function showSlab() {
      const spec = slab.spec;
      frame.slab.hidden = !spec;
      place.toggleAttribute("data-slab", !!spec);
      if (!spec) { slab.say = null; return; }
      saySlab(spec.say);
      slab.go.toggleAttribute("data-does", !!spec.do);
      const off = isOffline() && !!spec.do;
      if (off) slab.go.setAttribute("aria-disabled", "true"); else slab.go.removeAttribute("aria-disabled");
      const wide = size.cols > 1;
      const others = typeof spec.other === "function" || list(spec.other).length ? [{ say: "Other", open: function () { openOther(slab.at, spec); }, sheet: true }] : [];
      // On a phone there is room for one thing beside the slab. A stop shows Directions there, and its Other is on its page.
      const beside = wide ? list(spec.also).concat(list(spec.beside), others) : spec.beside ? list(spec.beside) : others;
      const key = JSON.stringify([wide, beside.map(function (one) { return [one.say, one.href, one.go]; })]);
      slab.extras = beside;
      if (slab.key === key) return;
      slab.key = key;
      clear(slab.extra);
      beside.forEach(function (one, at_) {
        const node = one.href ? el("a.k-slab__other", { href: one.href, target: /^https:/i.test(one.href) ? "_blank" : null, rel: "noopener noreferrer" }, one.say)
          : el("button.k-slab__other", { type: "button", "aria-haspopup": one.sheet ? "dialog" : null }, one.say);
        // Always the newest action behind the same word.
        if (!one.href) node.addEventListener("click", function () { if (!slab.busy) act(slab.at, slab.extras[at_], node); });
        slab.extra.appendChild(node);
      });
      slab.extra.hidden = !beside.length;
    }

    async function openOther(at, spec) {
      const rows = list(typeof spec.other === "function" ? await spec.other() : spec.other).filter(Boolean);
      if (!rows.length || layers.length || stage !== "open") return null;
      return sheet(at, { head: spec.otherHead || "Other", quiet: !spec.otherHead, rows: rows });
    }

    /* The slab stands where the page has it: at the foot of the phone, at the foot of the middle column, or right under
       the person when nothing can be pinned. */
    function placeFoot() {
      const spot = !isPinned() ? frame.main.querySelector("[data-slab-spot]") : null;
      const pin = size.cols > 1;
      place.toggleAttribute("data-pinned", isPinned());
      if (spot) { if (frame.foot.parentNode !== spot) spot.appendChild(frame.foot); return; }
      if (pin || !isPinned()) {
        if (frame.foot.parentNode !== frame.main) { if (pin) frame.main.insertBefore(frame.foot, frame.main.firstChild); else frame.main.appendChild(frame.foot); }
        else if (!pin && frame.main.lastChild !== frame.foot) frame.main.appendChild(frame.foot);
        return;
      }
      // Before the columns, so that the keyboard reaches it before the rows of the day.
      if (frame.foot.parentNode !== place) place.insertBefore(frame.foot, frame.cols);
    }

    // ----------------------------------------------------------- panes: one screen in one column

    function makePane(host, name) {
      const pane = { host: host, name: name, at: null, def: null, data: null, spec: null };
      const body = el("div.k-pane");
      let text = null;
      let shown = null;         // the page on the screen
      let loading = null;
      let again = false;
      let held = null;
      host.appendChild(body);

      function scroller() {
        return size.cols > 1 ? body : doc.scrollingElement;
      }

      /* Somebody is on it right now: a finger down, a word half typed, a slip open. Wait until they are done. */
      function isHeld() {
        if (layers.length || pressed || slab.busy) return true;
        if (Date.now() - lastTouch < 400) return true;
        const active = doc.activeElement;
        return !!active && body.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && !["checkbox", "radio", "search"].includes(active.type);
      }

      function drawSoon() {
        if (held) return;
        held = root.setTimeout(function look() {
          if (isHeld()) { held = root.setTimeout(look, 300); return; }
          held = null;
          draw();
        }, 300);
      }

      function draw(now, isNew) {
        if (!pane.def || !pane.at) return;
        if (!now && isHeld()) { drawSoon(); return; }
        const at = pane.at;
        idScope = { prefix: name, n: 0 };
        let spec;
        try {
          spec = pane.data && pane.data.ok === false ? trouble(at, pane.data.error) : pane.def.draw(at, pane.data) || {};
        } catch (err) {
          root.console.error(err);
          spec = trouble(at, { message: "This screen could not be drawn. Go back and open it again." });
        }
        idScope = { prefix: "x", n: loose };
        pane.spec = spec;
        const page = el("div.k-page", { "data-screen": at.name, class: spec.class || null }, spec.back === false || size.cols > 1 && !pane.deep ? null : backLine(), asOf(at), spec.body);
        if (shown && !isNew && page.isEqualNode(shown)) { settle(); return; }
        const keepAt = isNew ? null : remember();
        const flying = isNew ? null : flights(body);
        // The slab may be standing inside the page. It moves out before the page goes.
        if (shown && shown.contains(frame.foot)) place.insertBefore(frame.foot, frame.cols);
        clear(body).appendChild(page);
        shown = page;
        settle();
        if (keepAt) restore(keepAt);
        if (flying) fly(flying, body);
        if (isOffline()) drawOffline();
      }

      function settle() {
        frame.settled(pane);
      }

      /* Where the reader was: the first row in sight, and what had the keyboard. */
      function remember() {
        const box = scroller();
        const edge = size.cols > 1 ? body.getBoundingClientRect().top : 0;
        const row = box.scrollTop > 0 ? Array.from(body.querySelectorAll("[data-row]")).find(function (node) { return node.getBoundingClientRect().bottom > edge; }) : null;
        const active = body.contains(doc.activeElement) ? doc.activeElement : null;
        const holder = active ? active.closest("[data-name],[data-key],[data-row]") : null;
        const focus = holder ? ["data-name", "data-key", "data-row"].filter(function (key) { return holder.hasAttribute(key); }).map(function (key) { return [key, holder.getAttribute(key)]; })[0] : null;
        return { row: row ? row.getAttribute("data-row") : null, top: row ? row.getBoundingClientRect().top : 0, y: box.scrollTop, active: !!active, focus: focus };
      }

      function restore(was) {
        const box = scroller();
        const row = was.row ? findBy("data-row", was.row) : null;
        if (row) box.scrollTop += row.getBoundingClientRect().top - was.top; else box.scrollTop = was.y;
        if (!was.active) return;
        const found = was.focus ? findBy(was.focus[0], was.focus[1]) : null;
        const target = found ? (found.matches("button,a,input,textarea,select") ? found : found.querySelector("button,a")) : null;
        (target || body.querySelector("h1") || body).focus({ preventScroll: true });
      }

      function findBy(key, value) {
        return Array.from(body.querySelectorAll("[" + key + "]")).find(function (node) { return node.getAttribute(key) === value; }) || null;
      }

      /* Loads and draws. Several askers at once make one or two loads. now: draw at once, because the person at the
         screen did something and is waiting for it. */
      function load(now, about) {
        if (!pane.def || !pane.at) return Promise.resolve();
        if (loading) { again = again || !!now; loading.now = loading.now || !!now; return loading.promise; }
        const mine = { now: !!now, promise: null };
        const at = pane.at;
        loading = mine;
        mine.promise = (async function () {
          let data = pane.def.load ? await pane.def.load(at) : { ok: true };
          if (again) { again = false; data = pane.def.load ? await pane.def.load(at) : data; }
          if (loading === mine) loading = null;
          if (pane.at !== at || stage !== "open") return;
          // A question that found no connection leaves what was there.
          if (!data || (data.ok === false && data.error.noAnswer && pane.data && pane.data.ok !== false)) return;
          const fresh = JSON.stringify(data);
          const same = fresh === text;
          const old = pane.data;
          text = fresh;
          pane.data = data;
          if (data.ok !== false) answers.set(hashOf(at), { data: data, at: core.time.now() });
          if (about && about.elsewhere && !same && old && old.ok !== false && pane.def.news) pane.def.news(at, old, data);
          if (!same) draw(mine.now, !old);
          else if (mine.now) draw(true);
        })().catch(function (err) {
          root.console.error(err);
          if (loading === mine) loading = null;
          if (pane.at === at && !pane.data) { pane.data = { ok: false, error: { code: "server", message: "This screen could not be opened. Go back and try again." } }; draw(true, true); }
        });
        return mine.promise;
      }

      async function show(route, def, deep) {
        const key = (deep ? "" : "list:") + hashOf(route) + ":" + (deep ? route.k || "" : "");
        if (pane.key === key && pane.def === def) { draw(true); return; }
        const kept = keeps.get(key) || {};
        keeps.set(key, kept);
        pane.key = key;
        pane.def = def;
        pane.deep = deep;
        loading = null;
        again = false;
        text = null;
        shown = null;
        const at = Object.create(app);
        Object.assign(at, { app: app, name: route.name, id: route.id, keep: kept, hand: route.hand || {}, k: route.k, isMain: host === frame.main });
        at.redraw = function () { if (pane.at === at) draw(true); };
        at.again = function (now) { return pane.at === at ? load(now) : Promise.resolve(); };
        at.data = function () { return pane.data; };
        // Remembered as this screen's own, or it would be gone as soon as the other column is drawn again.
        at.setSlab = function (own, spec) {
          if (pane.at !== at) return;
          if (pane.spec) pane.spec.slab = spec || null;
          setSlab(own, spec);
        };
        at.ui = makeUi(at);
        pane.at = at;
        const before = answers.get(hashOf(route));
        pane.data = before ? before.data : null;
        pane.asOf = before ? before.at : null;
        if (pane.data) { text = JSON.stringify(pane.data); draw(true, true); } else drawWaiting();
        if (host !== frame.main || size.cols > 1) body.scrollTop = 0;
        await load(true);
      }

      function drawWaiting() {
        const def = pane.def;
        const title = typeof def.title === "string" ? def.title : null;
        pane.spec = { title: title, body: [title ? el("h1", { tabindex: "-1" }, title) : null, el("p.k-soft", "Getting " + (def.getting || lower(title || "it")))] };
        clear(body).appendChild(el("div.k-page", { "data-screen": pane.at.name }, size.cols > 1 && !pane.deep ? null : backLine(), pane.spec.body));
        settle();
      }

      function asOf(at) {
        if (!isOffline() || !answers.has(hashOf(at)) || !pane.def.load) return null;
        return el("p.k-soft.k-asof", "as of " + core.time.label(answers.get(hashOf(at)).at, "time"));
      }

      function backLine() {
        if (!current || pane.at.name !== current.name || myWords().some(function (word) { return word.name === current.name; })) return null;
        const under = pane.def.back || (pane.def.under && pane.def.under !== "any" ? pane.def.under : current.under) || firstWord();
        const def = screens.get(under);
        const say = (myWords().find(function (word) { return word.name === under; }) || {}).say || (def && typeof def.title === "string" ? def.title : "Today");
        return el("button.k-back", { type: "button", onclick: function () { goBack(under); } }, "Back to " + say);
      }

      Object.assign(pane, { draw: draw, load: load, show: show, body: body, close: function () { pane.at = null; pane.def = null; pane.data = null; pane.key = null; pane.spec = null; shown = null; clear(body); } });
      return pane;
    }

    function trouble(at, error) {
      const ui = at.ui;
      return {
        title: "Not now",
        body: [ui.el("h1", { tabindex: "-1" }, error.code === "not_found" ? "It isn’t here any more." : "Not now"), ui.p(error.code === "not_found" ? "Somebody may have removed it. Go back and look again." : error.message),
          error.code === "not_allowed" ? null : ui.buttons([{ say: "Try again", open: function () { at.again(true); } }])]
      };
    }

    /* The next person's name grows out of its row into the top of the page, so nobody takes the new name for the old one. */
    function flights(body) {
      if (still()) return null;
      const out = new Map();
      body.querySelectorAll("[data-fly]").forEach(function (node) { out.set(node.getAttribute("data-fly"), { box: node.getBoundingClientRect(), isTop: node.hasAttribute("data-top") }); });
      return out;
    }

    function fly(before, body) {
      body.querySelectorAll("[data-fly][data-top]").forEach(function (node) {
        const from = before.get(node.getAttribute("data-fly"));
        if (!from || from.isTop || !node.animate) return;
        const to = node.getBoundingClientRect();
        if (!from.box.width || !to.width) return;
        const share = from.box.height / to.height;
        node.style.transformOrigin = "0 0";
        node.animate([{ transform: "translate(" + (from.box.left - to.left) + "px," + (from.box.top - to.top) + "px) scale(" + Math.min(1, share) + ")" }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.7,.2,1)" });
        const block = node.closest("[data-block]");
        if (block) Array.from(block.children).forEach(function (kid) { if (!kid.contains(node)) kid.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: 70, fill: "backwards" }); });
      });
    }

    const panes = { left: makePane(frame.left, "a"), main: makePane(frame.main, "b"), side: null };

    /* A pane was drawn: the slab, the title and the third column follow. */
    frame.settled = function (pane) {
      const main = panes.main.at ? panes.main : null;
      const left = panes.left.at ? panes.left : null;
      // A list has loaded: now it can say who stands beside it, or what to say while nothing is picked.
      if (pane === left && size.cols > 1 && (left.def.beside || panes.main.def === nothing)) besideLeft();
      // The list's own slab only when nothing is opened beside it: "Check in Danny" has no business under This phone.
      const from = main && main.def !== nothing ? main : left || main;
      setSlab(from ? from.at : null, from && from.spec ? from.spec.slab : null);
      placeFoot();
      drawSide(main);
      const screen = main || left;
      if (pane === screen && current) {
        const def = screen.def;
        const title = screen.spec && screen.spec.title || (typeof def.title === "string" ? def.title : "");
        // On a desktop with Today open the title is Today's, whoever stands in the middle.
        const listTitle = left && current.name === left.at.name && typeof left.def.title === "string" ? left.def.title : null;
        doc.title = (listTitle || title || "Console") + ", " + core.shop.name;
      }
    };

    let sideKey = null;
    let folded = false;

    function drawSide(main) {
      const side = size.cols === 3 && main && main.spec ? main.spec.side : null;
      place.toggleAttribute("data-side", !!side);
      frame.side.hidden = !side;
      if (!side) { clear(frame.side); sideKey = null; return; }
      const page = el("div.k-page", folded ? [el("h2", side.title), el("p.k-soft", "Folded shut, because nobody was at the screen."), main.at.ui.buttons([{ say: "Show it", open: function () { folded = false; sideKey = null; drawSide(main); } }])] : side.body);
      if (sideKey && page.isEqualNode(sideKey)) return;
      sideKey = page;
      clear(frame.side).appendChild(page);
    }

    // ----------------------------------------------------------- routes

    function go(name, id, more) {
      const spec = more || {};
      const route = { name: name, id: given(id) ? String(id) : null, hand: spec.hand || null, k: (nextKey += 1), under: spec.under || currentList() };
      if (!parseRoute(hashOf(route))) return Promise.resolve();
      if (current && !spec.replace) root.history.replaceState(Object.assign({}, root.history.state, { y: doc.scrollingElement.scrollTop }), "");
      const state = { k: route.k, under: route.under };
      if (route.hand) hands.set(route.k, route.hand);
      root.history[spec.replace ? "replaceState" : "pushState"](state, "", hashOf(route));
      current = route;
      root.clearTimeout(go.timer);
      return showRoute({ isNew: true });
    }

    const hands = new Map();

    /* The list a visit was opened from stays at its left. */
    function currentList() {
      if (!current) return null;
      const def = screens.get(current.name);
      return def && def.place === "list" ? current.name : current.under;
    }

    /* Back to where they came from, when they came from there. */
    function goBack(name) {
      const state = root.history.state;
      if (state && state.k && state.deep !== false && state.k !== firstKey) root.history.back();
      else go(name, null, { replace: true });
    }

    let firstKey = null;

    function readRoute() {
      const route = parseRoute(root.location.hash);
      if (!route) return null;
      const state = root.history.state || {};
      return Object.assign(route, { k: state.k || null, under: state.under || null, hand: hands.get(state.k) || null, y: state.y || 0 });
    }

    /* One step of history stands before the first screen, so that Back can close a list or a slip on it too. */
    function firstRoute() {
      const session_ = session.get(prefix + "console:place");
      let route = readRoute();
      if (route && !allowed(route.name)) route = null;
      if (!route) route = session_ && ["checkout"].includes(session_.name) && me.role !== "station" ? { name: session_.name, id: session_.id } : { name: firstWord(), id: null };
      if (!root.history.state || !root.history.state.k) {
        route.k = (nextKey += 1);
        root.history.replaceState({ base: true }, "", root.location.pathname + root.location.search);
        root.history.pushState({ k: route.k }, "", hashOf(route));
        firstKey = route.k;
      } else {
        root.history.replaceState(root.history.state, "", hashOf(route));
        firstKey = root.history.state.k;
      }
      current = route;
      return showRoute({ isNew: true, quiet: true });
    }

    /* A station has two words and what they open. The core refuses the rest as well. */
    function allowed(name) {
      if (!me || me.role !== "station") return true;
      const own = ["line", "scan", "orders", "tables"];
      return own.includes(FILE_OF[name] || name.split("-")[0]);
    }

    async function showRoute(more) {
      const spec = more || {};
      const route = current;
      session.set(prefix + "console:place", { name: route.name, id: route.id });
      let def = allowed(route.name) ? await screenOf(route.name) : null;
      if (def && def.wide && size.cols > 1) def = (await screenOf(def.wide)) || def;
      if (route !== current || stage !== "open") return;
      if (!def && route.name === thePlan.first && route.name !== "today" && me.role !== "station") {
        // The screen of this trade could not be loaded: the plain day still works.
        thePlan = Object.assign({}, thePlan, { first: "today", words: [{ name: "today", say: "Today" }].concat(thePlan.words.slice(1)) });
        go("today", null, { replace: true });
        return;
      }
      if (!def) def = missing;
      if (def.who === "owner" && me.role !== "owner") def = ownerOnly;
      drawHeader();
      const isList = def.place === "list";
      let leftName = null;
      if (size.cols > 1 && def.place !== "wide") leftName = isList ? route.name : (def.under && def.under !== "any" ? def.under : route.under) || firstWord();
      let leftDef = leftName ? (isList ? def : await screenOf(leftName)) : null;
      if (leftDef && leftDef.place !== "list") leftDef = leftName === "today" ? null : screens.get("today");
      if (route !== current || stage !== "open") return;
      if (leftDef && !isList && leftDef === screens.get("today")) leftName = "today";
      place.toggleAttribute("data-list", !!leftDef);
      frame.left.hidden = !leftDef;
      const jobs = [];
      if (leftDef) jobs.push(panes.left.show(isList ? route : { name: leftName, id: null }, leftDef, false)); else panes.left.close();
      frame.main.hidden = false;
      if (!(isList && leftDef)) jobs.push(panes.main.show(route, def, true));
      else { panes.main.beside = null; besideLeft(); }
      if (size.cols === 1) doc.scrollingElement.scrollTop = spec.y || 0;
      Promise.all(jobs).then(function () {
        if (route !== current) return;
        if (spec.y && size.cols === 1) doc.scrollingElement.scrollTop = spec.y;
      });
      if (spec.isNew && !spec.quiet) focusHeading();
    }

    /* The middle column of a list with nothing opened: the list says who belongs there, for example the next visit. */
    function besideLeft() {
      const left = panes.left;
      if (!left.at || !current || current.name !== left.at.name) return;
      const wanted = left.def.beside && left.data && left.data.ok !== false ? left.def.beside(left.at, left.data) : null;
      const key = wanted ? wanted.name + "/" + (wanted.id || "") : "none";
      if (panes.main.beside === key && panes.main.at) {
        // The list may have loaded, or have other words for an empty day, since this column was drawn.
        if (!wanted) panes.main.draw();
        return;
      }
      panes.main.beside = key;
      if (!wanted) { panes.main.show({ name: "nothing", id: null }, nothing, true); return; }
      screenOf(wanted.name).then(function (def) { if (panes.main.beside === key && def) { panes.main.show({ name: wanted.name, id: wanted.id, hand: wanted.hand }, def, true); left.draw(); } });
    }

    const missing = { place: "main", title: "Not here", draw: function (at) { return { body: [at.ui.el("h1", { tabindex: "-1" }, "This part did not load."), at.ui.p("Check the connection and try again."), at.ui.buttons([{ say: "Try again", open: function () { showRoute({ isNew: true }); } }])] }; } };
    const ownerOnly = { place: "main", title: "For the owner", draw: function (at) { return { body: [at.ui.el("h1", { tabindex: "-1" }, "Only the owner can do this.")] }; } };
    const nothing = { place: "main", title: "", draw: function (at) { const left = panes.left; const spec = left.spec || {}; return { title: spec.title, body: [spec.none || at.ui.soft("")], slab: undefined }; } };

    function focusHeading() {
      const target = frame.main.hidden || !panes.main.at ? frame.left : frame.main;
      const heading = target.querySelector("h1");
      if (heading) { heading.setAttribute("tabindex", "-1"); heading.focus({ preventScroll: true }); }
    }

    /* Loads what is on the screen again. now: at once, because somebody pressed something. */
    function reload(now, about) {
      if (stage !== "open") return Promise.resolve();
      return Promise.all([panes.left, panes.main].filter(function (pane) { return pane.at; }).map(function (pane) { return pane.load(now, about); }));
    }

    function onPop() {
      if (stage === "hand" || (stage === "lock" && session.get(prefix + "console:hand"))) { root.history.pushState({ hand: true }, "", "#/tip"); if (root.location.hash !== "#/tip") drawStage(); return; }
      if (layers.length) {
        root.history.pushState({ k: current.k, under: current.under }, "", hashOf(current));
        layers[layers.length - 1].back();
        return;
      }
      if (root.history.state && root.history.state.base) { root.history.back(); return; }
      if (stage !== "open") return;
      const route = readRoute();
      if (!route) { go(firstWord(), null, { replace: true }); return; }
      if (!route.k) { route.k = (nextKey += 1); root.history.replaceState({ k: route.k }, "", hashOf(route)); }
      if (current && current.k === route.k) return;
      current = route;
      showRoute({ isNew: true, y: route.y });
    }

    // ----------------------------------------------------------- a layer over the page: a list to choose from, a slip

    function openLayer(className, label, back) {
      const opener = doc.activeElement;
      const dialog = el("dialog.k-layer." + className, { "aria-labelledby": label });
      const layer = { dialog: dialog, back: back, isOpen: true };
      layer.close = function () {
        if (!layer.isOpen) return;
        layer.isOpen = false;
        layers.splice(layers.indexOf(layer), 1);
        if (dialog.open) dialog.close();
        dialog.remove();
        if (stage === "open") (opener && place.contains(opener) && opener.isConnected ? opener : slab.go).focus({ preventScroll: true });
      };
      dialog.addEventListener("cancel", function (event) { event.preventDefault(); layer.back(); });
      // The dark part of the page is a way back too. It never does anything else.
      dialog.addEventListener("click", function (event) { if (event.target === dialog) layer.back(); });
      layers.push(layer);
      place.appendChild(dialog);
      return layer;
    }

    /* A list of things to choose from, or anything else that opens over the page for a moment.
       { head, say, body, rows, close, quiet } -> the layer, with close(). */
    function sheet(at, spec) {
      const id = newId("sheet");
      const born = Date.now();
      const layer = openLayer("k-layer--sheet", id, function () { layer.close(); });
      const ui = Object.assign({}, at.ui);
      const rows = list(spec.rows).filter(Boolean).map(function (one) {
        const wrapped = Object.assign({}, one, { tall: true, name: one.say || one.name });
        ["go", "open", "do"].forEach(function (kind) {
          if (!one[kind]) return;
          delete wrapped[kind];
          wrapped.open = function () {
            // The second half of a double tap on the word that opened this list is not a choice.
            if (Date.now() - born < 400 || (kind === "do" && isOffline())) return;
            layer.close();
            act(at, Object.assign({}, one), null);
          };
        });
        return wrapped;
      });
      const box = el("div.k-sheet",
        el("h2", { id: id, tabindex: "-1", class: spec.quiet ? "k-hide" : null }, spec.head), spec.say ? ui.p(spec.say) : null,
        el("div.k-sheet__body", spec.body, rows.length ? ui.rows(rows) : null),
        el("button.k-btn.k-sheet__close", { type: "button", onclick: function () { layer.close(); } }, el("span", spec.close || "Close")));
      layer.dialog.appendChild(box);
      if (spec.big) box.classList.add("is-big");
      layer.dialog.showModal();
      box.querySelector("h2").focus({ preventScroll: true });
      if (isOffline()) drawOffline();
      if (!still() && box.animate) box.animate([{ transform: "translateY(24px)" }, { transform: "none" }], { duration: 140, easing: "ease-out" });
      return layer;
    }

    /* The minutes to choose from: for "running late", "on my way", "41 will be late". -> the number, or null */
    function askMinutes(at, spec) {
      return new Promise(function (resolve) {
        const born = Date.now();
        let picked = null;
        const layer = sheet(at, {
          head: spec.head, say: spec.say,
          body: el("div.k-minutes", spec.minutes.map(function (minutes) {
            return el("button.k-btn", { type: "button", "data-does": true, onclick: function () { if (Date.now() - born < 400 || isOffline()) return; picked = minutes; layer.close(); } }, el("span", String(minutes)), el("span.k-hide", " minutes"));
          }))
        });
        const close = layer.close;
        layer.close = function () { close(); resolve(picked); };
      });
    }

    // ----------------------------------------------------------- the slip: the only way money moves

    const PENDING = prefix + "console:pending";

    function sampleLine(after) {
      if (core.mode !== "demo") return null;
      return (core.shop.preview ? "Preview. " : "Demo. ") + (after ? "Nothing was charged." : "Nothing will be charged.");
    }

    /* Opens a slip and answers with what the core said, or null when nothing was done. How to describe one is at the top
       of this file. */
    async function slip(at, wanted) {
      if (isOffline()) { said("There is no connection, so nothing can be charged or changed now.", { alert: true }); return null; }
      const build = typeof wanted === "function" ? wanted : function () { return wanted; };
      const first = await build({ cents: null, isAgain: false });
      if (!first) return null;
      if (first.ok === false) { said(first.error.message, { alert: true }); return null; }
      return new Promise(function (resolve) { openSlip(at, first, build, resolve, null); });
    }

    function openSlip(at, first, build, resolve, pending) {
      const slabBox = frame.slab.hidden || !isPinned() ? null : slab.go.getBoundingClientRect();
      const mainBox = frame.main.getBoundingClientRect();
      const headId = "k-slip-head";
      const ui = at.ui;
      let spec = first;
      let state = {};
      let idem = core.idem();
      let answer = null;
      let busy = false;
      let gone = false;
      let since = 0;
      let watcher = null;
      let isDone = false;
      let notice = null;
      let go_ = null;

      const layer = openLayer("k-layer--slip", headId, function () { if (!busy) finish(); });
      const box = el("div.k-slip");
      layer.dialog.appendChild(box);
      // The safe button stands where the slab was: a second tap in the same place charges nothing.
      // On a screen without a slab it stands where the slab always is.
      const under = slabBox && slabBox.height ? root.innerHeight - slabBox.bottom : isPinned() && size.cols === 1 ? frame.words.offsetHeight + 8 : 0;
      if (under) box.style.paddingBottom = Math.max(12, under) + "px";
      if (size.cols > 1) { layer.dialog.style.left = mainBox.left + "px"; layer.dialog.style.width = mainBox.width + "px"; }

      function finish() {
        if (gone) return;
        gone = true;
        if (watcher) watcher.disconnect();
        layer.close();
        resolve(answer);
        reload(true);
      }

      const slipApi = {
        state: state,
        redraw: function () { if (!busy && !isDone) draw(); },
        /* Only the amount and the words of the button: for a box in the slip that somebody is typing in. */
        update: function () {
          if (busy || isDone) return;
          const amount = box.querySelector(".k-slip__amount");
          const cents = value(spec.cents);
          if (amount && given(cents)) amount.textContent = typeof cents === "number" ? core.moneyExact(cents) : cents;
          if (go_.textContent !== value(spec.button)) { go_.firstChild.textContent = value(spec.button); rest(); }
        },
        close: finish,
        /* Another slip in place of this one: no charge instead of a charge. */
        swap: async function (next) {
          const made = typeof next === "function" ? await next({ cents: null, isAgain: false }) : next;
          if (!made || gone) return;
          if (made.ok === false) { problem(made.error.message); return; }
          build = typeof next === "function" ? next : function () { return next; };
          spec = made;
          state = {};
          slipApi.state = state;
          idem = core.idem();
          draw(true);
        }
      };

      function value(what) {
        return typeof what === "function" ? what(state, slipApi) : what;
      }

      function problem(text) {
        notice.textContent = text;
        notice.hidden = !text;
      }

      function draw(isNew, note) {
        const before = go_ ? go_.textContent : null;
        clear(box);
        isDone = false;
        const cents = value(spec.cents);
        const label = value(spec.button);
        const sums = value(spec.sum);
        notice = el("p.k-slip__notice", { role: "alert", hidden: !note }, note || "");
        go_ = el("button.k-slip__go", { type: "button", "data-does": true }, el("span", label));
        go_.addEventListener("click", press);
        const back = el("button.k-slip__back", { type: "button", onclick: function () { if (!busy) finish(); } }, el("span", spec.back || "Go back, charge nothing"));
        put(box, [
          el("div.k-slip__body",
            notice,
            el("h2", { id: headId, tabindex: "-1" }, value(spec.head)),
            given(cents) ? el("p.k-slip__amount", typeof cents === "number" ? core.moneyExact(cents) : cents) : null,
            spec.free ? null : given(cents) && sampleLine() ? el("p.k-soft", sampleLine()) : null,
            spec.draw ? spec.draw(state, slipApi, ui) : null,
            rowsOf(value(spec.rows)),
            sums && sums.length ? ui.bill(sums) : null,
            spec.second ? el("div.k-slip__second", ui.button({ say: spec.second.say, open: function () { if (!busy) slipApi.swap(spec.second.slip); } })) : null),
          el("div.k-slip__foot", back, go_)
        ]);
        rest(!isNew && before === label);
        if (isOffline()) drawOffline();
      }

      function rowsOf(rows) {
        const shown = list(rows).filter(Boolean);
        if (!shown.length) return null;
        return el("dl.k-slip__rows", shown.map(function (row) {
          return Array.isArray(row) ? el("div", el("dt", row[0]), el("dd", list(row[1]).map(function (text) { return el("p", sentence(text)); })))
            : el("div", el("dd.is-wide", sentence(row)));
        }));
      }

      /* The time starts when the button can be seen, and starts over when it is a new amount. */
      function rest(goesOn) {
        if (!goesOn) since = 0;
        if (watcher) watcher.disconnect();
        if (typeof root.IntersectionObserver !== "function") { since = Date.now(); return; }
        watcher = new root.IntersectionObserver(function (entries) {
          entries.forEach(function (entry) { since = entry.intersectionRatio >= 0.5 ? since || Date.now() : 0; });
        }, { threshold: [0, 0.5, 1] });
        watcher.observe(go_);
      }

      function setBusy(text) {
        busy = true;
        go_.setAttribute("aria-busy", "true");
        go_.firstChild.textContent = text;
        box.querySelectorAll("button,input,textarea").forEach(function (node) { node.disabled = true; });
      }

      function setFree() {
        busy = false;
        box.querySelectorAll("button,input,textarea").forEach(function (node) { node.disabled = false; });
        go_.removeAttribute("aria-busy");
        go_.firstChild.textContent = value(spec.button);
      }

      async function press() {
        if (busy || !since || Date.now() - since < SLIP_REST || isOffline()) return;
        problem("");
        const args = Object.assign({}, value(spec.args));
        if (!value(spec.args)) return;                          // a box in the slip says what is missing
        if (IDEM.includes(spec.op)) args.idem = idem;
        const expect = given(spec.expect) ? value(spec.expect) : value(spec.cents);
        if (EXPECT.includes(spec.op) && typeof expect === "number") args.expectCents = expect;
        setBusy(spec.doing || "Charging");
        const slow = root.setTimeout(function () { if (busy) go_.firstChild.textContent = "Still trying"; }, SLOW);
        const what = { op: spec.op, args: args, head: value(spec.head), under: { name: at.name, id: at.id }, isMoney: !spec.free };
        // Only a request the core can know again may be sent again after a reload.
        if (args.idem) session.set(PENDING, what);
        const got = await ask(spec.op, args);
        root.clearTimeout(slow);
        await settle(got, what);
      }

      async function settle(got, what) {
        let result = got;
        if (!result.ok && result.error.noAnswer) result = await untilAnswered(what);
        session.set(PENDING, null);
        if (gone) return;
        if (result.ok) { answer = result; busy = false; await showAnswer(result); return; }
        if (result.error.code === "conflict") {
          const cents = result.error.cents;
          const now = await build({ cents: given(cents) ? cents : null, isAgain: true });
          if (gone) return;
          if (now && now.ok !== false) {
            spec = given(cents) && typeof now.cents === "number" && now.expect === undefined && now.cents !== cents ? Object.assign({}, now, { cents: cents }) : now;
            idem = core.idem();
            busy = false;
            const amount = value(spec.cents);
            draw(true, given(cents) && typeof amount === "number" ? "The amount changed. It is now " + core.moneyExact(amount) + "." : result.error.message);
            box.querySelector("h2").focus();
            return;
          }
          result = now || result;
        }
        if (what.isLate) { busy = false; showWords([what.isMoney ? "It didn’t go through. Nothing was charged." : "It didn’t go through. Nothing was changed.", result.error.message], true); return; }
        setFree();
        // Another try of the same slip is the same request, unless the core has said no to it for good.
        if (!["server", "rate_limited"].includes(result.error.code)) idem = core.idem();
        problem(result.error.message);
        if (spec.fail) spec.fail(result.error, state);
        notice.scrollIntoView({ block: "nearest" });
      }

      /* The tap may have gone through or not. Ask the same thing again until there is an answer: with the same idem
         the core repeats its first answer and never charges twice. */
      async function untilAnswered(what) {
        what.isLate = true;
        showWords(["We lost the connection. Checking whether it went through."], false, true);
        for (let i = 0; ; i += 1) {
          await wait(ASK_AGAIN[Math.min(i, ASK_AGAIN.length - 1)]);
          if (stage !== "open") return { ok: false, error: { code: "sign_in", message: "Sign in again and look at the bill." } };
          if (what.args.idem) {
            const again = await ask(what.op, what.args);
            if (again.ok || !again.error.noAnswer) return again;
          } else {
            const me_ = await askStaff("me", {});
            if (!me_.ok && me_.error.noAnswer) continue;
            const seen = spec.look ? await spec.look() : null;
            if (seen === true || (seen && seen.ok)) return seen === true ? { ok: true } : seen;
            return { ok: false, error: { code: "server", message: spec.look ? "Go back and try again." : "Go back and look at it before you try again." } };
          }
        }
      }

      async function showAnswer(result) {
        const made = spec.done ? await spec.done(result, state) : null;
        if (made === false) { finish(); return; }
        const words = typeof made === "string" ? { say: made } : made || { say: result.message || "Done." };
        showWords([words.say].concat(list(words.more)), words.alert, false, words);
        reload();
      }

      /* The answer takes the place of the slip. Its one button stands where the safe one was. */
      function showWords(texts, isAlert, isWaiting, more) {
        clear(box);
        isDone = true;
        const spec_ = more || {};
        const head = el("h2", { id: headId, tabindex: "-1", class: "k-slip__answer" + (isAlert ? " is-alert" : "") }, sentence(texts[0]));
        put(box, [
          el("div.k-slip__body", { role: "status" }, head, texts.slice(1).filter(Boolean).map(function (text) { return el("p", sentence(text)); }),
            spec_.lines ? ui.bill(spec_.lines) : null, spec_.body, !isWaiting && !isAlert && !spec.free && sampleLine(true) ? el("p.k-soft", sampleLine(true)) : null),
          isWaiting ? null : el("div.k-slip__foot", el("button.k-slip__back", { type: "button", onclick: function () { busy = false; finish(); } }, el("span", spec_.close || (isAlert ? "Go back" : "Done"))))
        ]);
        head.focus();
      }

      if (pending) {
        spec = { free: !pending.isMoney, back: "Go back" };
        showWords(["We lost the connection. Checking whether it went through."], false, true);
        layer.dialog.showModal();
        busy = true;
        pending.isLate = true;
        const build_ = build;
        build = function () { return null; };
        ask(pending.op, pending.args).then(function (got) { return settle(got, pending); }).then(function () { build = build_; });
        return;
      }
      draw(true);
      layer.dialog.showModal();
      rest();
      box.querySelector("h2").focus();
      if (!still() && box.animate) box.animate([{ transform: "translateY(60%)" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
    }

    /* The page was closed or reloaded between the tap and the answer. Finish the checking, never the charging. */
    function finishPending() {
      const what = session.get(PENDING);
      if (!what || !what.args || !what.args.idem || !IDEM.includes(what.op)) return;
      const at = panes.main.at || panes.left.at;
      if (!at) return;
      openSlip(at, {}, function () { return null; }, function () {}, what);
    }

    // ----------------------------------------------------------- printing

    /* Prints what it is given and nothing else of the page. A ticket, a receipt. */
    function print(node) {
      clear(frame.print);
      put(frame.print, node);
      place.setAttribute("data-printing", "");
      const after = function () { place.removeAttribute("data-printing"); clear(frame.print); root.removeEventListener("afterprint", after); };
      root.addEventListener("afterprint", after);
      root.print();
    }

    // ----------------------------------------------------------- everything that covers the console: sign in, the lock, the tip screen

    const HAND = prefix + "console:hand";
    const LOCK = prefix + "lock";
    const cover = el("div.k-cover", { hidden: true });
    let signin = {};
    let tries = 0;

    function hideConsole() {
      while (layers.length) layers[layers.length - 1].close();
      panes.left.close();
      panes.main.close();
      panes.main.beside = null;
      setSlab(null, null);
      said("");
      sideKey = null;
      clear(frame.side);
    }

    function setStage(name) {
      stage = name;
      place.setAttribute("data-stage", name);
      if (name !== "open") hideConsole();
      cover.hidden = name === "open";
      frame.cols.hidden = name !== "open";
      frame.foot.hidden = name !== "open";
      if (name === "open") clear(cover);
      drawHeader();
      drawOffline();
      drawStage();
    }

    function coverPage(kind, nodes) {
      cover.className = "k-cover k-cover--" + kind;
      clear(cover);
      put(cover, nodes);
      const target = cover.querySelector("[data-first]") || cover.querySelector("h1");
      if (target) target.focus({ preventScroll: true });
      root.scrollTo(0, 0);
    }

    function drawStage() {
      if (stage === "signin") drawSignIn();
      else if (stage === "digits") drawPick();
      else if (stage === "hand") drawHand();
      else if (stage === "lock") drawLock();
      const titles = { signin: "Sign in", digits: "Sign in", lock: "Locked", hand: "Add a tip" };
      if (titles[stage]) doc.title = titles[stage] + ", " + core.shop.name;
    }

    function slabButton(text, more) {
      return el("button.k-slab__go", Object.assign({ type: "submit" }, more), el("span.k-slab__box", el("span.k-slab__say", text)));
    }

    /* "This is a demo. The PIN is 2468." */
    function demoWord(rest_) {
      return "This is a " + (core.shop.preview ? "preview" : "demo") + ". " + rest_;
    }

    function drawSignIn() {
      const kinds = core.mode === "demo" ? "pin" : signin.step || "email";
      const problem = el("p.k-box__error", { role: "alert", id: "k-sign-error", hidden: !signin.error }, signin.error || "");
      const isBusy = function (button, text) { button.setAttribute("aria-busy", "true"); button.querySelector(".k-slab__say").textContent = text; };
      const failed = function (text) { signin.error = text; drawSignIn(); const input = cover.querySelector("input"); if (input) { input.focus(); if (input.select) input.select(); } };
      const top_ = [el("p.k-cover__shop", markOf(), el("span", core.shop.name)), el("h1", { tabindex: "-1" }, "Who’s working?")];
      if (away) top_.push(el("p", away === "station" ? "This screen’s day is over. The owner can open it again." : "You were away for a while. Sign in to pick up where you were."));
      let form;
      if (kinds === "pin") {
        const input = el("input.k-digits", { id: "k-pin", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: 8, "data-first": true, "aria-describedby": "k-pin-help k-sign-error", "aria-invalid": signin.error ? "true" : null });
        const button = slabButton("Open the console");
        form = el("form", { novalidate: true, onsubmit: async function (event) {
          event.preventDefault();
          if (button.getAttribute("aria-busy")) return;
          isBusy(button, "Opening");
          const got = await askStaff("pin", { pin: input.value.trim() });
          if (!got.ok) { failed(!["rate_limited", "server"].includes(got.error.code) ? "That’s not the PIN. It’s " + core.shop.demoPin + "." : got.error.message); return; }
          signedIn();
        } },
        el("div.k-cover__box", el("label", { for: "k-pin" }, "PIN"), input, problem,
          el("p", { id: "k-pin-help" }, el("button.k-word", { type: "button", onclick: function () { input.value = core.shop.demoPin; input.focus(); } }, demoWord("The PIN is " + core.shop.demoPin + ".")))), button);
      } else if (kinds === "email") {
        const input = el("input", { id: "k-email", type: "email", inputmode: "email", autocomplete: "username", autocapitalize: "none", spellcheck: "false", "data-first": true, "aria-describedby": "k-sign-error" });
        input.value = signin.email || "";
        const button = slabButton("Email me a code");
        form = el("form", { novalidate: true, onsubmit: async function (event) {
          event.preventDefault();
          if (button.getAttribute("aria-busy")) return;
          const email = input.value.trim();
          if (!/^\S+@\S+\.\S+$/.test(email)) { signin.email = email; failed("Type your whole email address."); return; }
          isBusy(button, "Sending");
          const got = await askStaff("link", { email: email });
          signin = { email: email, step: got.ok ? "code" : "email", error: got.ok ? null : got.error.message };
          drawSignIn();
        } }, el("div.k-cover__box", el("label", { for: "k-email" }, "Your email"), input, problem), button);
      } else {
        const input = el("input.k-digits", { id: "k-code", type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 9, "data-first": true, "aria-describedby": "k-sign-error k-code-help", "aria-invalid": signin.error ? "true" : null });
        const keepBox = el("input", { type: "checkbox", id: "k-keep", onchange: function () { signin.keep = keepBox.checked; } });
        keepBox.checked = !!signin.keep;
        const button = slabButton("Open the console");
        const send = async function () {
          const code = input.value.replace(/\D/g, "");
          if (button.getAttribute("aria-busy")) return;
          if (code.length !== 6) { failed("The code has six digits."); return; }
          isBusy(button, "Opening");
          const got = await askStaff("open", { email: signin.email, code: code, keep: !!signin.keep });
          if (!got.ok) { failed(got.error.message); return; }
          prefs.keep = !!signin.keep;
          savePrefs();
          signedIn();
        };
        input.addEventListener("input", function () { if (input.value.replace(/\D/g, "").length === 6) send(); });
        form = el("form", { novalidate: true, onsubmit: function (event) { event.preventDefault(); send(); } },
          el("div.k-cover__box", el("label", { for: "k-code" }, "Six digits from the email"), input, problem,
            el("p.k-soft", { id: "k-code-help" }, "If " + signin.email + " works here, a code is on its way."),
            el("label.k-tick", keepBox, el("span", "This is my own phone. Keep me signed in.")),
            el("p", el("button.k-word", { type: "button", onclick: async function (event) {
              const node = event.target;
              if (node.getAttribute("aria-busy")) return;
              node.setAttribute("aria-busy", "true");
              const got = await askStaff("link", { email: signin.email });
              signin.error = got.ok ? null : got.error.message;
              if (got.ok) node.textContent = "A new code is on its way."; else drawSignIn();
            } }, "Send a new code"), el("button.k-word", { type: "button", onclick: function () { signin = { email: signin.email, step: "email" }; drawSignIn(); } }, "Use another email"))), button);
      }
      coverPage("signin", [top_, form]);
    }

    async function signedIn() {
      signin = {};
      const got = await askStaff("me", {});
      if (!got.ok) { signin.error = got.error.message; setStage("signin"); return; }
      away = false;
      me = { staff: got.staff, role: got.role, can: got.can };
      tries = 0;
      if (me.role !== "station" && core.mode !== "demo" && canLock() && !lockOf()) { setStage("digits"); return; }
      openConsole();
    }

    function openConsole() {
      const hand = session.get(HAND);
      if (hand) { setStage("lock"); return; }
      lastTouch = Date.now();
      setStage("open");
      firstRoute().then(finishPending);
    }

    /* The session ended by itself, or somebody signed out. Nothing of the shop stays on the page or in this tab. */
    function signedOut() {
      const wasStation = me && me.role === "station";
      me = null;
      answers.clear();
      keeps.clear();
      session.set(HAND, null);
      if (!away) { session.set(PENDING, null); session.set(prefix + "console:place", null); }
      if (away && wasStation) away = "station";
      setStage("signin");
    }

    async function signOut(everywhere) {
      const got = await askStaff("out", everywhere ? { everywhere: true } : {});
      const locks = local.get(LOCK) || {};
      if (me) delete locks[me.staff.id];
      local.set(LOCK, Object.keys(locks).length ? locks : null);
      prefs.keep = false;
      savePrefs();
      away = false;
      signedOut();
      return got;
    }

    // ----------------------------------------------------------- the lock: four digits that cover the screen of this device

    /* They keep a customer who is holding the phone out of the client book. What protects the shop's data is the
       sign-in, which the core checks on every request. */
    function canLock() {
      return !!(root.crypto && root.crypto.subtle);
    }

    function lockOf() {
      const locks = local.get(LOCK) || {};
      return me ? locks[me.staff.id] || null : null;
    }

    function hexBytes(bytes) {
      return Array.from(bytes).map(function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
    }

    async function hashDigits(digits, saltHex) {
      const text = new root.TextEncoder();
      const key = await root.crypto.subtle.importKey("raw", text.encode(digits), "PBKDF2", false, ["deriveBits"]);
      const salt = new Uint8Array(saltHex.match(/../g).map(function (pair) { return parseInt(pair, 16); }));
      return hexBytes(new Uint8Array(await root.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: LOCK_ROUNDS }, key, 256)));
    }

    async function setDigits(digits) {
      const salt = hexBytes(root.crypto.getRandomValues(new Uint8Array(16)));
      const locks = local.get(LOCK) || {};
      locks[me.staff.id] = { salt: salt, hash: await hashDigits(digits, salt) };
      local.set(LOCK, locks);
    }

    async function isRight(digits) {
      const lock = lockOf();
      if (core.mode === "demo") return digits === core.shop.demoPin;
      return !!lock && (await hashDigits(digits, lock.salt)) === lock.hash;
    }

    /* Twelve keys and as many boxes as digits. on(text) once they are all there. */
    function pad(count, corner, on) {
      let typed = "";
      let resting = false;
      const boxes = el("div.k-pad__boxes", { role: "img", "aria-label": "0 of " + count + " digits" });
      const show = function () {
        clear(boxes);
        for (let i = 0; i < count; i += 1) boxes.appendChild(el("i", { class: i < typed.length ? "is-full" : null }));
        boxes.setAttribute("aria-label", typed.length + " of " + count + " digits");
      };
      const press = async function (digit) {
        if (resting || typed.length >= count) return;
        typed += digit;
        show();
        if (typed.length < count) return;
        resting = true;
        await on(typed);
        typed = "";
        resting = false;
        if (boxes.isConnected) show();
      };
      const back = function () { if (!resting) { typed = typed.slice(0, -1); show(); } };
      const key = function (text, more) { return el("button.k-key", Object.assign({ type: "button" }, more), text); };
      const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(function (digit) { return key(digit, { onclick: function () { press(digit); } }); });
      const node = el("div.k-pad", boxes, el("div.k-pad__keys", keys, corner ? key(corner.say, { class: "k-key--word", onclick: corner.open }) : el("span"), key("0", { onclick: function () { press("0"); } }), key("Delete", { class: "k-key--word", onclick: back })));
      node.onKey = function (event) {
        if (/^\d$/.test(event.key)) { press(event.key); return true; }
        if (event.key === "Backspace") { back(); return true; }
        return false;
      };
      show();
      return node;
    }

    let padNow = null;

    function drawPick(note, first) {
      padNow = pad(4, null, async function (digits) {
        if (!first) { drawPick(null, digits); return; }
        if (digits !== first) { drawPick("They aren’t the same. Start over."); return; }
        await setDigits(digits);
        openConsole();
      });
      coverPage("lock", [el("h1", { tabindex: "-1" }, first ? "Once more" : "Pick four digits for this phone"), el("p", { role: note ? "alert" : null }, note || "They cover this screen when a customer has held the phone."), padNow]);
    }

    function drawLock(note) {
      const hand = session.get(HAND);
      const name = me ? firstName(me.staff.name) : "";
      const usable = core.mode === "demo" || lockOf();
      padNow = usable ? pad(core.mode === "demo" ? String(core.shop.demoPin).length : 4, hand ? { say: "Back to the tip", open: function () { session.set(HAND, Object.assign({}, session.get(HAND), { step: "ask" })); setStage("hand"); } } : null, async function (digits) {
        if (await isRight(digits)) { unlock(); return; }
        tries += 1;
        if (tries >= LOCK_TRIES) { away = false; tries = 0; await signOut(false); return; }
        drawLock("Not those. " + (LOCK_TRIES - tries === 1 ? "1 try" : (LOCK_TRIES - tries) + " tries") + " left.");
      }) : null;
      coverPage("lock", [
        el("h1", { tabindex: "-1" }, usable ? (name === "Owner" ? "" : name + ", ") + (name === "Owner" ? "Your" : "your") + " four digits" : "Sign in again to go on"),
        hand ? el("p", tipLeft(hand)) : null,
        note ? el("p.is-alert", { role: "alert" }, note) : core.mode === "demo" ? el("p", demoWord("They are " + core.shop.demoPin + ".")) : null,
        padNow,
        el("p.k-cover__foot", el("button.k-word", { type: "button", onclick: function () { signOut(false); } }, "Forgot them? Sign in again."))
      ]);
    }

    function tipLeft(hand) {
      const who = hand.name || "They";
      if (!given(hand.tipCents)) return "Nothing is charged yet.";
      if (!hand.tipCents) return who + " left no tip. Nothing is charged yet.";
      return who + " left " + (hand.percent ? (/^(8|11|18)/.test(String(hand.percent)) ? "an " : "a ") + hand.percent + "% tip" : "a " + core.moneyExact(hand.tipCents) + " tip") + ". Nothing is charged yet.";
    }

    function unlock() {
      const hand = session.get(HAND);
      tries = 0;
      session.set(HAND, null);
      lastTouch = Date.now();
      if (!hand) { setStage("open"); showRoute({ isNew: true }); return; }
      if (given(hand.tipCents)) setTip(hand.bookingId, { cents: hand.tipCents, percent: hand.percent || null, by: hand.name });
      stage = "open";
      place.setAttribute("data-stage", "open");
      setStage("open");
      if (!root.history.state || !root.history.state.k) {
        // This visit's checkout and nothing else first. The day is one more tap away.
        const route = { name: "checkout", id: hand.bookingId, k: (nextKey += 1), under: firstWord(), hand: null };
        root.history.replaceState({ k: route.k, under: route.under }, "", hashOf(route));
        current = route;
        showRoute({ isNew: true });
      } else go("checkout", hand.bookingId, { replace: true });
    }

    function lockNow() {
      if (stage !== "open" || !me || me.role === "station" || !(core.mode === "demo" || lockOf())) return;
      setStage("lock");
    }

    // ----------------------------------------------------------- the tip, asked on this phone

    const TIP = prefix + "console:tip:";

    function setTip(bookingId, tip) {
      session.set(TIP + bookingId, tip);
    }

    function tipOf(bookingId) {
      return session.get(TIP + bookingId);
    }

    /* From here the customer holds the phone. What they may see is copied out first: nothing else of the shop is
       on the page, or can be reached from it. */
    function handOver(what) {
      session.set(HAND, Object.assign({ step: "ask" }, what));
      root.history.pushState({ hand: true }, "", "#/tip");
      setStage("hand");
    }

    function drawHand() {
      const hand = session.get(HAND);
      if (!hand) { setStage("lock"); return; }
      const staff = hand.staff;
      const choose = function (tipCents, percent) {
        session.set(HAND, Object.assign({}, hand, { step: "thanks", tipCents: tipCents, percent: percent || null }));
        drawHand();
      };
      if (hand.step === "thanks") {
        coverPage("tip", [el("h1", { tabindex: "-1" }, "Thanks. Hand the phone back" + (staff ? " to " + staff : "") + "."),
          el("p", hand.tipCents ? core.moneyExact(hand.tipCents) + " tip. Nothing is charged yet." : "No tip. Nothing is charged yet."),
          el("div.k-tips", el("button.k-tip.k-tip--short", { type: "button", onclick: function () { setStage("lock"); } }, staff ? "I’m " + staff : "I work here"),
            el("button.k-tip.k-tip--short", { type: "button", onclick: function () { session.set(HAND, Object.assign({}, hand, { step: "ask" })); drawHand(); } }, "Change the tip"))]);
        return;
      }
      if (hand.step === "other") {
        const input = el("input.k-digits", { id: "k-tip", type: "text", inputmode: "decimal", autocomplete: "off", maxlength: 9, "data-first": true, "aria-describedby": "k-tip-error" });
        const problem = el("p.k-box__error", { id: "k-tip-error", role: "alert", hidden: true });
        coverPage("tip", [el("h1", { tabindex: "-1" }, "How much?"), el("form", { novalidate: true, onsubmit: function (event) {
          event.preventDefault();
          const cents = centsOf(input.value);
          const most = hand.mostCents;
          const wrong = cents === null || cents < 0 ? "Type an amount, like 5.00." : cents > most ? "The most here is " + core.moneyExact(most) + "." : null;
          if (wrong) { problem.textContent = wrong; problem.hidden = false; input.focus(); return; }
          choose(cents, null);
        } }, el("div.k-cover__box", el("label", { for: "k-tip" }, "Tip"), input, problem), el("div.k-tips", el("button.k-tip.k-tip--short", { type: "submit" }, "Add this tip"),
          el("button.k-tip.k-tip--short", { type: "button", onclick: function () { session.set(HAND, Object.assign({}, hand, { step: "ask" })); drawHand(); } }, "Go back")))]);
        return;
      }
      coverPage("tip", [
        el("h1", { tabindex: "-1" }, staff ? "Add a tip for " + staff + "?" : "Add a tip?"),
        el("p", sentence("Your visit is " + core.moneyExact(hand.billCents) + ". " + core.moneyExact(hand.dueCents) + " is left to pay.")),
        el("div.k-tips", hand.tips.map(function (tip) {
          return el("button.k-tip", { type: "button", onclick: function () { choose(tip.cents, tip.percent); } }, el("b", tip.percent + "%"), el("span", core.moneyExact(tip.cents)));
        }), el("button.k-tip.k-tip--short", { type: "button", onclick: function () { session.set(HAND, Object.assign({}, hand, { step: "other" })); drawHand(); } }, "Other amount"),
        el("button.k-tip.k-tip--short", { type: "button", onclick: function () { choose(0, null); } }, "No tip")),
        hand.goesTo ? el("p", hand.goesTo) : null,
        el("p.k-soft", "Then hand the phone back. Nothing is charged until " + (staff || "the shop") + " confirms.")
      ]);
    }

    // ----------------------------------------------------------- hands, keys and the clock

    function savePrefs() {
      local.set(prefix + "console", prefs);
    }

    let wake = null;

    async function stayAwake() {
      if (!prefs.awake || !root.navigator.wakeLock || doc.visibilityState !== "visible") {
        if (wake) { wake.release().catch(function () {}); wake = null; }
        return;
      }
      try { wake = await root.navigator.wakeLock.request("screen"); } catch (err) { wake = null; }
    }

    function setPref(name, value) {
      prefs[name] = value;
      savePrefs();
      if (name === "dim") paint();
      if (name === "awake") stayAwake();
    }

    function touched() {
      lastTouch = Date.now();
    }

    function onKey(event) {
      touched();
      if (stage === "lock" || stage === "digits") { if (padNow && padNow.onKey(event)) event.preventDefault(); return; }
      if (stage !== "open" || !prefs.keys || event.ctrlKey || event.metaKey || event.altKey || layers.length) return;
      const target = event.target;
      const isTyping = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (event.key === "Escape") {
        if (isTyping) target.blur(); else if (current && !myWords().some(function (word) { return word.name === current.name; })) root.history.back();
        return;
      }
      if (isTyping) return;
      if (event.key === "/" && me.role !== "station") {
        const input = frame.header.querySelector("input");
        event.preventDefault();
        if (input) input.focus(); else go("clients");
      } else if (event.key === "n" || event.key === "N") {
        const spec = panes.left.spec || panes.main.spec;
        if (spec && spec.next) { event.preventDefault(); spec.next(); }
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const host = panes.left.at ? panes.left.body : panes.main.body;
        const rows = Array.from(host.querySelectorAll("[data-row] button.k-row__hit, [data-row] a.k-row__hit"));
        if (!rows.length) return;
        const now = rows.findIndex(function (row) { return row === doc.activeElement; });
        const chosen = rows.findIndex(function (row) { return row.getAttribute("aria-current") === "true"; });
        const from = now >= 0 ? now : chosen;
        const next = rows[Math.max(0, Math.min(rows.length - 1, from + (event.key === "ArrowDown" ? 1 : -1)))];
        event.preventDefault();
        next.focus();
      }
    }

    function searchBox() {
      const id = "k-top-search";
      const input = el("input", { id: id, type: "search", placeholder: size.cols === 2 ? "Search" : "Name, phone, plate or code", autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
      // A code of the shop is sixteen letters and digits: that is for the scanner's screen and not for the book of clients.
      return el("form.k-top__search", { role: "search", onsubmit: function (event) {
        event.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = "";
        const plain = text.replace(/[\s-]/g, "");
        if (/^[A-Z0-9]{16,20}$/i.test(plain) && /\d/.test(plain) && screens.has("code")) go("code", null, { hand: { code: text } }); else go("clients", null, { hand: { q: text } });
      } }, el("label.k-hide", { for: id }, "Name, phone, plate or code"), input, el("kbd", { "aria-hidden": "true" }, "/"));
    }

    function sessionEnds() {
      return Number(prefs.until) || null;
    }

    let lastLoad = 0;
    let lastDate = null;

    /* Four times a minute, and only while somebody can see the page. */
    function tick() {
      const quiet = Date.now() - lastTouch;
      if (stage !== "open") return;
      if (prefs.keep && core.mode === "live" && quiet > LOCK_AFTER && lockOf()) { lockNow(); return; }
      if (doc.visibilityState === "hidden") return;
      const date = core.time.today();
      if (lastDate && lastDate !== date) { answers.clear(); reload(); drawHeader.key = null; drawHeader(); }
      lastDate = date;
      if (!folded && size.cols === 3 && quiet > FOLD_AFTER) { folded = true; sideKey = null; drawSide(panes.main.at ? panes.main : null); }
      // "in 16 minutes" becomes "in 15 minutes".
      [panes.left, panes.main].forEach(function (pane) { if (pane.at && pane.data && pane.def.clock) pane.draw(); });
      if (core.mode !== "live") return;
      const every = Math.min.apply(null, [panes.left, panes.main].filter(function (pane) { return pane.at; }).map(function (pane) { return pane.def.every || 30 * SECOND; }));
      if (Date.now() - lastLoad >= every - 500) { lastLoad = Date.now(); reload(false, { elsewhere: true }); }
    }

    function onChange(what) {
      if (stage !== "open") return;
      // The core says it for our own changes too, and this tab has asked again after those already.
      root.clearTimeout(onChange.timer);
      onChange.timer = root.setTimeout(function () { reload(false, { elsewhere: !!(what && what.elsewhere) }); }, 250);
    }

    function resized() {
      const before = size.cols;
      if (!measure()) return;
      drawHeader();
      if (stage !== "open") return;
      if (before !== size.cols) { panes.main.beside = null; showRoute({ y: doc.scrollingElement.scrollTop }); return; }
      if (!isPinned() || !frame.foot.contains(doc.activeElement)) placeFoot();
      slab.key = null;
      showSlab();
      [panes.left, panes.main].forEach(function (pane) { if (pane.at) pane.draw(true); });
    }

    function listen() {
      ["pointerdown", "touchstart", "wheel"].forEach(function (name) { place.addEventListener(name, touched, { passive: true }); });
      place.addEventListener("pointerdown", function () { pressed = true; }, { passive: true });
      ["pointerup", "pointercancel"].forEach(function (name) { root.addEventListener(name, function () { pressed = false; }, { passive: true }); });
      root.addEventListener("keydown", onKey);
      root.addEventListener("popstate", onPop);
      root.addEventListener("resize", resized);
      // Bigger text in the browser's settings changes the page without a resize event.
      if (typeof root.ResizeObserver === "function") new root.ResizeObserver(resized).observe(probe);
      root.addEventListener("offline", function () { if (core.mode === "live") lost(); });
      root.addEventListener("online", function () { if (offlineSince !== null) askStaff("me", {}); });
      doc.addEventListener("visibilitychange", function () {
        stayAwake();
        if (doc.visibilityState === "visible" && stage === "open") { tick(); reload(false, { elsewhere: true }); }
      });
      ["booking", "order", "line", "stock"].forEach(function (name) { core.on(name, onChange); });
      core.on("catalog", function (what) { thePlan = plan(core.shop); drawHeader(); onChange(what); });
      core.on("account", function () {
        // Signed out in another tab, or by the core.
        if (me && !core.staff.signedIn()) { if (!away && stage !== "signin") away = true; signedOut(); }
      });
      root.setInterval(tick, 15 * SECOND);
    }

    // ----------------------------------------------------------- what a screen can use

    Object.assign(app, {
      core: core, ask: ask, askStaff: askStaff, go: go, back: goBack, slip: function (spec) { return slip(this, spec); }, sheet: function (spec) { return sheet(this, spec); },
      minutes: function (spec) { return askMinutes(this, spec); }, said: said, act: act, print: print, reload: reload, setSlab: setSlab,
      money: function (cents) { return core.money(cents); }, exact: function (cents) { return core.moneyExact(cents); },
      now: function () { return core.time.now(); }, today: function () { return core.time.today(); }, label: function (ms, style) { return core.time.label(ms, style); },
      first: firstName, last: lastName, plural: plural, cents: centsOf,
      handOver: handOver, tip: tipOf, setTip: setTip, lock: lockNow, signOut: signOut, setPref: setPref, prefs: prefs,
      changeDigits: function () { setStage("digits"); }, hasLock: function () { return core.mode !== "demo" && canLock(); },
      /* This tablet is a station now: the session belongs to it and no longer to the person who set it up. */
      station: async function (expiresAt) { setPref("until", expiresAt || null); hands.clear(); answers.clear(); keeps.clear(); current = null; root.history.replaceState(null, "", root.location.pathname + root.location.search); await signedIn(); }
    });
    Object.defineProperties(app, {
      shop: { get: function () { return core.shop; } }, me: { get: function () { return me; } }, plan: { get: function () { return thePlan; } },
      isOwner: { get: function () { return !!me && me.role === "owner"; } }, isOffline: { get: isOffline },
      wide: { get: function () { return size.cols > 1; } }, cols: { get: function () { return size.cols; } }, size: { get: function () { return size.name; } },
      /* The visit that is open: in the address, or beside the list on a desktop. */
      openId: { get: function () { return !current ? null : given(current.id) ? current.id : panes.left.at && panes.left.at.name === current.name && panes.main.at ? panes.main.at.id : null; } },
      current: { get: function () { return current; } }
    });

    /* A showcase opens the shop's side of a demo with ?demo=in: nobody has to type a PIN that stands on the page anyway.
       A real shop has no PIN, and the core refuses one there. */
    function opensItself() {
      return core.mode === "demo" && new root.URLSearchParams(root.location.search).get("demo") === "in";
    }

    async function begin() {
      buildShell();
      place.insertBefore(cover, frame.cols);
      buildSlab();
      measure();
      paint();
      listen();
      place.setAttribute("data-stage", "opening");
      frame.header.hidden = frame.menu.hidden = frame.words.hidden = true;
      if (core.ready) await core.ready;
      thePlan = plan(core.shop);
      drawStrip();
      stayAwake();
      if (!core.staff.signedIn()) {
        if (opensItself() && (await askStaff("pin", { pin: core.shop.demoPin })).ok) { await signedIn(); return; }
        setStage("signin");
        return;
      }
      const got = await askStaff("me", {});
      if (got.ok) { me = { staff: got.staff, role: got.role, can: got.can }; openConsole(); return; }
      if (got.error.noAnswer) {
        // Signed in, and no connection to ask who. Nothing can be shown yet, so say so and keep trying.
        coverPage("signin", [el("h1", { tabindex: "-1" }, "No connection"), el("p", "The console opens by itself when the connection is back.")]);
        cover.hidden = false;
        while (true) {
          await wait(5 * SECOND);
          const again = await core.staff("me", {});
          if (again.ok || !again.error.noAnswer) break;
        }
        offlineSince = null;
        if (core.staff.signedIn()) { signedIn(); return; }
      }
      setStage("signin");
    }

    app.begin = begin;
    return app;
  }

  // ---------------------------------------------------------------------
  // 7. Starting
  // ---------------------------------------------------------------------

  function start(place, core) {
    const made = makeApp(core || root.Core.init(root.SHOP), place);
    CoreConsole.app = made;
    return made.begin();
  }

  function linkStyle() {
    const href = folder() + "console.css";
    if (Array.from(root.document.styleSheets).some(function (sheet_) { return sheet_.href === href; }) || root.document.querySelector("link[href$='console/console.css']")) return Promise.resolve();
    return new Promise(function (resolve) {
      const link = el("link", { rel: "stylesheet" });
      link.href = href;
      link.onload = link.onerror = resolve;
      root.document.head.appendChild(link);
    });
  }

  async function boot() {
    const place = root.document.getElementById("console");
    if (!place || CoreConsole.app) return;
    await linkStyle();
    try {
      await start(place);
    } catch (err) {
      root.console.error(err);
      clear(place).appendChild(el("p", { role: "alert", style: "padding:1rem" }, "The console could not start. " + (root.SHOP && root.SHOP.phoneLabel ? "To reach the shop, call " + root.SHOP.phoneLabel + "." : "Load the page again.")));
    }
  }

  // ---------------------------------------------------------------------
  // 8. The screens in this file: Today, Needs you, Visit, Checkout, This phone.
  //    They use nothing but what every other file can use too: `at` and `at.ui`
  // ---------------------------------------------------------------------

  /* "2:30 PM", or "2:30" in a list where everything is in the afternoon. */
  function clockWords(at, ms, short) {
    const text = at.label(ms, "time");
    return short ? text.replace(/\s?PM$/i, "") : text;
  }

  function isAfternoon(at, times) {
    return times.every(function (ms) { return at.core.time.parts(ms).minutes >= 12 * 60; });
  }

  function minutesOf(row) {
    return Math.round((row.end - row.start) / MINUTE);
  }

  function longWords(minutes) {
    if (minutes < 90) return minutes + " min";
    const hours = Math.floor(minutes / 60);
    return plural(hours, "hour") + (minutes % 60 ? " " + (minutes % 60) + " min" : "");
  }

  function carWords(car, isShort) {
    if (!car) return "";
    const name = isShort ? [car.color, car.model || car.make] : [car.year, car.make, car.model];
    return [name.filter(Boolean).join(" "), isShort ? null : car.color ? lower(car.color) : null, isShort ? null : car.plate].filter(Boolean).join(", ");
  }

  function placeWords(address) {
    return address ? [address.line1, address.line2, address.city].filter(Boolean).join(", ") : "";
  }

  /* What a visit is, in one line. */
  function whatWords(at, row, isShort) {
    const names = list(row.services).length ? row.services : list(row.lines).map(function (line) { return line.name; });
    const kind = visitKind(at.shop, row);
    const first = names.join(", ");
    if (kind === "table") return plural(row.partySize || 1, "person", "people") + (row.resourceName ? ". " + row.resourceName : "");
    if (kind === "session") return first + ". " + plural(placesOf(row), "place");
    if (kind === "day") return first + (list(row.lines)[0] && row.lines[0].qty > 1 ? ", " + row.lines[0].qty : "");
    if (kind === "days") return first + (isShort ? "" : ". Until " + at.label(row.end, "day"));
    // "Massage, 60 minutes" has said it already.
    return /\d+ ?(min|hour|hr)/i.test(first) ? first : first + ". " + longWords(minutesOf(row));
  }

  function isVehicleJob(row) {
    return !!(row.vehicle && (row.vehicle.model || row.vehicle.make));
  }

  /* One line about the money of a visit: what is due, in bold, and what it is of. */
  function moneyWords(at, row) {
    if (row.dueCents > 0) {
      const rest = [];
      if (row.dueCents !== row.totalCents) rest.push("of " + at.money(row.totalCents) + ".");
      if (row.paidCents > 0) rest.push(at.money(row.paidCents) + " paid.");
      if (row.heldCents > 0) rest.push(at.money(row.heldCents) + " held on the card.");
      return [at.exact(row.dueCents) + " due", rest.join(" ")];
    }
    if (row.heldCents > 0) return ["Nothing due", at.money(row.heldCents) + " held on the card."];
    if (row.paidCents > 0) return ["Nothing due", "Paid" + (row.source === "site" && row.status === "confirmed" ? " on the site." : ".")];
    return ["Nothing due", ""];
  }

  function untilWords(at, row) {
    const now = at.now();
    const minutes = Math.round((row.start - now) / MINUTE);
    if (row.status === "arrived") return row.arrivedAt ? "Here since " + at.label(row.arrivedAt, "time") : "Here now";
    if (row.status === "done") return "Finished";
    if (row.status === "no_show") return "Didn’t show up";
    if (row.status === "cancelled") return "Canceled";
    if (at.core.time.today() !== at.core.time.parts(row.start).date) return at.label(row.start, "day") + ", " + at.label(row.start, "time");
    if (minutes < 0) return firstName(row.name) + " was due " + (minutes > -60 ? plural(-minutes, "minute") + " ago" : "at " + at.label(row.start, "time"));
    return "Next at " + at.label(row.start, "time") + (minutes === 0 ? ", now" : minutes < 60 ? ", in " + plural(minutes, "minute") : "");
  }

  // ---------------------------------------------------------- steps of a visit, for the slab

  function doStatus(at, id, status) {
    return at.ask("booking.status", { id: id, status: status });
  }

  /* From done, back is through confirmed: the core has no other way there. */
  async function undoFinish(at, row) {
    const back = await doStatus(at, row.id, "confirmed");
    return back.ok && row.status === "arrived" ? doStatus(at, row.id, "arrived") : back;
  }

  /* The slab for one visit. told: what the customer has been told already. */
  function visitSlab(at, row, told) {
    const now = step(at.shop, row, { told: told, money: function (cents) { return at.exact(cents); } });
    const who = firstName(row.name);
    if (!now) return { say: "Book " + who + " again", go: ["book", null, { hand: againHand(row) }] };
    const spec = { say: now.say, doing: now.doing };
    if (now.step === "pay") spec.go = ["checkout", row.id];
    else if (now.step === "again") spec.go = ["book", null, { hand: againHand(row) }];
    else if (now.step === "arrive") {
      spec.do = async function () {
        const got = await doStatus(at, row.id, "arrived");
        if (got.ok) at.said(who + " is checked in.", { word: "Undo", do: function () { return doStatus(at, row.id, "confirmed"); } });
        return got;
      };
    } else if (now.step === "finish") {
      spec.do = async function () {
        const got = await doStatus(at, row.id, "done");
        if (got.ok) at.said(who + " is finished.", { word: "Undo", do: function () { return undoFinish(at, row); } });
        return got;
      };
    } else {
      const what = now.step === "way" ? "on_the_way" : "ready";
      spec.do = async function () {
        const got = await at.ask("booking.say", { id: row.id, what: what });
        if (!got.ok) return got;
        const by = got.message && got.message.channel === "sms" ? "text" : "email";
        at.said(who + " gets the " + by + " in 20 seconds.", what === "ready" && row.status === "arrived" ? { word: "Stop it", do: function () { return undoFinish(at, row); } } : null);
        return got;
      };
    }
    return spec;
  }

  function againHand(row) {
    return { clientId: row.clientId, name: row.name, lines: list(row.lines).map(function (line) { return { id: line.id, qty: line.qty }; }), resourceId: row.resourceId, again: true };
  }

  /* What the messages say the customer has been told, so that the slab does not say it twice. */
  function toldOf(got) {
    return list(got && got.messages).filter(function (message) { return message.status !== "dropped"; })
      .map(function (message) { return { booking_on_the_way: "on_the_way", booking_ready: "ready" }[message.template]; }).filter(Boolean);
  }

  /* The rows behind `Other` on Today, on a visit and at a stop. got: the answer of admin.booking.get. */
  function visitOther(at, got) {
    const row = rowOf(got);
    const who = firstName(row.name);
    const open = ["confirmed", "arrived"].includes(row.status);
    const now = at.now();
    const isToday = at.core.time.parts(row.start).date === at.today();
    const out = got.outcomes || {};
    const paidSince = list(got.payments).some(function (payment) { return payment.status === "succeeded" && payment.kind !== "deposit" && payment.kind !== "card_setup" && row.arrivedAt && payment.settledAt >= row.arrivedAt; });
    const noShow = out.noShow && row.status === "confirmed" && now >= row.start + SOON
      ? { say: "Didn’t show up", note: out.noShow.feeCents ? "The fee is " + at.exact(out.noShow.feeCents) + ". You can also charge nothing." : "No fee.", open: function () { noShowSlip(at, got); } } : null;
    const place = row.address ? "https://maps.google.com/?q=" + encodeURIComponent([row.address.line1, row.address.city, row.address.region, row.address.postal].filter(Boolean).join(", ")) : null;
    return [
      row.status === "arrived" && !paidSince ? { say: "Undo check-in", do: function () { return doStatus(at, row.id, "confirmed"); }, key: "undo" } : null,
      row.status === "done" && isToday ? { say: "Not finished yet", note: who + " goes back to checked in.", do: function () { return undoFinish(at, Object.assign({}, row, { status: "arrived" })); } } : null,
      noShow,
      place && open ? { say: "Directions", note: placeWords(row.address), href: place } : null,
      row.status === "confirmed" && isToday ? { say: "Running late", note: who + " gets a message with the minutes.", open: async function () {
        const minutes = await at.minutes({ head: "How many minutes late?", minutes: [5, 10, 15, 20, 30] });
        if (!minutes) return;
        const got_ = await at.ask("booking.say", { id: row.id, what: "late", minutes: minutes });
        at.said(got_.ok ? who + " gets a message: " + minutes + " minutes late." : got_.error.message, { alert: !got_.ok });
      } } : null,
      open && row.status === "confirmed" ? { say: "Move", go: ["move", row.id] } : null,
      open ? { say: "Change what they’re having", go: ["change", row.id] } : null,
      // With nothing due there is no Check out button, and a table that cost nothing to book still has a dinner to pay.
      open && !(row.dueCents > 0) ? { say: "Add to the bill", note: "What they had, or an amount you type.", go: ["checkout", row.id] } : null,
      open ? { say: "Fix a detail", note: [row.address ? "Address" : null, row.vehicle ? "Vehicle" : null, "Name", "phone", "email", "note"].filter(Boolean).map(lowerLater).join(", "), go: ["fix", row.id] } : null,
      { say: "Book the same time again", go: ["repeat", row.id] },
      row.heldCents > 0 ? { say: "Let go of the hold", note: at.exact(row.heldCents) + " on the card. Nothing is charged.", open: function () { releaseSlip(at, row); } } : null,
      row.phone ? { say: "Call", note: row.phone, href: "tel:" + String(row.phone).replace(/[^\d+]/g, "") } : null,
      out.cancelByClient ? { say: who + " cancels", note: outcomeWords(at, out.cancelByClient), open: function () { cancelSlip(at, got, "client"); } } : null,
      out.cancelByShop ? { say: "We cancel", note: outcomeWords(at, out.cancelByShop), open: function () { cancelSlip(at, got, "shop"); } } : null
    ].filter(Boolean);
  }

  /* The core's sentence speaks to the customer. This one speaks to the shop. */
  function outcomeWords(at, outcome) {
    const kept = outcome.feeCents - outcome.chargeCents;
    const back = outcome.refundCents + (outcome.returnGiftCents || 0);
    return [kept > 0 ? "The shop keeps " + at.exact(kept) + "." : null, outcome.chargeCents ? at.exact(outcome.chargeCents) + " is charged to the card." : null, outcome.feeCents ? null : "No fee.", back ? at.exact(back) + " goes back." : null].filter(Boolean).join(" ");
  }

  function upperFirst(text) {
    return upper(text || "");
  }

  /* booking.get has the visit in the public shape. The rest of the console works with a row of Today. */
  function rowOf(got) {
    const b = got.booking;
    const held = list(got.payments).filter(function (payment) { return payment.mode === "hold" && payment.status === "authorized"; });
    const arrived = list(got.timeline).filter(function (one) { return one.kind === "arrived"; }).pop();
    return {
      id: b.id, ref: b.ref, status: b.status, mode: b.mode, start: b.start, end: b.end, resourceId: b.resourceId, resourceName: b.resourceName, clientId: b.clientId,
      name: (b.contact && b.contact.name) || (got.client && got.client.name) || "", phone: b.contact && b.contact.phone, email: b.contact && b.contact.email,
      lines: b.lines, services: list(b.lines).map(function (line) { return line.name; }), partySize: b.partySize, vehicle: b.vehicle, address: b.address, note: b.note, source: b.source,
      totalCents: b.paid + b.due, paidCents: b.paid, dueCents: b.due, heldCents: held.reduce(function (sum, payment) { return sum + payment.amountCents - (payment.capturedCents || 0); }, 0),
      arrivedAt: b.status === "arrived" && arrived ? arrived.at : null, held: held
    };
  }

  async function openVisitOther(at, id) {
    const got = await at.ask("booking.get", { id: id });
    if (!got.ok) { at.said(got.error.message, { alert: true }); return []; }
    return visitOther(at, got);
  }

  // ---------------------------------------------------------- Today

  async function loadToday(at) {
    const date = at.today();
    const [today, calendar] = await Promise.all([at.ask("today", {}), at.ask("calendar", { from: date, to: date })]);
    if (!today.ok) return today;
    const out = { ok: true, today: today, calendar: calendar.ok ? calendar : null, told: {}, ahead: null };
    // A van that is on its way and a car that is ready look the same in the list. The messages know.
    const look = top(today, shownPerson(at, calendar), at.now()).ids.map(function (id) { return today.bookings.find(function (row) { return row.id === id; }); })
      .filter(function (row) { const words = STEPS[visitKind(at.shop, row)]; return (words.way && row.status === "confirmed") || (words.ready && row.status === "arrived"); });
    for (const row of look) {
      const got = await at.ask("booking.get", { id: row.id });
      if (got.ok) out.told[row.id] = toldOf(got);
    }
    if (!today.bookings.some(function (row) { return row.status === "confirmed" || row.status === "arrived"; })) {
      const ahead = await at.ask("calendar", { from: at.core.time.addDays(date, 1), to: at.core.time.addDays(date, 14) });
      if (ahead.ok) out.ahead = ahead;
    }
    return out;
  }

  /* Whose day is shown: the one that was tapped, or the person's own chair, or everybody. */
  function shownPerson(at, calendar) {
    const people = list(calendar && calendar.resources);
    const wanted = at.prefs.person === "all" ? null : at.prefs.person || (at.me && at.me.staff.resourceId) || null;
    return people.some(function (one) { return one.id === wanted; }) ? wanted : null;
  }

  function drawToday(at, data) {
    const ui = at.ui;
    const el_ = ui.el;
    const now = at.now();
    const today = data.today;
    const person = shownPerson(at, data.calendar);
    const mine = today.bookings.filter(function (row) { return !person || row.resourceId === person; });
    const up = top(today, person, now);
    if (!up.ids.includes(at.keep.chosen)) at.keep.chosen = null;
    const chosen = at.keep.chosen || up.chosen;
    const find = function (id) { return today.bookings.find(function (row) { return row.id === id; }); };
    const first = chosen ? find(chosen) : null;
    const wide = at.wide;
    const date = today.date;
    const over = mine.filter(function (row) { return ["done", "no_show"].includes(row.status); });
    const listed = mine.filter(function (row) { return !over.includes(row) && (wide || !up.ids.includes(row.id)); });
    const gaps = data.calendar ? openings(data.calendar, date, now, shortest(at)).filter(function (gap) { return !person || gap.resourceId === person; }) : [];
    const many = !person && list(data.calendar && data.calendar.resources).length > 1;
    const body = [];

    if (wide) body.push(el_("h1.k-day", { tabindex: "-1" }, longDate(at)));
    else body.push(up.ids.length ? el_("h1.k-hide", { tabindex: "-1" }, "Today") : null);

    if (!wide) {
      if (up.ids.length) body.push(el_("div", { "data-block": true, class: "k-now" + (up.ids.length > 1 ? " is-two" : "") }, up.ids.map(function (id) { return nextBlock(at, find(id), id === chosen, up.ids.length > 1, many); })));
      else body.push(nobody(at, data, mine));
      body.push(ui.slabSpot());
    }

    if (today.alerts.length) body.push(needsLine(at, today.alerts, wide));
    body.push(personWords(at, data.calendar, person));

    const items = listed.map(function (row) { return { at: row.start, row: row }; }).concat(gaps.map(function (gap) { return { at: gap.start, gap: gap }; }));
    if (wide) over.forEach(function (row) { items.push({ at: row.start, row: row }); });
    items.sort(function (a, b) { return a.at - b.at || (a.gap ? 1 : 0) - (b.gap ? 1 : 0); });
    const short = !!items.length && isAfternoon(at, items.map(function (one) { return one.at; }));
    const lines = [];
    let isMarked = !wide;
    items.forEach(function (one) {
      if (!isMarked && one.at > now) { lines.push(el_("li.k-nowline", clockWords(at, now) + " now")); isMarked = true; }
      lines.push(ui.row(one.row ? dayRow(at, one.row, short, many) : gapRow(at, one.gap, short, many, now)));
    });
    if (!isMarked && items.length) lines.push(el_("li.k-nowline", clockWords(at, now) + " now"));
    if (lines.length) body.push(el_("h2.k-hide", wide ? "The day" : "Later today"), ui.rows(lines, { class: short ? "is-short" : null }));

    const ready = prep(at.shop, mine, today.orders);
    if (ready.length) body.push(ui.rows([{ key: "prep", name: "To prepare today", note: ready.map(function (one) { return one.amount + (one.unit ? " " + one.unit : "") + " " + one.name; }).join(", ") }]));

    if (over.length && !wide) {
      const count = over.filter(function (row) { return row.status === "done"; }).length;
      body.push(ui.rows([ui.fold({
        key: "done", soft: true, name: doneWords(at, count, today.totals),
        body: function () { return ui.rows(over.map(function (row) { return dayRow(at, row, isAfternoon(at, over.map(function (one) { return one.start; })), many); })); }
      })]));
    } else if (wide && over.length) body.push(ui.soft(doneWords(at, over.filter(function (row) { return row.status === "done"; }).length, today.totals)));

    return {
      title: "Today",
      class: "k-page--today",
      body: body,
      next: up.chosen ? function () { at.keep.chosen = null; at.go("visit", up.chosen); } : null,
      none: el_("div", nobody(at, data, mine)),
      slab: first ? Object.assign(visitSlab(at, first, data.told[first.id]), { other: function () { return openVisitOther(at, first.id); }, otherHead: null }, besideOf(at, first))
        : servicesOf(at.shop).length ? { say: "Add a booking", go: ["book"] } : null
    };
  }

  function lowerLater(word, i) { return i ? word.toLowerCase() : word; }

  /* On the day a stop has Directions beside the slab. Its own page has them under the address, and Other here. */
  function besideOf(at, row) {
    if (visitKind(at.shop, row) !== "van" || row.status !== "confirmed" || !row.address) return {};
    return { beside: { say: "Directions", href: "https://maps.google.com/?q=" + encodeURIComponent([row.address.line1, row.address.city, row.address.region, row.address.postal].filter(Boolean).join(", ")) } };
  }

  function doneWords(at, count, totals) {
    const taken = totals ? totals.takenCents + totals.tipsCents : 0;
    return count + " done today" + (totals ? ", " + at.money(taken) + " taken" : "");
  }

  function longDate(at) {
    const parts = at.core.time.parts(at.now());
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const bits = parts.date.split("-").map(Number);
    return days[new Date(Date.UTC(bits[0], bits[1] - 1, bits[2])).getUTCDay()] + ", " + months[bits[1] - 1] + " " + bits[2];
  }

  /* An opening is worth a row when the shortest thing on the list fits into it. */
  function shortest(at) {
    const minutes = servicesOf(at.shop).filter(function (one) { return (one.mode || "appointment") === "appointment" && one.minutes > 0; }).map(function (one) { return one.minutes; });
    return minutes.length ? Math.min.apply(null, minutes) : 1e9;
  }

  function nobody(at, data, mine) {
    const ui = at.ui;
    const ahead = data.ahead;
    const next = ahead ? list(ahead.bookings).filter(function (row) { return row.status === "confirmed"; }).sort(function (a, b) { return a.start - b.start; })[0] : null;
    const days = list(ahead && ahead.resources).reduce(function (all, one) { return all.concat(one.days); }, []);
    const isShut = data.calendar && !data.calendar.resources.some(function (one) { return one.days.some(function (day) { return list(day.open).length; }); });
    const said = [];
    if (!servicesOf(at.shop).length) said.push("This shop takes no bookings.");
    else if (mine.length) said.push("That’s everyone for today.");
    else if (isShut) {
      const opens = days.filter(function (day) { return list(day.open).length; }).map(function (day) { return day.open[0].start; }).sort(function (a, b) { return a - b; })[0];
      said.push("Closed today." + (opens ? " Next open " + at.label(opens, "day") + ", " + at.label(opens, "time") + "." : ""));
    } else said.push("Nobody booked today.");
    if (next) said.push("First on " + at.label(next.start, "day") + " is " + next.name + " at " + at.label(next.start, "time") + ".");
    return ui.el("div.k-now", ui.el(at.wide ? "p.k-empty" : "h1.k-empty", { tabindex: "-1" }, said.join(" ")));
  }

  function nextBlock(at, row, isChosen, isTwo, many) {
    const el_ = at.ui.el;
    const kind = visitKind(at.shop, row);
    const money = moneyWords(at, row);
    const pinned = list(row.notes).find(function (note) { return note.kind === "pinned"; });
    const isCar = isVehicleJob(row) && row.status === "arrived" && kind !== "van";
    const note = pinned ? "Your note: " + pinned.text : row.note ? "They wrote: " + row.note : null;
    // Never what the note says: the screen faces the customers. Only that there is something to read.
    const kinds = list(row.notes).map(function (one) { return one.kind; });
    const reads = kinds.includes("allergies") ? "Read the form first" : list(row.missingForms).length ? "A form is not filled in yet" : kinds.includes("preference") ? "Read the notes first" : null;
    const button = el_("button.k-person", {
      type: "button", "data-key": "top-" + row.id, "aria-pressed": isTwo ? String(isChosen) : null, class: isTwo && isChosen ? "is-chosen" : null,
      onclick: function () { if (isTwo && !isChosen) { at.keep.chosen = row.id; at.redraw(); } else at.go("visit", row.id); }
    },
    el_("span.k-person__when", untilWords(at, row) + (many && row.resourceName && !["table", "session", "day"].includes(kind) ? ". " + row.resourceName : "")),
    el_("span.k-person__name", { "data-fly": row.id, "data-top": true }, isCar ? upper(carWords(row.vehicle, true)) : row.name || "Walk-in"),
    kind === "van" && row.address ? el_("span.k-person__what", placeWords(row.address)) : null,
    el_("span.k-person__what", (isCar ? (row.name || "Walk-in") + ". " : "") + whatWords(at, row)),
    isVehicleJob(row) && !isCar ? el_("span.k-person__note", carWords(row.vehicle)) : null,
    reads ? el_("span.k-person__note.is-strong", reads) : null,
    note && !isTwo ? el_("span.k-person__note.is-cut", note) : null,
    el_("span.k-person__money", el_("b", money[0]), money[1] ? el_("span", " " + money[1]) : null));
    return button;
  }

  function dayRow(at, row, short, many) {
    const kind = visitKind(at.shop, row);
    const now = at.now();
    const isCar = isVehicleJob(row) && kind !== "van" && at.wide === false && row.status === "arrived";
    const isPast = row.status === "confirmed" && row.start < now;
    const state = row.status === "arrived" ? "Here now" : row.status === "no_show" ? "Didn’t show up" : row.status === "done" ? "Done" : isPast ? "Was due at " + at.label(row.start, "time") : null;
    const where = many && row.resourceName && !["table", "session", "day"].includes(kind) ? row.resourceName : null;
    const amount = row.status === "done" ? row.totalCents : row.dueCents;
    return {
      key: row.id, left: clockWords(at, row.start, short), name: at.ui.el("span", { "data-fly": row.id }, isCar ? carWords(row.vehicle, true) : row.name || "Walk-in"),
      note: [kind === "van" ? placeWords(row.address) : null, whatWords(at, row, true) + (where ? ". " + where : ""), row.status === "done" ? null : state].filter(Boolean),
      right: amount ? at.money(amount) : null, chosen: at.wide && at.openId === row.id, soft: row.status === "done" || row.status === "no_show",
      go: ["visit", row.id], class: row.status === "arrived" ? "is-here" : null
    };
  }

  function gapRow(at, gap, short, many, now) {
    const isNow = gap.start - now < 6 * MINUTE;
    return {
      key: "gap-" + gap.resourceId + "-" + (isNow ? "now" : gap.start), class: "is-gap", left: isNow ? "Now" : clockWords(at, gap.start, short),
      name: (many ? gap.name + " is open" : "Open") + (gap.minutes < 90 ? " for " + gap.minutes + (many ? " min" : " minutes") : " until " + clockWords(at, gap.end, short)), right: "Book",
      go: ["book", null, { hand: { date: at.core.time.parts(gap.start).date, start: gap.start, resourceId: gap.resourceId, walkIn: isNow } }]
    };
  }

  function personWords(at, calendar, person) {
    const people = list(calendar && calendar.resources).filter(function (one) { return !["table", "session", "day"].includes(one.kind); });
    if (people.length < 2 || people.length > 8) return null;
    const pick = function (id) { return function () { at.setPref("person", id); at.keep.chosen = null; at.again(true); }; };
    return at.ui.el("div.k-wordrow", { role: "group", "aria-label": "Whose day" }, [{ say: "Everyone", open: pick("all"), on: !person }].concat(people.map(function (one) { return { say: one.name, open: pick(one.id), on: person === one.id }; })).map(at.ui.word));
  }

  // ---------------------------------------------------------- Needs you

  function needsLine(at, alerts, wide) {
    const ui = at.ui;
    const say = plural(alerts.length, "thing") + (alerts.length === 1 ? " needs you" : " need you");
    if (wide) return ui.rows([{ key: "needs", alert: true, name: say, right: "Show", go: ["needs"], chosen: at.current && at.current.name === "needs" }]);
    return ui.rows([ui.fold({ key: "needs", alert: true, name: say, body: function () { return alertRows(at, alerts); } })]);
  }

  /* One sentence and one thing to do about it. The core orders them. */
  function alertRows(at, alerts) {
    const send = function (alert, what, done) {
      return async function () {
        const got = await at.ask("booking.send", { id: alert.bookingId, what: what });
        if (got.ok) at.said(got.sent ? done : got.text || "There is no email for them, so nothing was sent.", { alert: !got.sent });
        return got;
      };
    };
    const actions = {
      charge_failed: function (alert) { return alert.bookingId ? { say: "Send a pay link", doing: "Sending", do: send(alert, "pay", "The link is on its way.") } : { say: "Open it", go: ["order", alert.orderId] }; },
      dispute: function () { return { say: "Open in Stripe", href: "https://dashboard.stripe.com/disputes" }; },
      hold_lapsing: function (alert) { return { say: "Take it or let it go", go: ["checkout", alert.bookingId] }; },
      balance_due: function (alert) { return alert.bookingId ? { say: "Check out", go: ["checkout", alert.bookingId] } : { say: "Open it", go: ["order", alert.orderId] }; },
      form_missing: function (alert) { return { say: "Send it again", doing: "Sending", do: send(alert, "forms", "The form is on its way.") }; },
      wait: function () { return { say: "See who", go: ["waits"] }; },
      stock_low: function () { return { say: "Set the count", go: ["sold-out"] }; },
      message_failed: function (alert) { return at.isOwner ? { say: "See them", go: ["messages"] } : alert.bookingId ? { say: "Open the visit", go: ["visit", alert.bookingId] } : null; },
      message_held: function (alert) { return actions.message_failed(alert); }
    };
    return at.ui.el("ul.k-needs", alerts.map(function (alert, i) {
      const make = actions[alert.kind];
      const action = make ? make(alert) : null;
      return at.ui.el("li", { "data-row": "alert-" + alert.kind + "-" + (alert.bookingId || alert.orderId || alert.paymentId || i) },
        alert.bookingId && !["form_missing", "balance_due", "hold_lapsing"].includes(alert.kind) ? at.ui.p(alert.text) : at.ui.p(alert.text), action ? at.ui.button(action) : null);
    }));
  }

  // ---------------------------------------------------------- Visit

  const own = { screens: {} };

  own.screens.today = {
    place: "list", title: "Today", getting: "today", word: "today", clock: true, every: 30 * SECOND,
    load: loadToday, draw: drawToday,
    beside: function (at, data) {
      const up = top(data.today, shownPerson(at, data.calendar), at.now());
      return up.chosen ? { name: "visit", id: up.chosen } : null;
    },
    /* Somebody booked while this was open: say so in the line above the slab, and leave the page where it is. */
    news: function (at, old, data) {
      const known = new Set(old.today.bookings.map(function (row) { return row.id; }));
      const fresh = data.today.bookings.filter(function (row) { return !known.has(row.id) && row.status === "confirmed"; });
      if (!fresh.length || old.today.date !== data.today.date) return;
      at.said(fresh.length === 1 ? "1 new booking at " + at.label(fresh[0].start, "time") + "." : fresh.length + " new bookings.", { word: "Show", go: ["visit", fresh[0].id], ms: 12 * SECOND });
    }
  };

  own.screens.needs = {
    place: "main", under: "today", title: "Needs you", getting: "what needs you",
    load: async function (at) { const got = await at.ask("today", {}); return got.ok ? { ok: true, alerts: got.alerts } : got; },
    draw: function (at, data) {
      return { title: "Needs you", body: [at.ui.el("h1", { tabindex: "-1" }, "Needs you"), data.alerts.length ? alertRows(at, data.alerts) : at.ui.p("Nothing right now.")] };
    }
  };

  own.screens.visit = {
    place: "main", under: "any", title: "", getting: "the visit", clock: true,
    load: function (at) { return at.ask("booking.get", { id: at.id }); },
    draw: function (at, got) {
      const ui = at.ui;
      const el_ = ui.el;
      const row = rowOf(got);
      const b = got.booking;
      const kind = visitKind(at.shop, row);
      const who = firstName(row.name);
      const isOpen = ["confirmed", "arrived"].includes(row.status);
      const withWho = row.resourceName && kind !== "table" && kind !== "session" ? " with " + row.resourceName : "";
      const when = row.status === "confirmed" || row.status === "arrived" ? untilWords(at, row) : untilWords(at, row) + ". " + at.label(row.start, "day") + ", " + at.label(row.start, "time");
      const isCar = isVehicleJob(row) && row.status === "arrived" && kind !== "van";
      const read = readFirst(at, got);
      const slab_ = visitSlab(at, row, toldOf(got));
      const spec = Object.assign(slab_, {
        other: function () { return visitOther(at, got); },
        also: row.status === "confirmed" ? [{ say: "Move", go: ["move", row.id] }] : []
      });
      const fields = isOpen || row.status === "done" ? visitFields(at, b) : null;
      return {
        title: isCar ? carWords(row.vehicle, true) : row.name || "Walk-in",
        slab: spec,
        side: at.cols === 3 && got.client ? bookOf(at, got) : null,
        body: [
          el_("div", { "data-block": true, class: "k-visit" },
            el_("p.k-soft", when + withWho + "."),
            el_("h1.k-name", { tabindex: "-1" }, el_("span", { "data-fly": row.id, "data-top": true }, isCar ? upper(carWords(row.vehicle, true)) : row.name || "Walk-in")),
            el_("p.k-what", (isCar ? row.name + ". " : "") + whatWords(at, row))),
          ui.slabSpot(),
          read,
          row.address ? el_("div.k-section", el_("p.k-address", [row.address.line1, row.address.line2].filter(Boolean).join(", ")), ui.p([row.address.city, row.address.postal].filter(Boolean).join(", ")), row.address.note ? el_("p.is-strong", row.address.note) : null,
            ui.buttons([{ say: "Directions", href: "https://maps.google.com/?q=" + encodeURIComponent([row.address.line1, row.address.city, row.address.region, row.address.postal].filter(Boolean).join(", ")) }, row.phone ? { say: "Call " + who, href: "tel:" + String(row.phone).replace(/[^\d+]/g, "") } : null])) : null,
          isVehicleJob(row) && !isCar ? el_("p.k-section", carWords(row.vehicle)) : isCar && row.vehicle.plate ? el_("p.k-section", carWords(row.vehicle)) : null,
          answersOf(at, b),
          ui.head("The bill"),
          visitBill(at, got, row),
          b.quote && b.quote.policy && b.quote.policy.sentences && b.quote.policy.sentences.cancel && isOpen ? ui.soft(sourceWords(at, b) + " What they agreed to: \"" + b.quote.policy.sentences.cancel + "\"") : ui.soft(sourceWords(at, b)),
          formsOf(at, got, who),
          fields,
          isOpen ? sendAgain(at, got, who) : null,
          at.cols < 3 && got.client ? ui.rows([{ key: "book", name: possessive(who) + " book", note: got.client.counts.visits ? plural(got.client.counts.visits, "visit") : "First visit", right: "Open", go: ["client", got.client.id] }]) : null,
          got.timeline.length ? [ui.head("What happened"), el_("ul.k-story", got.timeline.map(function (one) { return el_("li", at.label(one.at, "day") + ", " + at.label(one.at, "time") + ". ", sentence(upperFirst(one.text)), one.by && one.by !== row.name ? ", " + one.by : "", "."); }))] : null
        ]
      };
    }
  };

  function possessive(name) {
    return name + (/s$/i.test(name) ? "’" : "’s");
  }

  /* What must be read before anybody is touched. It stands here and in the form, and never in a list or on Today:
     the counter screen faces the customers. */
  function readFirst(at, got) {
    const notes = list(got.client && got.client.notes);
    const words = { allergies: "Allergies: ", pinned: "", preference: "", summary: "" };
    const lines = notes.filter(function (note) { return note.kind !== "summary"; }).map(function (note) { return (words[note.kind] || "") + note.text; });
    const answers = got.booking.answers || {};
    questionsOf(at, got.booking).filter(function (question) { return question.type === "map" && answers[question.id]; }).forEach(function (question) { lines.push(mapWords(question, answers[question.id])); });
    if (got.booking.note) lines.push("They wrote: " + got.booking.note);
    list(got.forms).filter(function (form) { return !form.done; }).forEach(function (form) { lines.push(form.name + " is not filled in yet."); });
    return lines.length ? at.ui.first(lines, "Read before you start") : null;
  }

  function questionsOf(at, booking) {
    const ids = list(booking.lines).map(function (line) { return line.id; });
    return list(at.shop.services).filter(function (one) { return ids.includes(one.id); }).reduce(function (all, one) { return all.concat(list(one.questions)); }, []);
  }

  /* "Neck, firm. Feet, stay off." */
  function mapWords(question, answer) {
    const name = function (all, id) { const found = list(all).find(function (one) { return (one.id || one) === id; }); return found ? found.name || found.label || found : id; };
    if (!isObject(answer)) return String(answer);
    return Object.keys(answer).map(function (part) { return name(question.parts, part) + ", " + lower(name(question.marks, answer[part])) + "."; }).join(" ");
  }

  function answersOf(at, booking) {
    const answers = booking.answers || {};
    const rows = questionsOf(at, booking).filter(function (question) { return given(answers[question.id]) && question.type !== "map" && answers[question.id] !== ""; }).map(function (question) {
      const value = answers[question.id];
      const words = value === true ? "Yes" : value === false ? "No" : list(value).map(function (one) {
        const found = list(question.choices).find(function (choice) { return isObject(choice) && choice.id === one; });
        return found ? found.name || found.label : String(one);
      }).join(", ");
      return [question.label, words];
    });
    return rows.length ? at.ui.bill(rows, { total: false, class: "k-section" }) : null;
  }

  function sourceWords(at, booking) {
    const from = { site: "Booked on the site", phone: "Booked by phone", walk_in: "Walked in", counter: "Booked at the counter" }[booking.source] || "Booked";
    return from + " " + at.label(booking.createdAt, "day") + "." + (core_(at).mode === "demo" && booking.sample === false && booking.source === "site" ? " You made this one on the demo site." : "");
  }

  function core_(at) {
    return at.core;
  }

  /* Every line as the core has it. The options are part of the line's own amount, so they stand under it as words. */
  function lineRows(lines) {
    return list(lines).map(function (line) {
      const extra = list(line.variants).concat(list(line.options)).map(function (one) { return one.name; }).join(", ");
      return [(line.qty > 1 ? line.qty + " " : "") + line.name, line.totalCents, extra ? { note: extra } : null];
    });
  }

  function visitBill(at, got, row) {
    const quote = got.booking.quote || {};
    const rows = lineRows(row.lines);
    list(got.booking.extras).forEach(function (extra) { rows.push([(extra.qty > 1 ? extra.qty + " " : "") + extra.name, given(extra.totalCents) ? extra.totalCents : extra.cents * (extra.qty || 1)]); });
    if (quote.discountCents) rows.push([quote.discountLabel || "Discount", -quote.discountCents]);
    if (quote.taxCents) rows.push(["Tax", quote.taxCents]);
    if (quote.creditUsed) rows.push(["Paid with a visit they had", ""]);
    list(got.payments).filter(function (payment) { return payment.status === "succeeded" && payment.kind !== "card_setup" && payment.amountCents > 0; }).forEach(function (payment) {
      const paid = given(payment.capturedCents) && payment.capturedCents ? payment.capturedCents : payment.amountCents;
      rows.push([{ deposit: "Deposit", fee: "Fee", balance: "Paid" }[payment.kind] || "Paid", -(paid - payment.tipCents),
        { note: [cardWords(at, payment), at.label(payment.settledAt || payment.createdAt, "day"), payment.tipCents ? "and " + at.exact(payment.tipCents) + " tip" : null, payment.refundedCents ? at.exact(payment.refundedCents) + " went back" : null].filter(Boolean).join(", "),
          word: at.isOwner && payment.capturedCents - payment.refundedCents > 0 ? { say: "Refund", go: ["refund", payment.id], label: "Refund this payment", key: "refund-" + payment.id } : null }]);
    });
    row.held.forEach(function (payment) {
      rows.push(["Held on the card", at.exact(payment.amountCents), { note: cardWords(at, payment) + (payment.lapsesAt ? ". Runs out " + at.label(payment.lapsesAt, "day") + ", " + at.label(payment.lapsesAt, "time") : "") }]);
    });
    rows.push(["Due", ["cancelled", "expired", "no_show"].includes(got.booking.status) ? 0 : row.dueCents]);     // nobody owes for a visit that did not happen
    return at.ui.bill(rows);
  }

  function cardWords(at, payment) {
    const card = payment.card;
    if (card && card.last4) return upper(card.brand || "Card") + " ending " + card.last4 + (payment.sample ? " (sample)" : "");
    return { cash: "Cash", reader: "Card reader", gift: "Gift card" }[payment.mode] || "Card";
  }

  function formsOf(at, got, who) {
    if (!list(got.forms).length) return null;
    const ui = at.ui;
    return [ui.head("Forms"), got.forms.map(function (form) {
      return ui.el("div.k-section", ui.p(form.name + ": " + (form.done ? "signed " + at.label(form.signedAt, "day") + " by " + form.signedName : "not filled in yet")),
        form.done ? ui.rows([ui.fold({ key: "form-" + form.id, name: "What they answered", body: function () { return formAnswers(at, form); } })])
          : ui.buttons([sendButton(at, got, "forms", "Send it again", "The form is on its way to " + who + "."), { say: "Fill it in here", open: function () { showCode(at, got, "forms", who + " can scan this to fill in the form."); } }]));
    })];
  }

  function formAnswers(at, form) {
    const known = list(at.shop.forms).find(function (one) { return one.id === form.id; });
    return at.ui.bill(Object.keys(form.answers || {}).map(function (id) {
      const question = list(known && (known.questions || known.fields)).find(function (one) { return one.id === id; });
      const value = form.answers[id];
      return [question ? question.label : id, value === true ? "Yes" : value === false ? "No" : isObject(value) ? mapWords(question || {}, value) : list(value).join(", ")];
    }), { total: false });
  }

  function sendButton(at, got, what, say, done) {
    return { say: say, doing: "Sending", do: async function () {
      const sent = await at.ask("booking.send", { id: got.booking.id, what: what });
      if (sent.ok) at.said(sent.sent ? done : "There is no email for them, so nothing was sent.", { alert: !sent.sent });
      return sent;
    } };
  }

  /* The customer's own link as a code to scan, so that nobody at the desk reads a form aloud. */
  async function showCode(at, got, what, say) {
    const sent = await at.ask("booking.send", { id: got.booking.id, what: what });
    if (!sent.ok) { at.said(sent.error.message, { alert: true }); return; }
    const box = at.ui.el("div.k-code");
    try {
      const drawn = await at.core.qr(sent.url);
      at.ui.put(box, typeof drawn === "string" ? new root.DOMParser().parseFromString(drawn, "image/svg+xml").documentElement : drawn);
    } catch (err) {
      at.ui.put(box, at.ui.el("p", at.ui.el("a", { href: sent.url }, "Open the link on this phone")));
    }
    at.sheet({ head: say, body: box });
  }

  function sendAgain(at, got, who) {
    return at.ui.buttons([sendButton(at, got, "confirmation", "Send the confirmation again", who + " gets it again in a moment.")], "k-section");
  }

  function clientNotes(got) {
    return list(got.client && got.client.notes).filter(function (note) { return note.kind !== "allergies"; });
  }

  /* The third column of a desktop. Everything here came with the visit: opening the client's file is written down,
     so that waits for a tap. */
  function bookOf(at, got) {
    const ui = at.ui;
    const client = got.client;
    const who = firstName(client.name);
    const notes = clientNotes(got);
    const counts = client.counts;
    return {
      title: possessive(who) + " book",
      body: [
        ui.el("h2.k-day", possessive(who) + " book"),
        ui.p(counts.visits ? plural(counts.visits, "visit") + (counts.noShows > 1 ? ". Missed " + counts.noShows + "." : ".") : "First visit."),
        client.summary && !notes.some(function (note) { return note.text === client.summary; }) ? ui.p(client.summary) : null,
        notes.length ? [ui.head("Notes"), ui.el("ul.k-story", notes.map(function (note) { return ui.el("li", note.text); }))] : null,
        list(client.lastVisits).length ? [ui.head("Visits"), ui.rows(client.lastVisits.slice(0, 3).map(function (visit) {
          return { key: "last-" + visit.id, name: at.label(visit.start, "day") + ". " + visit.services.join(", "), note: [visit.resourceName && !visit.services.includes(visit.resourceName) ? "With " + visit.resourceName : null, visit.visitNotes].filter(Boolean), go: ["visit", visit.id] };
        }))] : null,
        ui.buttons([{ say: "Open the whole book", go: ["client", client.id] }])
      ]
    };
  }

  /* What the shop writes down after a visit, in its own boxes. Saved when a box is left. */
  function visitFields(at, booking) {
    const ui = at.ui;
    const fields = list(at.shop.visitFields);
    const data = booking.visitData || {};
    const save = function (key, patch) {
      return async function (value) {
        const got = await at.ask("visit.save", Object.assign({ bookingId: booking.id }, patch(value)));
        const line = root.document.getElementById("k-saved-" + key);
        const words = got.ok ? "Saved " + at.label(at.now(), "time") : got.error.message;
        at.keep.savedAt = Object.assign({}, at.keep.savedAt, { [key]: words });
        if (line) line.textContent = words;
      };
    };
    const shown = function (key) { return ui.el("p.k-soft", { id: "k-saved-" + key, role: "status" }, (at.keep.savedAt || {})[key] || ""); };
    const type = function (one) { return { long: "long", number: "number", check: "check", yes: "check", date: "date", email: "email", tel: "tel" }[one.type] || (list(one.choices).length ? "choice" : "text"); };
    return [ui.head("After the visit"),
      fields.filter(function (one) { return !["map", "photo", "table"].includes(one.type); }).map(function (one) {
        return [ui.box({ name: "field-" + one.id, label: one.label, type: type(one), choices: one.choices, help: one.help, value: data[one.id], saved: save(one.id, function (value) { return { data: { [one.id]: type(one) === "number" && value !== "" ? Number(value) : value } }; }) }), shown(one.id)];
      }),
      ui.box({ name: "visit-notes", label: "What should the next person know?", help: "The customer never sees this.", type: "long", value: booking.visitNotes || "", saved: save("notes", function (value) { return { notes: value }; }) }), shown("notes"),
      booking.clientId ? ui.rows([{ key: "photo", name: "Add a photo", note: "Before or after", go: ["photo", booking.id, { hand: { bookingId: booking.id, clientId: booking.clientId } }] }]) : null];
  }

  // ---------------------------------------------------------- cancel, didn't show up, let a hold go

  function agreedWords(at, got) {
    const booking = got.booking;
    const policy = booking.quote && booking.quote.policy;
    if (!policy || !policy.sentences || !policy.sentences.cancel) return null;
    return ["Agreed", [policy.sentences.cancel, booking.agreedAt ? "Agreed " + at.label(booking.agreedAt, "day") + ", " + at.label(booking.agreedAt, "time") + "." : "Nobody agreed to this on the site."]];
  }

  function cardOf(got) {
    const with_ = list(got.payments).filter(function (payment) { return payment.card && payment.card.last4; }).pop();
    return with_ ? upper(with_.card.brand || "Card") + " " + with_.card.last4 : "the card";
  }

  /* Ends in what moves now: what goes back or what the card is charged, and "Goes back $0.00" when it is neither. */
  function outcomeSum(outcome) {
    const lines = [
      outcome.feeCents ? ["The fee", outcome.feeCents] : null,
      outcome.fromDepositCents ? ["From what they paid", -outcome.fromDepositCents] : null,
      outcome.fromGiftCents ? ["From the gift card", -outcome.fromGiftCents] : null,
      outcome.fromHoldCents ? ["From the hold", -outcome.fromHoldCents] : null,
      outcome.returnGiftCents ? ["Goes back to the gift card", outcome.returnGiftCents] : null,
      outcome.refundCents || !outcome.chargeCents ? ["Goes back", outcome.refundCents] : null,
      outcome.chargeCents ? ["Charged to the card now", outcome.chargeCents] : null
    ].filter(Boolean);
    return lines.length > 1 ? lines : null;
  }

  function toldRow(got) {
    const email = got.booking.contact && got.booking.contact.email;
    return ["Told", email ? "By email to " + email + ", with the amount and the reason" : "No email, so nothing goes out. Tell them yourself."];
  }

  async function wasCancelled(at, id, status) {
    const now = await at.ask("booking.get", { id: id });
    return now.ok && now.booking.status === status;
  }

  function cancelSlip(at, got, by, fee) {
    const id = got.booking.id;
    return at.slip(async function () {
      const now = await at.ask("booking.get", { id: id });
      if (!now.ok) return now;
      const row = rowOf(now);
      const who = firstName(row.name);
      const look = await at.ask("booking.cancel", { id: id, by: by, fee: fee || "policy", preview: true });
      if (!look.ok) return look;
      const outcome = look.outcome;
      const back = outcome.refundCents + (outcome.returnGiftCents || 0);
      const keeps = by === "client" && outcome.feeCents > 0;
      const letGo = by === "client" && fee === "none";
      const policy = now.booking.quote && now.booking.quote.policy;
      const button = keeps ? outcome.chargeCents ? "Cancel and charge " + cardOf(now) + " " + at.exact(outcome.chargeCents) : "Cancel and keep " + at.exact(outcome.feeCents) : back ? "Cancel and return " + at.exact(back) : "Cancel the visit";
      return {
        head: "Cancel " + possessive(who) + " visit." + (keeps ? " The shop keeps" : back ? " Goes back" : ""), cents: keeps ? outcome.feeCents : back || null,
        expect: outcome.feeCents, op: "booking.cancel", args: function (state) { return Object.assign({ id: id, by: by, fee: fee || "policy" }, state.reason ? { reason: state.reason } : {}); },
        doing: "Canceling", back: "Go back, change nothing", button: button, free: !keeps && !back,
        rows: [
          ["When", at.label(row.start, "day") + ", " + at.label(row.start, "time") + (policy && policy.cancelBy && by === "client" ? ". Free canceling " + (policy.cancelBy < at.now() ? "ended " : "until ") + at.label(policy.cancelBy, "day") + ", " + at.label(policy.cancelBy, "time") : "")],
          letGo ? "You’re letting the fee go this time." : by === "shop" ? "Everything goes back when the shop cancels. No fee." : keeps ? null : outcomeWords(at, outcome),
          keeps ? agreedWords(at, now) : null, outcome.releaseHold ? "The hold on the card is let go." : null, outcome.returnCredit ? "The visit they had goes back to them." : null, toldRow(now)
        ],
        sum: outcomeSum(outcome),
        draw: by === "shop" ? function (state, slip_, ui) { return ui.box({ name: "cancel-reason", label: "Why? They read this.", type: "text", max: 200, on: function (value) { state.reason = value.trim(); } }); } : null,
        second: keeps && at.me.can.waiveFee ? { say: "Let the fee go", slip: function () { return cancelBuild(at, got, "client", "none"); } } : null,
        look: function () { return wasCancelled(at, id, "cancelled"); },
        done: function (answer) { return { say: "Canceled." + (answer.money && answer.money.text ? " " + answer.money.text : ""), more: answer.link ? "The card said no, so " + who + " got a link to pay." : null }; }
      };
    });
  }

  /* The same slip without the fee, in place of the first one. */
  async function cancelBuild(at, got, by, fee) {
    let made = null;
    await cancelSlip(Object.assign(Object.create(at), { slip: async function (build) { made = await build(); return null; } }), got, by, fee);
    return made;
  }

  function noShowSlip(at, got) {
    const id = got.booking.id;
    const build = function (fee) {
      return async function () {
        const now = await at.ask("booking.get", { id: id });
        if (!now.ok) return now;
        const row = rowOf(now);
        const who = firstName(row.name);
        const look = await at.ask("booking.noShow", { id: id, fee: fee, preview: true });
        if (!look.ok) return look;
        const outcome = look.outcome;
        const isPaid = outcome.feeCents > 0;
        const back = outcome.refundCents;
        return {
          head: who + " didn’t show up." + (isPaid ? outcome.chargeCents ? " Charge" : " The shop keeps" : ""), cents: isPaid ? outcome.chargeCents || outcome.feeCents : null, expect: outcome.feeCents,
          op: "booking.noShow", args: { id: id, fee: fee }, doing: isPaid ? "Charging" : "Marking it", back: isPaid ? "Go back, charge nothing" : "Go back, change nothing", free: !isPaid,
          button: outcome.chargeCents ? "Charge the no-show, " + at.exact(outcome.chargeCents) : isPaid ? "Mark it and keep " + at.exact(outcome.feeCents) : back ? "Mark it and return " + at.exact(back) : "Mark it, charge nothing",
          rows: [outcome.chargeCents ? ["Card", cardOf(now)] : null, ["When", "Booked for " + at.label(row.start, "time") + ". It is " + at.label(at.now(), "time") + " now"], isPaid ? agreedWords(at, now) : null, isPaid ? toldRow(now) : null],
          sum: outcomeSum(outcome),
          second: isPaid ? { say: "Mark it, charge nothing", slip: build("none") } : null,
          look: function () { return wasCancelled(at, id, "no_show"); },
          done: function (answer) { return { say: "Marked." + (answer.money && answer.money.text ? " " + answer.money.text : ""), more: answer.link ? "The card said no, so " + who + " got a link to pay." : null }; }
        };
      };
    };
    return at.slip(build("policy"));
  }

  function releaseSlip(at, row) {
    return at.slip(async function () {
      const bill = await at.ask("checkout.get", { bookingId: row.id });
      if (!bill.ok) return bill;
      const held = bill.held[0];
      return {
        head: "Let go of " + possessive(firstName(row.name)) + " hold", cents: bill.heldCents, op: "checkout.release", args: { bookingId: row.id }, doing: "Letting go", back: "Go back, change nothing", button: "Let go of " + at.exact(bill.heldCents),
        rows: [held && held.card ? ["Card", upper(held.card.brand) + " ending " + held.card.last4] : null, "Nothing is charged. The hold leaves the statement in a few days. You can’t get it back."],
        look: async function () { const now = await at.ask("checkout.get", { bookingId: row.id }); return now.ok && now.heldCents === 0; },
        done: function () { return "The " + at.exact(bill.heldCents) + " hold was let go."; }
      };
    });
  }

  // ---------------------------------------------------------- Checkout

  own.screens.checkout = {
    place: "main", under: "any", back: null, title: "Check out", getting: "the bill",
    load: async function (at) {
      const [bill, visit] = await Promise.all([at.ask("checkout.get", { bookingId: at.id }), at.ask("booking.get", { id: at.id })]);
      return !bill.ok ? bill : !visit.ok ? visit : { ok: true, bill: bill, visit: visit };
    },
    draw: function (at, data) {
      const ui = at.ui;
      const el_ = ui.el;
      const bill = data.bill;
      const row = rowOf(data.visit);
      const who = firstName(row.name);
      const tip = at.tip(at.id);
      const last = at.keep.paid;
      const isPaid = bill.dueCents === 0;
      const lines = lineRows(bill.lines);
      bill.extras.forEach(function (extra) {
        lines.push([(extra.qty > 1 ? extra.qty + " " : "") + extra.name, extra.totalCents, { word: isPaid ? null : { say: "Take off", label: "Take off " + extra.name, key: "off-" + extra.id, do: function () { return at.ask("checkout.extra.remove", { bookingId: at.id, id: extra.id }); } } }]);
      });
      if (bill.discountCents) lines.push([bill.discountLabel || "Discount", -bill.discountCents]);
      if (bill.taxCents) lines.push(["Tax", bill.taxCents]);
      if (bill.creditCents) lines.push(["A visit they had", -bill.creditCents]);
      bill.paid.forEach(function (paid) { lines.push([paid.kind === "deposit" ? "Deposit" : "Paid", -paid.cents, { note: [paid.how, at.label(paid.at, "day"), paid.tipCents ? "and " + at.exact(paid.tipCents) + " tip" : null].filter(Boolean).join(", ") }]); });
      const left = bill.dueCents;
      lines.push(["Due", left]);
      const isDone = row.status === "done" || row.status === "no_show" || row.status === "cancelled";
      return {
        title: "Check out " + who,
        slab: isPaid ? isDone ? { say: "Book " + who + " again", go: ["book", null, { hand: againHand(row) }], other: [{ say: "Back to " + lower(at.plan.words[0].say), go: [at.plan.first] }, { say: "Open the visit", go: ["visit", at.id] }] } : visitSlab(at, Object.assign({}, row, { dueCents: 0 }), toldOf(data.visit)) : null,
        side: at.cols === 3 && data.visit.client ? bookOf(at, data.visit) : null,
        body: [
          el_("h1", { tabindex: "-1" }, isPaid ? last || "Nothing left to pay" : "Check out " + who),
          isPaid ? null : el_("p.k-due", at.exact(left) + " due"),
          isPaid ? ui.slabSpot() : null,
          ui.head("The bill"), ui.bill(lines),
          isDone ? null : ui.rows([{ key: "add", name: "Add something", right: "Add", open: function () { addExtra(at, data); } },
            isPaid && bill.heldCents > 0 ? { key: "release", name: "Let go of the hold", note: at.exact(bill.heldCents) + " on the card. Nothing is charged.", right: "Let go", open: function () { releaseSlip(at, row); } } : null]),
          isPaid || !bill.tips.length ? null : tipPart(at, bill, row, tip),
          isPaid ? null : howPart(at, data, tip),
          bill.link && !isPaid ? el_("div.k-section", ui.p("A pay link for " + at.exact(bill.link.cents) + " is out" + (bill.link.until ? ", until " + at.label(bill.link.until, "day") : "") + ".")) : null,
          bill.waitingCents ? ui.p("A payment of " + at.exact(bill.waitingCents) + " is still being checked. Do not charge again.") : null
        ]
      };
    }
  };

  function tipPart(at, bill, row, tip) {
    const ui = at.ui;
    const staff = visitKind(at.shop, row) !== "table" && row.resourceName && list(at.shop.resources).some(function (one) { return one.id === row.resourceId && (one.kind || "staff") === "staff"; }) ? row.resourceName : at.me.staff.name === "Owner" ? null : firstName(at.me.staff.name);
    const who = firstName(row.name);
    return [
      ui.head("Tip"),
      tip ? ui.rows([{ key: "tip", name: tip.cents ? at.exact(tip.cents) + (tip.percent ? ", " + tip.percent + "%" : "") : "No tip", note: tip.by ? who + " chose it. Nothing is charged yet." : null, word: { say: "Take it off", key: "tip-off", open: function () { at.setTip(at.id, null); at.redraw(); } } }]) : null,
      ui.buttons([
        { say: "Ask " + who, open: function () { at.handOver({ bookingId: at.id, name: who, staff: staff, tips: bill.tips, billCents: bill.totalCents, dueCents: bill.dueCents, mostCents: Math.max(bill.totalCents, 10000), goesTo: (at.shop.tips && at.shop.tips.goesTo) || null }); } },
        { say: "Type it in", open: function () { typeTip(at); } }
      ])
    ];
  }

  function typeTip(at) {
    const box = at.ui.box({ name: "tip", label: "Tip", type: "money", big: true, need: "Type an amount, or go back.", check: function (cents) { return cents < 0 ? "Type an amount, like 5.00." : null; } });
    const layer = at.sheet({ head: "How much?", close: "Go back", body: at.ui.el("form", { novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      const cents = box.read();
      if (cents === undefined) return;
      at.setTip(at.id, { cents: cents, percent: null, by: null });
      delete at.keep.typed.tip;
      layer.close();
      at.redraw();
    } }, box, at.ui.el("button.k-btn.k-btn--main", { type: "submit" }, at.ui.el("span", "Add this tip"))) });
    box.control.focus();
  }

  function addExtra(at, data) {
    const ui = at.ui;
    const ids = data.visit.booking.lines.map(function (line) { return line.id; });
    const services = list(at.shop.services).filter(function (one) { return ids.includes(one.id); });
    const allowed = new Set(services.reduce(function (all, one) { return all.concat(list(one.options)); }, []));
    const options = list(at.shop.options).filter(function (one) { return allowed.has(one.id) && one.priceCents > 0; });
    const items = list(at.shop.items).filter(function (one) { return one.priceCents > 0 && one.sell !== false; });
    const add_ = function (args, name) {
      return async function () {
        const got = await at.ask("checkout.extra", Object.assign({ bookingId: at.id, idem: at.core.idem() }, args));
        if (got.ok) at.said(name + " is on the bill.");
        return got;
      };
    };
    const rows = options.concat(items).slice(0, 60).map(function (one) { return { say: one.name, key: one.id, right: at.money(one.priceCents), do: add_({ id: one.id, qty: 1 }, one.name) }; });
    rows.push({ say: "Something else", note: "A name and an amount", open: function () { otherExtra(at, add_); } });
    at.sheet({ head: "Add something", rows: rows });
    return ui;
  }

  function otherExtra(at, add_) {
    const form = at.ui.form([at.ui.box({ name: "extra-name", label: "What is it?", need: "Give it a name.", max: 60 }), at.ui.box({ name: "extra-cents", label: "How much?", type: "money", need: "Type an amount, like 13.50.", help: "A minus sign takes something off. Only the owner can do that." })], { name: "extra-name", cents: "extra-cents" });
    const button = at.ui.el("button.k-btn.k-btn--main", { type: "submit", "data-does": true }, at.ui.el("span", "Put it on the bill"));
    const layer = at.sheet({ head: "Something else", close: "Go back", body: at.ui.el("form", { novalidate: true, onsubmit: async function (event) {
      event.preventDefault();
      const typed = form.read();
      if (!typed || button.getAttribute("aria-busy") || at.isOffline) return;
      button.setAttribute("aria-busy", "true");
      const got = await add_({ name: typed["extra-name"], cents: typed["extra-cents"], qty: 1 }, typed["extra-name"])();
      button.removeAttribute("aria-busy");
      if (!got.ok) { form.fail(Object.assign({}, got.error, { field: got.error.field || "extra-cents" })); return; }
      delete at.keep.typed["extra-name"];
      delete at.keep.typed["extra-cents"];
      layer.close();
      at.again(true);
    } }, form, button) });
    form.querySelector("input").focus();
  }

  /* Only the ways that can work, best first. Nothing greyed out. */
  function howPart(at, data, tip) {
    const ui = at.ui;
    const bill = data.bill;
    const row = rowOf(data.visit);
    const who = firstName(row.name);
    const part = at.keep.part && at.keep.part < bill.dueCents ? at.keep.part : null;
    const tipCents = part ? 0 : tip ? tip.cents : 0;
    const card = bill.card;
    const sample = data.visit.booking.sample && at.core.mode === "demo" ? " (sample)" : "";
    const tooMuch = card && card.mayCharge && tipCents > bill.maxCardTipCents;
    const pay = function (method, more) { return function () { paySlip(at, method, Object.assign({ tipCents: tipCents, part: part }, more)); }; };
    const rows = [];
    if (card && card.mayCharge && !tooMuch) rows.push({ key: "saved", name: upper(card.brand) + " ending " + card.last4 + ", on file" + sample, open: pay("saved_card") });
    if (bill.heldCents > 0) rows.push({ key: "hold", name: "From the " + at.exact(bill.heldCents) + " hold", note: "Once. The rest goes back to " + who + ".", open: pay("capture_hold") });
    rows.push({ key: "reader", name: "Card reader", note: "Take it on your reader, then tell us here.", open: pay("reader") });
    rows.push({ key: "cash", name: "Cash", open: pay("cash") });
    rows.push({ key: "gift", name: "Gift card", note: tipCents ? "A gift card can’t pay the tip." : null, open: function () { giftSheet(at, tipCents, part); } });
    rows.push({ key: "link", name: "Send a pay link", note: tipCents ? who + " can add the tip there." : null, open: pay("link") });
    rows.push(part ? { key: "split", name: "Paying " + at.exact(part) + " now", note: "The tip goes with the last part.", right: "All of it", open: function () { at.keep.part = null; at.redraw(); } }
      : { key: "split", name: "Split it", note: "Part one way, the rest another.", open: function () { splitSheet(at, bill); } });
    return [
      ui.head("How are they paying?"),
      tooMuch ? ui.p("A saved card can take a tip of up to " + at.exact(bill.maxCardTipCents) + ". For more, use the reader or cash.") : card && !card.mayCharge && card.why ? ui.soft(card.why) : null,
      ui.rows(rows.map(function (one) { return Object.assign({ tall: true, right: one.right || "" }, one); }), { class: "k-rows--pay" })
    ];
  }

  function splitSheet(at, bill) {
    const box = at.ui.box({ name: "part", label: "How much now?", type: "money", big: true, need: "Type an amount, or go back.", check: function (cents) { return cents <= 0 ? "Type an amount, like 20.00." : cents >= bill.dueCents ? "That’s all of it. " + at.exact(bill.dueCents) + " is due." : null; } });
    const layer = at.sheet({ head: "Split it", say: at.exact(bill.dueCents) + " is due.", close: "Go back", body: at.ui.el("form", { novalidate: true, onsubmit: function (event) {
      event.preventDefault();
      const cents = box.read();
      if (cents === undefined) return;
      at.keep.part = cents;
      delete at.keep.typed.part;
      layer.close();
      at.redraw();
    } }, box, at.ui.el("button.k-btn.k-btn--main", { type: "submit" }, at.ui.el("span", "Pay this part"))) });
    box.control.focus();
  }

  function giftSheet(at, tipCents, part) {
    const box = at.ui.box({ name: "gift-code", label: "The code on the card", type: "code", big: true, need: "Type the code on the card.", max: 40 });
    const button = at.ui.el("button.k-btn.k-btn--main", { type: "submit", "data-does": true }, at.ui.el("span", "Look it up"));
    const layer = at.sheet({ head: "Gift card", close: "Go back", body: at.ui.el("form", { novalidate: true, onsubmit: async function (event) {
      event.preventDefault();
      const code = box.read();
      if (code === undefined || button.getAttribute("aria-busy")) return;
      button.setAttribute("aria-busy", "true");
      const look = await at.ask("voucher.look", { code: code });
      button.removeAttribute("aria-busy");
      if (!look.ok) { box.fail(look.error.message); return; }
      const voucher = look.voucher;
      if (!voucher.works || voucher.kind !== "gift" || !(voucher.balanceCents > 0)) { box.fail(voucher.why || "That card has no money on it for this."); return; }
      delete at.keep.typed["gift-code"];
      layer.close();
      paySlip(at, "gift", { code: code, voucher: voucher, tipCents: 0, part: part });
    } }, box, button) });
    box.control.focus();
  }

  /* Every way to be paid for a visit, each on its own slip. The bill is asked for again when the slip opens and again
     after a conflict: what stands on the button is the core's newest number. */
  function paySlip(at, method, how) {
    const id = at.id;
    return at.slip(async function () {
      const [bill, visit] = await Promise.all([at.ask("checkout.get", { bookingId: id }), at.ask("booking.get", { id: id })]);
      if (!bill.ok) return bill;
      if (!visit.ok) return visit;
      if (bill.dueCents <= 0) return { ok: false, error: { message: "Nothing is left to pay." } };
      const row = rowOf(visit);
      const who = firstName(row.name);
      const owed = how.part ? Math.min(how.part, bill.dueCents) : bill.dueCents;
      const hold = method === "capture_hold" ? bill.held[0] : null;
      const amount = hold ? Math.min(owed, bill.heldCents) : method === "gift" ? Math.min(owed, how.voucher.balanceCents) : owed;
      const isAll = amount === bill.dueCents;
      const tipCents = isAll && !["gift", "link", "capture_hold"].includes(method) ? how.tipCents || 0 : 0;
      const cents = amount + tipCents;
      const exact = at.exact(cents);
      const card = bill.card ? upper(bill.card.brand) + " " + bill.card.last4 : "";
      const sample = visit.booking.sample && at.core.mode === "demo" ? " (sample)" : "";
      const email = visit.booking.contact && visit.booking.contact.email;
      const forWhat = ["For", list(row.services).join(" and ") + ", " + at.label(row.start, "day") + ", " + at.label(row.start, "time") + (row.resourceName ? " with " + row.resourceName : "")];
      const receipt = ["Receipt", email ? "By email to " + email : "No email, so no receipt goes out."];
      const sum = [["The visit", bill.totalCents], bill.paidCents ? ["Already paid", -bill.paidCents] : null, !isAll ? ["Left for later", -(bill.dueCents - amount)] : null, tipCents ? ["Tip" + (how.by ? "" : ""), tipCents] : null].filter(Boolean);
      const sumOf = function (label) { return sum.length > 1 ? sum.concat([[label, cents]]) : null; };
      const args = { bookingId: id, method: method, tipCents: tipCents };
      // Only for a part of the bill. Without it the core takes what is due now, and an amount that changed in another
      // tab is refused by expectCents. With it the old amount would pass as a part of the new bill.
      if (!isAll) args.amountCents = amount;
      if (method === "gift") args.code = how.code;
      const base = { op: "checkout.pay", args: args, cents: cents, done: function (answer) { return paidAnswer(at, answer, { who: who, row: row, cents: cents, tipCents: tipCents }); } };
      const kinds = {
        saved_card: { head: "Charge " + row.name, rows: [["Card", card.replace(" ", " ending ") + sample + ", saved for this visit"], forWhat, receipt], sum: sumOf("Charge now"), button: "Charge " + card + " " + exact },
        capture_hold: { head: "Take from the hold on " + possessive(row.name) + " card", rows: [["Hold", at.exact(bill.heldCents) + (hold && hold.card ? " on " + upper(hold.card.brand) + " " + hold.card.last4 : "") + (hold && hold.lapsesAt ? ". It runs out " + at.label(hold.lapsesAt, "day") + ", " + at.label(hold.lapsesAt, "time") : "")], forWhat, "You can take from a hold once. If you take less, the rest goes back to " + who + ".", receipt], doing: "Taking it", button: "Take " + exact + " from the hold" },
        reader: { head: "Card reader", rows: ["Take " + exact + " on your reader first. This screen can’t see the reader, so only tap when it says approved.", forWhat, receipt], sum: sumOf("On the reader"), doing: "Writing it down", button: "The reader took " + exact },
        cash: { head: "Cash from " + who, draw: cashPart(at, cents), rows: [forWhat, receipt], sum: sumOf("In cash"), doing: "Writing it down", button: "I have " + exact + " in cash" },
        link: { head: "Send " + who + " a link to pay", rows: [["To", email || row.phone || "Nobody. You can show the link here."], "It works for 7 days. " + who + (bill.tips.length ? " can add a tip there." : " pays on their own phone."), "Nothing is paid until " + who + " pays it."], doing: "Sending", button: "Send the " + exact + " link" },
        gift: method !== "gift" ? null : { head: "Use a gift card", rows: [["Card", "ending " + how.voucher.hint + ", " + at.exact(how.voucher.balanceCents) + " on it"], how.voucher.balanceCents > amount ? at.exact(how.voucher.balanceCents - amount) + " stays on the card." : null, amount < bill.dueCents ? exact + " from the card. " + at.exact(bill.dueCents - amount) + " still to pay." : null, forWhat], doing: "Using it", button: "Use " + exact + " of the gift card" }
      };
      return Object.assign(base, kinds[method]);
    });
  }

  /* What they handed over, and what goes back. */
  function cashPart(at, cents) {
    return function (state, slip_, ui) {
      const notes = [1000, 2000, 5000, 10000].map(function (note) { return Math.ceil(cents / note) * note; }).concat([Math.ceil(cents / 500) * 500]);
      const picks = [cents].concat(Array.from(new Set(notes)).filter(function (value) { return value > cents; }).sort(function (a, b) { return a - b; }).slice(0, 4));
      const given_ = given(state.given) ? state.given : cents;
      return ui.el("div.k-cash", ui.el("p.k-soft", { id: "k-cash" }, "Cash given"),
        ui.el("div.k-wordrow", { role: "group", "aria-labelledby": "k-cash" }, picks.map(function (value) { return ui.button({ say: value % 100 ? at.exact(value) : at.money(value), on: given_ === value, key: "cash-" + value, open: function () { state.given = value; slip_.redraw(); const now = root.document.querySelector(".k-cash [data-key='cash-" + value + "']"); if (now) now.focus(); } }); })),
        ui.el(given_ > cents ? "p.k-change" : "p.k-soft", { role: "status" }, given_ > cents ? "Give back " + at.exact(given_ - cents) : "No change to give back."));
    };
  }

  /* How it was paid, in the middle of a sentence: "cash", "card reader". A card keeps its name, "Visa ending 4242",
     as on the button that charged it. */
  function paidHow(say) {
    return /^\S+ ending \d/.test(say) ? say : lower(say);
  }

  async function paidAnswer(at, answer, what) {
    const time = at.label(at.now(), "time");
    const bill = answer.checkout || { dueCents: 1 };
    if (answer.status === "paid") {
      if (!bill.dueCents) {
        at.setTip(what.row.id, null);
        // The money is in and nothing is left: the visit is over. The core refuses it for a visit of another day, and that is fine.
        if (["arrived", "confirmed"].includes(what.row.status) && what.row.start < at.now() + 12 * 60 * MINUTE) await at.ask("booking.status", { id: what.row.id, status: "done" });
      }
      at.keep.part = null;
      const say = String(answer.message || "").replace(/^Paid [^,]+, /, "");
      at.keep.paid = "Paid " + at.exact(what.cents) + ", " + time + ".";
      return { say: "Paid. " + at.exact(what.cents) + (say ? ", " + paidHow(say).replace(/\.$/, "").replace(/\. (.*)$/, ", " + time + ". $1.") : ""), more: say.includes(". ") ? null : time + "." };
    }
    if (answer.status === "processing") return { say: answer.message, close: "Go back" };
    const link = bill.link;
    if (answer.payment && answer.payment.status === "open") return { say: answer.message || "The link is on its way to " + what.who + ".", body: link ? await linkCode(at, link.url, what.who) : null };
    return { say: answer.message || "It didn’t go through. Nothing was charged.", alert: true, more: "Try the reader or cash" + (link ? ", or wait for the link." : ", or send a pay link.") };
  }

  async function linkCode(at, url, who) {
    if (!url) return null;
    try {
      const drawn = await at.core.qr(url);
      return at.ui.el("div.k-code", typeof drawn === "string" ? new root.DOMParser().parseFromString(drawn, "image/svg+xml").documentElement : drawn, at.ui.el("p", who + " can also scan this."));
    } catch (err) {
      return null;
    }
  }

  // ---------------------------------------------------------- Fix a detail

  own.screens.fix = {
    place: "main", under: "any", title: "Fix a detail", getting: "the visit",
    load: function (at) { return at.ask("booking.get", { id: at.id }); },
    draw: function (at, got) {
      const ui = at.ui;
      const b = got.booking;
      const contact = b.contact || {};
      const address = b.address;
      const car = b.vehicle;
      const boxes = [
        ui.box({ name: "name", label: "Name", value: contact.name, need: "Somebody’s name goes here.", max: 80 }), ui.box({ name: "phone", label: "Phone", type: "tel", value: contact.phone }),
        ui.box({ name: "email", label: "Email", type: "email", value: contact.email, help: "Another email gets the confirmation." }),
        address ? [ui.box({ name: "line1", label: "Street", value: address.line1, need: true }), ui.box({ name: "line2", label: "Unit or gate", value: address.line2 }), ui.box({ name: "city", label: "City", value: address.city }), ui.box({ name: "postal", label: "ZIP", type: "number", value: address.postal, need: true }), ui.box({ name: "place", label: "Parking and how to get in", value: address.note })] : null,
        car ? [ui.box({ name: "year", label: "Year", type: "number", value: car.year }), ui.box({ name: "make", label: "Make", value: car.make }), ui.box({ name: "model", label: "Model", value: car.model }), ui.box({ name: "color", label: "Color", value: car.color }), ui.box({ name: "plate", label: "Plate", type: "code", value: car.plate })] : null,
        ui.box({ name: "note", label: "Their note", type: "long", value: b.note, max: 500 })
      ].reduce(function (all, one) { return all.concat(one || []); }, []);
      const form = ui.form(boxes, { "contact.email": "email", "contact.phone": "phone", "contact.name": "name", "address.postal": "postal", "address.line1": "line1" });
      return {
        title: "Fix a detail",
        body: [ui.el("h1", { tabindex: "-1" }, "Fix a detail"), ui.p("The price and the time stay as they are."), form],
        slab: { say: "Save it", doing: "Saving", do: async function () {
          const v = form.read();
          if (!v) return null;
          const args = { id: at.id };
          if (v.note !== (b.note || "")) args.note = v.note;
          if (v.name !== (contact.name || "") || v.phone !== (contact.phone || "") || v.email !== (contact.email || "")) args.contact = { name: v.name, phone: v.phone || null, email: v.email || null };
          if (address) args.address = Object.assign({}, address, { line1: v.line1, line2: v.line2 || null, city: v.city, postal: String(v.postal).padStart(5, "0"), note: v.place || null });
          if (car) args.vehicle = Object.assign({}, car, { year: v.year === "" ? null : v.year, make: v.make, model: v.model, color: v.color || null, plate: v.plate || null });
          if (address && JSON.stringify(args.address) === JSON.stringify(address)) delete args.address;
          if (car && JSON.stringify(args.vehicle) === JSON.stringify(car)) delete args.vehicle;
          if (Object.keys(args).length === 1) { at.said("Nothing was changed."); return null; }
          const saved = await at.ask("booking.edit", args);
          if (saved.ok) { at.keep.typed = {}; at.said("Saved " + at.label(at.now(), "time") + "."); at.go("visit", at.id, { replace: true }); return null; }
          form.fail(saved.error);
          return null;
        } }
      };
    }
  };

  // ---------------------------------------------------------- This phone

  own.screens.phone = {
    place: "main", under: "any", title: "This phone",
    draw: function (at) {
      const ui = at.ui;
      const toggle = function (name, label, help) {
        return ui.box({ name: "pref-" + name, label: label, help: help, type: "check", value: !!at.prefs[name], on: function (value) { at.setPref(name, value); } });
      };
      const sells = list(at.shop.items).length || at.shop.queue;
      return {
        title: "This phone",
        body: [
          ui.el("h1", { tabindex: "-1" }, "This phone"),
          ui.p("Signed in as " + at.me.staff.name + (at.me.staff.email ? ", " + at.me.staff.email : "") + "."),
          ui.buttons([{ say: "Lock it now", open: at.lock }, at.hasLock() ? { say: "Change my four digits", open: at.changeDigits } : null]),
          toggle("dim", "Keep the screen dim", "For treatment rooms and candlelight."), sells ? toggle("bell", "Ring for new orders") : null, toggle("awake", "Keep the screen on"),
          at.wide ? [toggle("keys", "Keyboard shortcuts"), ui.bill([["N", "The next person"], ["/", "Search"], ["Up and Down", "Through the day"], ["Enter", "Open the row"], ["Escape", "Back one step"]], { total: false })] : null,
          at.isOwner && stationWords(at.plan).length ? [ui.head("A screen for everybody"), ui.p("A tablet on the counter or in the kitchen can stay open for 16 hours without a person signed in. It has " + stationWords(at.plan).map(function (word) { return word.say; }).join(" and ") + " and nothing else."), ui.buttons([{ say: "Make this a counter or kitchen screen", open: function () { makeStation(at); } }])] : null,
          ui.head("Sign out"),
          ui.buttons([{ say: "Sign out", open: function () { at.signOut(false); } }, { say: "Sign out everywhere", open: function () { at.signOut(true); } }])
        ]
      };
    }
  };

  function makeStation(at) {
    const box = at.ui.box({ name: "station", label: "What do we call it?", need: "Give it a name, like Kitchen.", max: 40 });
    const button = at.ui.el("button.k-btn.k-btn--main", { type: "submit", "data-does": true }, at.ui.el("span", "Open it for 16 hours"));
    const layer = at.sheet({ head: "A counter or kitchen screen", say: "You are signed out of this device when you do this.", close: "Go back", body: at.ui.el("form", { novalidate: true, onsubmit: async function (event) {
      event.preventDefault();
      const name = box.read();
      if (name === undefined || button.getAttribute("aria-busy")) return;
      button.setAttribute("aria-busy", "true");
      const got = await at.ask("station.open", { name: name });
      button.removeAttribute("aria-busy");
      if (!got.ok) { box.fail(got.error.message); return; }
      layer.close();
      at.station(got.session && got.session.expiresAt);
    } }, box, button) });
    box.control.focus();
  }

  const CoreConsole = { plan: plan, palette: palette, top: top, step: step, openings: openings, prep: prep, add: add, start: start, firstName: firstName, lastName: lastName, centsOf: centsOf, app: null };
  root.CoreConsole = CoreConsole;

  add(own);

  if (root.document && root.Core) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", boot); else boot();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
