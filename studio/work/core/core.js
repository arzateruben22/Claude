/* The business core: the one object a site talks to (API.md section 10).

     <script defer src="shop.js"></script>
     <script defer src="../core/engine.js"></script>
     <script defer src="../core/core.js"></script>

     const core = Core.init(window.SHOP);        // at once. Throws a readable Error when shop.js is wrong
     core.shop, core.money, core.time, core.open, core.local.quote      work from here on
     await core.ready();                         // openings, stock, the live line, the owner's latest prices

   Demo: the operations (ops-*.js) are loaded into the page and run on device storage.
   Live: live.js sends the same operations to the server. A site can not tell the difference.

   What a site can count on

   - Every method that touches data waits for ready() by itself and resolves to { ok, ... }.
     It does not reject for anything that can be expected: offline is an answer too, with the code "server".
     Only ready() itself rejects, when a script of the core did not load, with a sentence for the page.
   - core.shop is the shop as it is now. After an owner changes a price it is a new object, and "catalog" fires.
   - Events: core.on(name, fn). fn gets { name, elsewhere } (elsewhere: another tab did it), for "notice" { name, message }.
     A listener for "notice" that comes late still hears the notice that stands.
     "line" fires when the live line changed. "line_read" { name, at } fires on every good answer about it, so that
     a page can say "as of 2:41 PM". The same moment is readAt on what core.line() answers and on catalog().line.
     While somebody listens to either of the two and the page is visible, the line is asked for by itself.
     In a handler the line itself is in core.catalog(). There is no need to ask for it again.
   - A time goes back the way it came: a slot of core.slots() or core.next(), or a time of core.pickup(), as it is.
   - A handler may read anything. What a read stores by itself (limits, a session's last use) never fires an event.

   Order of this file
     1. small things      4. scripts            7. the catalog          10. the payment step
     2. the device        5. the demo           8. link tokens          11. a calendar file
     3. shop.js, events   6. calling            9. small things kept    12. a photo
                                                                        13. Core.init

   Core.init(SHOP, { now, fetch, base }) takes three stand-ins, for tests only. */
(function (root) {
  "use strict";

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const DEMO_LIFE = DAY;              // a demo's data is made again after this long
  const POLL_EVERY = 20 * SECOND;     // the live line, and an order being watched
  const SWEEP_EVERY = MINUTE;         // demo: what the cron does on the server
  const CATALOG_LIFE = 5 * MINUTE;    // live: read again when the page is shown after this long
  const READ_AGAIN_AFTER = 400;       // live: the pause before the one second try of a read
  const SETTLE_AGAIN_AFTER = 1500;

  const EVENTS = ["catalog", "stock", "line", "line_read", "booking", "order", "account", "notice"];
  const PREVIEW_LINE = "Preview. This is not sent to the shop. Nothing is booked or charged.";

  const SAY = {
    script: "Part of this page did not load. Please check your connection and reload the page.",
    insecure: "This preview needs a secure address, one that starts with https.",
    server: "Something went wrong on our side. Please try again.",
    noStep: "The payment step is not open yet. Please go back one step and try again.",
    noPayment: "There is nothing to pay here.",
    busy: "A payment is still going through. Please wait a moment.",
    failed: "The payment did not go through. Please try again or use another card.",
    checking: "We are checking this payment. We will email you when it is done.",
    stripe: "The payment form did not load. Please check your connection and try again. Nothing was charged.",
    noStripe: "Payments are not connected yet. Please call us to book.",
    undone: "That was just taken while you were paying. Your money is on its way back.",
    parts: "This part of the page did not load. Please reload the page.",
    picture: "We could not open that picture. Please choose a photo, or take a screenshot of it and add that."
  };

  /* What a visitor reads when a refusal came without words of its own: one sentence for every code there is
     (API.md section 9). A code is for the page to act on, and never for the visitor to read. */
  const SENTENCES = {
    bad_request: "Something in that is not right. Please check it and try again.",
    not_found: "We could not find that.",
    mixed_lines: "These can not be booked together. Please book them one at a time.",
    closed: "We are closed then. Please pick another time.",
    too_soon: "That is too soon for us. Please pick a later time.",
    too_far: "That is further ahead than we take bookings. Please pick an earlier day.",
    out_of_area: "That address is outside the area we cover.",
    slot_taken: "That time was just taken. Please pick another one.",
    sold_out: "That is sold out.",
    min_order: "That is below our smallest order.",
    max_order: "That is above our largest online order. Please call us.",
    paused: "Online orders are paused right now. Please try again later.",
    code_invalid: "That code does not work. Please check it and try again.",
    gift_invalid: "We could not find that gift card. Please check the code.",
    gift_empty: "There is nothing left on that gift card.",
    no_credit: "There is no visit left to use for this.",
    payment_failed: SAY.failed,
    needs_action: "Your bank needs to approve this payment first.",
    expired: "This is no longer open. Please start again, or ask us for a new link.",
    not_allowed: "That is not possible here. Please contact us.",
    sign_in: "Please sign in first.",
    rate_limited: "That was a lot of tries. Please wait a few minutes and try again.",
    conflict: "Something changed in the meantime. Please check the details and try again.",
    not_ready: "That is not ready yet. Please try again in a moment.",
    server: SAY.server
  };

  // ---------------------------------------------------------------------
  // 1. Small things
  // ---------------------------------------------------------------------

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function failure(code, message, more) {
    return Object.assign({ ok: false, error: { code: code, message: message, field: null } }, more);
  }

  /* Words for a person have a space in them, no name with an underscore, which is how codes are written, and do not
     begin with where in the code they come from: "(core) closed". */
  function isSentence(text) {
    return typeof text === "string" && /^[^(]\S*\s+\S/.test(text.trim()) && !/(^|[\s("'])[a-z]+(_[a-z]+)+\b(?!\S*@)/.test(text);
  }

  /* The words for anything that went wrong: a refusal, a whole answer, a thrown Error, or nothing at all.
     What an Error says itself is for whoever reads the console, unless it was made to be shown (plainError). */
  function sentenceFor(problem) {
    if (typeof problem === "string") return isSentence(problem) ? problem : SAY.server;
    if (!problem || typeof problem !== "object") return SAY.server;
    if (problem.ok === false && isObject(problem.error)) return sentenceFor(problem.error);
    const isThrown = Object.prototype.toString.call(problem) === "[object Error]" && !problem.plain;
    if (!isThrown && isSentence(problem.message)) return problem.message;
    return Object.prototype.hasOwnProperty.call(SENTENCES, problem.code) ? SENTENCES[problem.code] : SAY.server;
  }

  /* An answer as it goes to the page: a refusal always brings a code and a sentence. */
  function inWords(result) {
    if (!isObject(result)) return failure("server", SAY.server);
    if (result.ok !== false) return result;
    const error = isObject(result.error) ? result.error : {};
    if (typeof error.code === "string" && error.message && error.message === sentenceFor(error)) return result;
    return Object.assign({}, result, { error: Object.assign({}, error, { code: typeof error.code === "string" ? error.code : "server", message: sentenceFor(error), field: error.field || null }) });
  }

  /* A value as text, to see whether it changed. The names are sorted: a server gives the same things in another order. */
  function textOf(value) {
    return JSON.stringify(given(value) ? value : null, function (key, inner) {
      if (!isObject(inner)) return inner;
      const sorted = {};
      Object.keys(inner).sort().forEach(function (name) { sorted[name] = inner[name]; });
      return sorted;
    });
  }

  /* An Error whose message may be shown on the page. */
  function plainError(message) {
    const err = new Error(message);
    err.plain = true;
    return err;
  }

  function report(err) {
    if (root.console && root.console.error) root.console.error(err);
  }

  function wait(ms) {
    return new Promise(function (resolve) { root.setTimeout(resolve, ms); });
  }

  /* A repeating timer that never keeps Node (the tests) from ending. */
  function every(ms, fn) {
    const timer = root.setInterval(fn, ms);
    if (timer && typeof timer.unref === "function") timer.unref();
    return function stop() { root.clearInterval(timer); };
  }

  function isVisible() {
    const doc = root.document;
    return !doc || doc.visibilityState !== "hidden";
  }

  /* What the wire would make of it. The demo sends arguments and answers through this too, so
     that a site can not come to depend on something that only works in a demo. */
  function overTheWire(value) {
    return JSON.parse(JSON.stringify(given(value) ? value : {}));
  }

  /* A copy of plain objects and lists. shop.js belongs to the site: it is never frozen or changed. */
  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (!isObject(value) || Object.prototype.toString.call(value) !== "[object Object]") return value;
    const out = {};
    Object.keys(value).forEach(function (key) { out[key] = copy(value[key]); });
    return out;
  }

  function freeze(value) {
    if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
    Object.freeze(value);
    Object.keys(value).forEach(function (key) { freeze(value[key]); });
    return value;
  }

  /* A short print of a text, to see that shop.js changed. Not a secret, so it need not be a strong one. */
  function printOf(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(36) + "-" + text.length;
  }

  function randomText(bytes) {
    const list = root.crypto.getRandomValues(new Uint8Array(bytes));
    return Array.from(list, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
  }

  /* crypto.randomUUID is missing on a page without https, for example a phone looking at a laptop. */
  function newIdem() {
    if (typeof root.crypto.randomUUID === "function") return root.crypto.randomUUID();
    const hex = randomText(16).split("");
    hex[12] = "4";
    hex[16] = "89ab"[parseInt(hex[16], 16) % 4];
    const text = hex.join("");
    return [text.slice(0, 8), text.slice(8, 12), text.slice(12, 16), text.slice(16, 20), text.slice(20)].join("-");
  }

  /* A page hands back the time it was given. What it was given says more than an operation takes: when it ends, how many
     are left, what it is called. Only what says which time it is goes on. The rest is known where the answer comes
     from, and an argument nobody expects is refused there. */
  function withPlainTimes(args) {
    if (!isObject(args)) return args;
    const out = Object.assign({}, args);
    if (isObject(out.slot)) {
      const slot = out.slot;
      out.slot = {};
      ["start", "resourceId"].forEach(function (name) { if (given(slot[name])) out.slot[name] = slot[name]; });
    }
    ["pickup", "wanted"].forEach(function (name) {
      if (isObject(out[name]) && given(out[name].start)) out[name] = out[name].start;
    });
    return out;
  }

  /* A page hands over the quote it showed, and what is due now goes along: when it costs something else by now, the
     answer is a refusal and not a surprise on the card. A quote that left something out (`partial`) proves nothing. */
  function withExpected(args) {
    if (!isObject(args) || !("quote" in args)) return args;
    const out = Object.assign({}, args);
    const quote = out.quote;
    delete out.quote;
    if (!given(out.expectCents) && isObject(quote) && !quote.partial && Number.isSafeInteger(quote.dueNowCents)) out.expectCents = quote.dueNowCents;
    return out;
  }

  function el(name, className, text) {
    const node = root.document.createElement(name);
    if (className) node.setAttribute("class", className);
    if (given(text)) node.textContent = text;
    return node;
  }

  function empty(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // ---------------------------------------------------------------------
  // 2. The device
  // ---------------------------------------------------------------------

  /* localStorage or sessionStorage that never throws. In a private window, or when it is full,
     a value is held in memory for as long as the page is open. */
  function device(kind) {
    const held = new Map();
    function real() {
      try {
        return root[kind] || null;
      } catch (err) {
        return null;
      }
    }
    return {
      get: function (key) {
        if (held.has(key)) return held.get(key);
        try {
          const storage = real();
          const text = storage ? storage.getItem(key) : null;
          return typeof text === "string" ? text : null;
        } catch (err) {
          return null;
        }
      },
      set: function (key, text) {
        try {
          real().setItem(key, text);
          held.delete(key);
        } catch (err) {
          held.set(key, text);
        }
      },
      remove: function (key) {
        held.delete(key);
        try {
          real().removeItem(key);
        } catch (err) {
          // There is nothing there to remove.
        }
      }
    };
  }

  function readJson(storage, key) {
    try {
      return JSON.parse(storage.get(key));
    } catch (err) {
      return null;
    }
  }

  /* One signed-in person. The client is kept in localStorage. Staff are kept in sessionStorage, gone with
     the tab, unless the device is a station or the person's own phone: then `stays` puts it in localStorage. */
  function makeSession(usual, staying, key, now) {
    function readFrom(storage) {
      const saved = readJson(storage, key);
      if (!isObject(saved) || typeof saved.token !== "string" || !saved.token) return null;
      return given(saved.expiresAt) && saved.expiresAt <= now() ? null : saved;
    }
    function clear() {
      usual.remove(key);
      staying.remove(key);
    }
    return {
      key: key,
      token: function () { const saved = readFrom(usual) || readFrom(staying); return saved ? saved.token : null; },
      put: function (session, stays) {
        const token = isObject(session) ? session.token : session;
        if (typeof token !== "string" || !token) return;
        clear();
        (stays ? staying : usual).set(key, JSON.stringify({ token: token, expiresAt: (isObject(session) && session.expiresAt) || null }));
      },
      clear: clear
    };
  }

  /* ?demoTime=14:14 opens a demo at that hour, so that a shop can be shown open late at night and two
     pictures of a page can be compared. The day is today, or the next one on which the shop is open then
     (or a day of your own: ?demoTime=2027-01-05T14:14). From there the clock goes on. It is kept next to
     the demo's data, so every page and tab of the demo agrees: a visit booked on the site is still ahead
     when the owner's page is opened. ?demoTime=now goes back to the real time, and so does the demo by
     itself when it starts again after a day. A live site never looks at this. */
  function makeDemoClock(shop, local, key, real) {
    const time = root.CoreEngine.time;
    let kept = null;

    function read() {
      const saved = readJson(local, key);
      const isFresh = isObject(saved) && Number.isFinite(saved.offset) && Number.isFinite(saved.at) && Math.abs(real() - saved.at) < DEMO_LIFE;
      kept = isFresh ? saved : null;
    }

    function momentFor(text) {
      const found = /^(?:(\d{4}-\d{2}-\d{2})T)?([01]?\d|2[0-3]):([0-5]\d)$/.exec(text);
      if (!found) return null;
      const minutes = Number(found[2]) * 60 + Number(found[3]);
      const today = time.today(shop.tz, real());
      if (found[1]) {
        try {
          return time.toMs(found[1], minutes, shop.tz);
        } catch (err) {
          return null; // February 30
        }
      }
      for (let away = 0; away < 14; away += 1) {
        const at = time.toMs(time.addDays(today, away), minutes, shop.tz);
        if (root.CoreEngine.open(shop, at).open) return at;
      }
      return time.toMs(today, minutes, shop.tz);
    }

    function ask(text) {
      if (text === "now") {
        local.remove(key);
        kept = null;
      } else if (!kept || kept.asked !== text) { // the same time asked again, on the next page, goes on where it was
        const at = momentFor(text);
        if (at === null) return;
        kept = { asked: text, at: real(), offset: at - real() };
        local.set(key, JSON.stringify(kept));
      }
    }

    read();
    const asked = root.location && root.location.search ? new URLSearchParams(root.location.search).get("demoTime") : null;
    if (asked) ask(asked);
    return {
      key: key,
      read: read,
      now: function () { return real() + (kept ? kept.offset : 0); },
      // Sample activity made for another time would show finished visits in the future, so it is part of the print.
      mark: function () { return kept ? kept.asked + "|" + kept.at : ""; }
    };
  }

  // ---------------------------------------------------------------------
  // 3. shop.js, and events
  // ---------------------------------------------------------------------

  /* API.md section 3: prices, names, reviews and people are facts. The page leaves them out until the
     shop has given them. Everything else may have a stand-in while the business is in preview.
     sample.resources may hold a neutral "The chair" or "Bay 1". That none of them is a person made up
     is for whoever writes shop.js: a program can not tell. */
  const NEVER_SAMPLE = ["id", "name", "trade", "demo", "preview", "sample", "live", "tz", "currency", "locale", "phone", "phoneLabel", "email",
    "address", "mapsUrl", "privacyUrl", "reviewUrl", "links", "services", "items", "options", "variants", "packs", "plans", "gift", "codes",
    "deals", "alerts", "console", "demoPin"];

  function wrong(message) {
    throw new Error("shop.js: " + message);
  }

  /* -> { shop, sample }: shop.js with the stand-ins laid over what is still missing, and the names of those. */
  function readShop(SHOP) {
    if (!isObject(SHOP)) throw new Error("Core.init: there is no shop. Load shop.js before the page's own script.");
    const shop = copy(SHOP);
    const isPreview = shop.preview === true;
    if (given(shop.sample) && !isPreview) wrong("sample is only for a shop with preview: true");
    if (isPreview && given(shop.live)) wrong("preview and live can not both be set. Take preview out when the shop goes live");
    if (!given(shop.live) && !isPreview && shop.demo !== true) wrong("set demo: true, or preview: true, or fill in live");
    const names = [];
    if (given(shop.sample)) {
      if (!isObject(shop.sample)) wrong("sample must be an object, like { hours: { ... } }");
      Object.keys(shop.sample).forEach(function (name) {
        if (NEVER_SAMPLE.includes(name)) wrong("sample." + name + " is not allowed. Prices, names, reviews and people are never stand-ins");
        // What the shop has confirmed always wins over a stand-in.
        if (given(shop[name]) || !given(shop.sample[name])) return;
        shop[name] = copy(shop.sample[name]);
        names.push(name);
      });
    }
    return { shop: shop, sample: names };
  }

  function makeEvents() {
    const handlers = new Map(EVENTS.map(function (name) { return [name, new Set()]; }));
    let standing = null; // the notice that is still true

    function run(fn, detail) {
      try {
        fn(detail);
      } catch (err) {
        report(err); // one broken handler must not stop the others
      }
    }

    return {
      on: function (name, fn) {
        if (!handlers.has(name)) throw new Error("core.on: there is no event called " + name + ". There are: " + EVENTS.join(", "));
        if (typeof fn !== "function") throw new Error("core.on: needs a function");
        // Wrapped, so that the same function added twice can be taken off once.
        const entry = function (detail) { fn(detail); };
        handlers.get(name).add(entry);
        if (name === "notice" && standing) {
          const detail = { name: "notice", message: standing };
          Promise.resolve().then(function () { if (handlers.get(name).has(entry)) run(entry, detail); });
        }
        return function off() { handlers.get(name).delete(entry); };
      },
      emit: function (name, detail) {
        const full = Object.assign({ name: name, elsewhere: false }, detail);
        Array.from(handlers.get(name)).forEach(function (fn) { run(fn, full); });
      },
      notice: function (message) {
        if (message === standing) return;
        standing = message || null;
        if (standing) Array.from(handlers.get("notice")).forEach(function (fn) { run(fn, { name: "notice", message: standing }); });
      },
      count: function (name) { return handlers.get(name).size; }
    };
  }

  // ---------------------------------------------------------------------
  // 4. Scripts
  // ---------------------------------------------------------------------

  function hasOp(name) {
    return !!root.CoreOps && root.CoreOps.list().some(function (op) { return op.name === name; });
  }

  /* What a demo needs, in this order, and how to see that each one is there. A file the page
     already loaded by itself is not loaded a second time.
     It comes in two parts. FIRST_FILES is everything a first screen reads from (FIRST_OPS: the catalog,
     free times, the line), so a page shows its real times after less than half of the demo has arrived.
     REST_FILES (paying, value, accounts, the desk) follows as soon as the page has answered, and every
     other operation waits for it. */
  const FIRST_FILES = [
    ["tables.js", function () { return !!root.CoreTables; }],
    ["ops.js", function () { return !!root.CoreOps; }],
    ["ops-book.js", function () { return hasOp("book.start"); }],
    ["ops-order.js", function () { return hasOp("catalog.get"); }],
    ["store-local.js", function () { return !!root.CoreStoreLocal; }],
    ["gateway-demo.js", function () { return !!root.CoreGatewayDemo; }],
    ["seed.js", function () { return !!root.CoreSeed; }]
  ];
  const REST_FILES = [
    ["ops-pay.js", function () { return hasOp("pay.settle"); }],
    ["ops-extras.js", function () { return hasOp("gift.start"); }],
    ["ops-account.js", function () { return hasOp("account.me"); }],
    ["ops-clients.js", function () { return hasOp("admin.clients"); }],
    ["ops-staff.js", function () { return hasOp("admin.today"); }],
    ["ops-owner.js", function () { return hasOp("admin.money"); }]
  ];
  const FIRST_OPS = ["catalog.get", "slots.day", "slots.days", "slots.next", "queue.get", "order.times"];
  const LIVE_FILES = [["live.js", function () { return !!root.CoreLive; }]];
  const PARTS_FILES = [["parts.js", function () { return !!root.CoreParts; }]];
  const QR_FILES = [["qr.js", function () { return !!root.CoreQR; }]];

  /* Where core.js came from. This is only known while it runs for the first time. */
  const cameFrom = (function () {
    const tag = root.document ? root.document.currentScript : null;
    return tag ? { src: tag.src || "", core: tag.getAttribute("data-core") } : null;
  })();

  function coreFolder() {
    const page = root.document.baseURI || root.location.href;
    if (cameFrom && cameFrom.core) return new URL(cameFrom.core.replace(/\/?$/, "/"), page).href;
    if (cameFrom && cameFrom.src) return new URL(".", cameFrom.src).href;
    return new URL("../core/", page).href;
  }

  const loading = new Map(); // address -> promise. One for the whole page, however many ask

  function loadOne(url, isThere) {
    if (loading.has(url)) return loading.get(url);
    const promise = new Promise(function (resolve, reject) {
      const tag = root.document.createElement("script");
      function failed() {
        loading.delete(url); // the next call tries again
        if (tag.parentNode) tag.parentNode.removeChild(tag);
        reject(plainError(SAY.script));
      }
      tag.onload = function () { if (isThere()) resolve(); else failed(); };
      tag.onerror = failed;
      tag.async = false; // fetched side by side, run in the order they are added
      tag.src = url;
      root.document.head.appendChild(tag);
    });
    loading.set(url, promise);
    return promise;
  }

  function loadScripts(files, base) {
    const missing = files.filter(function (file) { return !file[1](); });
    if (!missing.length) return Promise.resolve();
    if (!root.document) return Promise.reject(plainError(SAY.script));
    const folder = base || coreFolder();
    return Promise.all(missing.map(function (file) { return loadOne(folder + file[0], file[1]); }));
  }

  // ---------------------------------------------------------------------
  // 5. The demo: the operations in this page
  // ---------------------------------------------------------------------

  /* Which events a change of a table fires. Left out on purpose: what reads write by themselves
     (rate, audit, sessions), or a handler that reads would set itself off again. */
  const TABLE_EVENTS = {
    bookings: ["booking"], reservations: ["booking"], waits: ["booking"], orders: ["order"],
    payments: ["booking", "order", "account"], refunds: ["booking", "order", "account"],
    clients: ["account"], vehicles: ["account"], cards: ["account"], credits: ["account"], memberships: ["account"],
    vouchers: ["account"], purchases: ["account"], form_answers: ["booking", "account"], photos: ["booking", "account"]
  };
  const CATALOG_TABLES = ["shops", "stock", "orders"];

  /* Two tabs opened together must not both make the sample activity. */
  async function oneTabAtATime(name, fn) {
    const locks = root.navigator && root.navigator.locks;
    if (!locks || typeof locks.request !== "function") return fn();
    let began = false;
    try {
      return await locks.request(name, function () { began = true; return fn(); });
    } catch (err) {
      if (began) throw err;
      return fn(); // a window that may not store anything may not lock either, and has no other tab to mind
    }
  }

  function makeDemo(env) {
    const base = env.shop;
    const keys = { link: env.prefix + "key", made: env.prefix + "made" };
    let store = null;
    let gateway = null;
    let files = null;
    let linkKey = null;
    let config = base;
    let configText = null;
    let busy = 0;               // operations running now
    let waiting = new Set();    // tables that changed and have not been told yet
    let waitingElsewhere = true;
    let telling = false;
    let filling = null;         // while this page fills the demo: ends when all of it is there
    let rest = null;            // REST_FILES: a promise while they come and once they are there
    let isWhole = false;        // all of the demo's code is in the page

    function loadRest() {
      if (!rest) {
        rest = loadScripts(REST_FILES, env.base).then(function () { isWhole = true; });
        rest.catch(function () { rest = null; }); // the next call tries again
      }
      return rest;
    }

    /* shop.js with what the owner changed in the console laid over it. The row is read on every call,
       because another tab may have changed it. */
    async function readConfig() {
      const row = await store.get("shops", base.id);
      const text = row && row.config ? JSON.stringify(row.config) : null;
      if (text === configText) return config;
      if (text) await loadRest(); // what the owner changed is laid over shop.js by ops-owner.js
      configText = text;
      try {
        config = text ? freeze(root.CoreOps.configFrom(env.raw, row)) : base;
      } catch (err) {
        report(err);
        config = base;
      }
      return config;
    }

    async function context(auth) {
      return root.CoreOps.context({
        config: await readConfig(), store: store, gateway: gateway, files: files, mail: root.CoreStoreLocal.mail(), now: env.now,
        auth: auth, ip: null, demo: true, siteUrl: siteFolder(), linkKey: linkKey, log: logDemo
      });
    }

    function siteFolder() {
      return root.location && root.location.href ? new URL(".", root.location.href.split("#")[0].split("?")[0]).href : null;
    }

    function logDemo(entry) {
      if (entry && entry.level === "error") report(new Error("core demo, " + entry.op + ": " + (entry.stack || entry.message)));
    }

    /* ---------- opening ---------- */

    async function open() {
      if (!root.crypto || !root.crypto.subtle) throw plainError(SAY.insecure);
      let isNew = false;
      await loadScripts(FIRST_FILES, env.base);
      await oneTabAtATime(env.prefix + "open", async function () {
        linkKey = env.local.get(keys.link) || randomText(32);
        env.local.set(keys.link, linkKey);
        store = root.CoreStoreLocal.open(base.id, { now: env.now });
        gateway = root.CoreGatewayDemo.open(base.id, { now: env.now });
        files = root.CoreStoreLocal.files(base.id);
        const startedAt = store.info().startedAt;
        // Rows that name a service shop.js no longer has would only confuse, so an edited shop.js starts again too.
        const isOld = startedAt !== null && (Math.abs(env.now() - startedAt) > DEMO_LIFE || env.local.get(keys.made) !== env.print());
        if (isOld) await wipe();
        isNew = isOld || startedAt === null;
        if (isNew) await fill();
      });
      env.events.notice(store.info().notice);
      // What the filling writes is no news for the page, so it listens from the end of that on. A new demo has nothing to sweep up.
      if (!isNew) {
        store.onChange(noteChange);
        root.setTimeout(sweep, 0);
      }
      every(SWEEP_EVERY, function () { if (isVisible()) sweep(); });
      loadRest().catch(function () {}); // not waited for: the first screen has what it reads. A call that needs it says so
    }

    async function wipe() {
      await gateway.reset();
      await files.reset();
      await store.reset();
      configText = null;
      config = base;
    }

    /* Answers as soon as today and the next days are there. The past of the shop comes while the page is idle. */
    async function fill() {
      env.local.set(keys.made, env.print());
      const ctx = await context({ kind: "system" });
      await new Promise(function (first) {
        filling = root.CoreSeed.fill(ctx, { onFirst: first }).catch(report).then(function () { // a demo without sample activity still books and sells
          filling = null;
          store.onChange(noteChange);
          first();
        });
      });
    }

    /* An operation that reads what is not there yet waits for it. Nothing answers from a half-filled shop. */
    async function untilFilled(ctx, op, args) {
      if (!root.CoreSeed.wait) return;
      const isWhole = await root.CoreSeed.wait(ctx, op, args);
      if (isWhole && filling) await filling;
    }

    /* What the cron does on a server: let go of what was left half done, renew, remind. */
    function sweep() {
      return call("sys.sweep", {}, null, { kind: "system" });
    }

    /* ---------- calling ---------- */

    async function call(op, args, session, auth) {
      busy += 1;
      try {
        /* A first screen's reads answer from FIRST_FILES. Should one of them ever reach into a file that is not
           there yet, it is asked again with all of them, and nobody hears of the first try. */
        if (!isWhole && !auth && FIRST_OPS.includes(op)) {
          const early = await answer(op, args, session, auth, true);
          if (early.ok || early.error.code !== "server") return early;
        }
        await loadRest();
        return await answer(op, args, session, auth, false);
      } catch (err) {
        if (err && err.plain) return failure("server", err.message); // a file did not load: the sentence says so
        report(err);
        return failure("server", SAY.server);
      } finally {
        busy -= 1;
        tellSoon();
      }
    }

    async function answer(op, args, session, auth, isEarly) {
      const ctx = await context(auth);
      if (isEarly) ctx.log = function () {};
      if (!auth) {
        ctx.auth = await root.CoreOps.whoIs(ctx, session ? session.token() : null);
        if (session && session.token() && ctx.auth.kind === "public") env.ended(session, session.token());
      }
      const sent = overTheWire(args);
      await untilFilled(ctx, op, sent);
      return overTheWire(await root.CoreOps.call(ctx, op, sent));
    }

    /* ---------- telling the page ---------- */

    function noteChange(change) {
      change.tables.forEach(function (name) { waiting.add(name); });
      if (!change.elsewhere) waitingElsewhere = false;
      env.events.notice(change.notice);
      tellSoon();
    }

    /* One operation can commit several times. The page hears about it once, when it is done. */
    function tellSoon() {
      if (telling || busy > 0 || waiting.size === 0) return;
      telling = true;
      root.setTimeout(tell, 0);
    }

    async function tell() {
      const tables = Array.from(waiting);
      const detail = { elsewhere: waitingElsewhere };
      waiting = new Set();
      waitingElsewhere = true;
      telling = false;
      if (tables.some(function (name) { return CATALOG_TABLES.includes(name); })) await env.catalog.refresh(detail);
      const names = new Set();
      tables.forEach(function (table) { (TABLE_EVENTS[table] || []).forEach(function (name) { names.add(name); }); });
      EVENTS.forEach(function (name) { if (names.has(name)) env.events.emit(name, detail); });
    }

    return {
      open: open,
      call: call,
      /* Payments: the stand-in for the customer in the payment step. */
      finish: function (intentId, outcome) { return gateway.finish(intentId, outcome); },
      /* The full shop, private parts too: this page is the shop's server. */
      shopFrom: function () { return config; },
      shown: sweep
    };
  }

  // ---------------------------------------------------------------------
  // 6. Calling: which operations read, and what a write changes
  // ---------------------------------------------------------------------

  /* Only these may be sent a second time without being asked. Everything not named here is a write. */
  const READS = ["catalog.get", "slots.day", "slots.days", "slots.next", "quote.get", "queue.get", "order.times", "order.get", "gift.check", "gift.open",
    "purchase.get", "pay.link",
    "manage.get", "wait.get", "account.me", "account.again", "gallery.get", "staff.me",
    "admin.today", "admin.calendar", "admin.booking.get", "admin.checkout.get", "admin.clients", "admin.client.get", "admin.orders", "admin.order.get",
    "admin.stock", "admin.queue", "admin.waits", "admin.voucher.look", "admin.catalog.get", "admin.vouchers", "admin.money",
    "admin.money.mine", "admin.payments", "admin.messages", "admin.staff", "admin.audit", "admin.plans", "admin.status"];

  /* Live: the first line that fits says which events a write fires. A demo knows from the tables. */
  const WRITE_EVENTS = [
    [/^book\.start$|^wait\.(join|leave)$/, ["booking"]],
    [/^manage\./, ["booking", "account"]],
    [/^order\./, ["order"]],
    [/^(gift|pack|plan|code)\.start$|^purchase\./, ["account"]],
    [/^pay\./, ["booking", "order", "account"]],
    [/^admin\.(booking|block|day|visit|wait)\./, ["booking"]],
    [/^admin\.order\./, ["order"]],
    [/^admin\.(checkout|refund|fee|voucher)/, ["booking", "order", "account"]],
    [/^admin\.(client|clients|purchase|credit|plan)\./, ["account"]],
    [/^account\.(?!link$|open$|out$)/, ["account"]]
  ];
  const CATALOG_WRITES = /^admin\.(catalog\.save|stock\.set|queue\.|order\.|voucher\.redeem)|^order\.|^pay\.settle$/;

  function makeLive(env) {
    let live = null;
    return {
      open: async function () {
        await loadScripts(LIVE_FILES, env.base);
        live = root.CoreLive.make(env.shop, { fetch: env.fetch, sentence: sentenceFor });
      },
      call: async function (op, args, session) {
        const token = session ? session.token() : null;
        let result = await live.call(op, args, token);
        if (!result.ok && result.error.code === "server" && READS.includes(op)) {
          await wait(READ_AGAIN_AFTER);
          result = await live.call(op, args, token);
        }
        if (result.ok && !READS.includes(op)) root.setTimeout(function () { tell(op); }, 0);
        return result;
      },
      shopFrom: function (publicShop) { return mergeShop(env.shop, publicShop); },
      shown: function () { return env.catalog.isOld() ? env.catalog.refresh({ elsewhere: true }) : null; }
    };

    async function tell(op) {
      if (CATALOG_WRITES.test(op)) await env.catalog.refresh({ elsewhere: false });
      const found = WRITE_EVENTS.find(function (line) { return line[0].test(op); });
      if (found) found[1].forEach(function (name) { env.events.emit(name); });
    }
  }

  /* The server answers with the public part of the shop only. A field a site added for itself in
     shop.js (a photo, a line of text) is not in it, so the answer is laid over shop.js, thing by thing. */
  function mergeShop(base, fresh) {
    const out = Object.assign({}, base);
    Object.keys(fresh || {}).forEach(function (key) {
      if (key === "index" || key === "live") return;
      out[key] = Array.isArray(fresh[key]) && Array.isArray(base[key]) ? mergeList(base[key], fresh[key]) : fresh[key];
    });
    delete out.index; // normalize makes it again
    try {
      return freeze(root.CoreEngine.normalize(copy(out)));
    } catch (err) {
      report(err);
      return base;
    }
  }

  function mergeList(base, fresh) {
    return fresh.map(function (thing) {
      if (!isObject(thing) || !given(thing.id)) return thing;
      const mine = base.find(function (one) { return isObject(one) && one.id === thing.id; });
      return mine ? Object.assign({}, mine, thing) : thing;
    });
  }

  // ---------------------------------------------------------------------
  // 7. The catalog: the shop, the stock and the live line as they are now
  // ---------------------------------------------------------------------

  function makeCatalog(env) {
    let current = env.shop;
    let shownText = null;       // the shop the page has been given, as text
    let answer = null;
    let readAt = 0;
    let running = null;
    let again = null;           // a change that came in while the catalog was being read
    let isTelling = false;      // the listeners of "line_read" are hearing about it now

    /* The line without the moment it was read, to see whether it changed. */
    function lineText(line) {
      if (!isObject(line)) return textOf(line);
      const plain = Object.assign({}, line);
      delete plain.readAt;
      return textOf(plain);
    }

    function tellRead(detail, at) {
      isTelling = true;
      env.events.emit("line_read", Object.assign({}, detail, { at: at }));
      isTelling = false;
    }

    function take(result, detail) {
      const before = answer;
      const shop = env.backend().shopFrom(result.shop);
      const shopText = textOf(shop);
      if (shownText === null) shownText = textOf(env.shop);
      const isNewShop = shopText !== shownText;
      if (isNewShop) current = shop;
      shownText = shopText;
      readAt = env.now();
      const line = isObject(result.line) ? Object.assign({}, result.line, { readAt: readAt }) : result.line;
      answer = freeze(Object.assign({}, result, { shop: current, line: line }));
      if (isNewShop) env.events.emit("catalog", detail);
      if (before && textOf(before.stock) !== textOf(answer.stock)) env.events.emit("stock", detail);
      if (before && lineText(before.line) !== lineText(line)) env.events.emit("line", detail);
      if (isObject(line)) tellRead(detail, readAt);
      return answer;
    }

    async function read(detail) {
      const result = await env.run("catalog.get", {});
      if (result.ok) return take(result, detail);
      return result;
    }

    /* Several changes at once make one or two reads, and everyone who asked gets the last one. */
    function refresh(detail) {
      const about = detail || { elsewhere: false };
      if (running) {
        again = again && !about.elsewhere ? about : again || about;
        return running;
      }
      running = (async function () {
        try {
          let result = await read(about);
          while (again) {
            const next = again;
            again = null;
            result = await read(next);
          }
          return result;
        } finally {
          running = null;
        }
      })();
      return running;
    }

    return {
      shop: function () { return current; },
      get: function () { return running || (answer ? Promise.resolve(answer) : refresh()); },
      refresh: refresh,
      isOld: function () { return env.now() - readAt > CATALOG_LIFE; },
      isTelling: function () { return isTelling; },
      /* A fresh reading of the line, from the timer or from core.line(). quietly: a handler of "line_read" asked for it. */
      takeLine: function (line, quietly) {
        const plain = Object.assign({}, line);
        delete plain.ok;
        const isNews = !!answer && lineText(plain) !== lineText(answer.line);
        if (answer) answer = freeze(Object.assign({}, answer, { line: plain })); // else the page only ever asked for the line
        if (isNews) env.events.emit("line", { elsewhere: true });
        if (!quietly) tellRead({ elsewhere: true }, line.readAt);
      }
    };
  }

  // ---------------------------------------------------------------------
  // 8. Link tokens: #m= #in= #o= #g= #p= #w= #c=
  // ---------------------------------------------------------------------

  const MARKS = { m: "m", manage: "m", in: "in", sign_in: "in", o: "o", order: "o", g: "g", purchase: "g", gift: "g", p: "p", pay: "p", w: "w", wait: "w",
    c: "c", card: "c" }; // c: the code of a gift card, in the message to the person who got it

  /* A token opens someone's booking to whoever holds it. So it leaves the address bar (and the
     history) at once, and is kept for this page in this tab only: a reload works, another visitor
     of the same device finds nothing. */
  function makeTokens(env) {
    const held = new Map();

    function keyOf(mark) {
      return env.prefix + "token:" + mark + ":" + (root.location ? root.location.pathname : "");
    }

    function readAddress() {
      const place = root.location;
      if (!place || !place.hash || place.hash.length < 2) return;
      const left = [];
      let found = false;
      place.hash.slice(1).split("&").forEach(function (piece) {
        const at = piece.indexOf("=");
        const mark = at > 0 ? piece.slice(0, at) : "";
        if (!Object.values(MARKS).includes(mark)) { left.push(piece); return; }
        found = true;
        const token = piece.slice(at + 1);
        // Anything that can not be a token is dropped here and is never shown or sent.
        if (!/^[A-Za-z0-9_-]{16,200}$/.test(token)) return;
        held.set(mark, token);
        env.session.set(keyOf(mark), token);
      });
      if (found) cleanAddress(place.pathname + place.search + (left.length ? "#" + left.join("&") : ""));
    }

    return {
      get: function (name) {
        if (!Object.prototype.hasOwnProperty.call(MARKS, name)) throw new Error("core.token: there is no link called " + name);
        readAddress();
        const mark = MARKS[name];
        return held.get(mark) || env.session.get(keyOf(mark)) || null;
      },
      forget: function (mark) {
        held.delete(mark);
        env.session.remove(keyOf(mark));
      }
    };
  }

  function cleanAddress(address) {
    try {
      root.history.replaceState(root.history.state, "", address);
    } catch (err) {
      root.location.hash = ""; // a page opened inside another one may not be allowed to
    }
  }

  // ---------------------------------------------------------------------
  // 9. Small things kept on this device
  // ---------------------------------------------------------------------

  const PERSONAL_NAMES = ["email", "phone", "address", "postal", "contact", "client", "firstname", "lastname", "plate"];
  const EMAIL_SHAPE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  const PHONE_SHAPE = /^\s*\+?[\d\s().-]{10,20}\s*$/;

  function looksPersonal(value) {
    if (typeof value === "string") {
      if (EMAIL_SHAPE.test(value)) return true;
      return PHONE_SHAPE.test(value) && value.replace(/\D/g, "").length >= 10;
    }
    if (Array.isArray(value)) return value.some(looksPersonal);
    if (!isObject(value)) return false;
    return Object.keys(value).some(function (key) {
      return (given(value[key]) && PERSONAL_NAMES.includes(key.toLowerCase())) || looksPersonal(value[key]);
    });
  }

  function makeKeep(env) {
    const key = env.prefix + "keep";
    const MOST = 8000; // letters for one value. This is for "last order", not for a copy of the menu

    function readAll() {
      const saved = readJson(env.local, key);
      return isObject(saved) ? saved : {};
    }

    const keep = {
      /* true when it was kept. Contact details are refused unless the customer ticked "remember me". */
      remember: function (name, value, options) {
        const all = readAll();
        const mayBePersonal = !!options && options.personal === true;
        if (!given(value)) {
          delete all[String(name)];
          env.local.set(key, JSON.stringify(all));
          return true;
        }
        const text = JSON.stringify(value);
        if (text === undefined || text.length > MOST) return false;
        if (!mayBePersonal && (PERSONAL_NAMES.includes(String(name).toLowerCase()) || looksPersonal(value))) return false;
        // Object.assign and not all[name], so that a name like "__proto__" is only a name.
        env.local.set(key, JSON.stringify(Object.assign(Object.create(null), all, { [String(name)]: value })));
        return true;
      },
      recall: function (name) {
        const all = readAll();
        return Object.prototype.hasOwnProperty.call(all, String(name)) ? all[String(name)] : null;
      },
      /* forget("lastOrder") drops that one, forget() everything. A name that turns out to be missing drops nothing. */
      forget: function (name) {
        if (arguments.length === 0) env.local.remove(key);
        else if (given(name)) keep.remember(name, null);
      }
    };
    return keep;
  }

  // ---------------------------------------------------------------------
  // 10. The payment step
  // ---------------------------------------------------------------------

  const STRIPE_HOST = "https://js.stripe.com";
  // The release of Stripe.js that belongs to the version of Stripe's interface the server uses.
  const STRIPE_SCRIPT = STRIPE_HOST + "/endive/stripe.js";
  const STRIPE_WAIT = 20 * SECOND;
  const GOOD_STATES = ["succeeded", "authorized", "processing"];
  const RETURN_NAMES = ["payment_intent", "payment_intent_client_secret", "setup_intent", "setup_intent_client_secret", "redirect_status", "source_type"];

  const PAY_TEXT = {
    preview_title: "Payment preview",
    // The line every preview has, and why there is no card field. One note is enough for both.
    preview_note: PREVIEW_LINE + " No card is asked for: on the live site, the card field from Stripe appears here.",
    setup_now: "Your card is kept on file. Nothing is charged now.",
    outcome_title: "Try how it looks when",
    outcome_ok: "The payment goes through",
    outcome_declined: "The card is declined",
    outcome_bank: "The bank asks for approval",
    bank_asked: "Your bank asks you to approve this payment. This is a preview: press the button again, and it is approved."
  };

  let stripeScript = null;

  function loadStripe() {
    if (typeof root.Stripe === "function") return Promise.resolve();
    if (stripeScript) return stripeScript;
    stripeScript = new Promise(function (resolve, reject) {
      const tag = root.document.createElement("script");
      function failed() {
        stripeScript = null;
        if (tag.parentNode) tag.parentNode.removeChild(tag);
        reject(plainError(SAY.stripe));
      }
      tag.onload = function () { if (typeof root.Stripe === "function") resolve(); else failed(); };
      tag.onerror = failed;
      tag.async = true;
      tag.src = STRIPE_SCRIPT;
      root.document.head.appendChild(tag);
    });
    return stripeScript;
  }

  /* pay.settle in the words of the page: ok is true only when there is nothing left for the customer to do.
     `final` on an error means this payment is over: start again, there is no second try. */
  function readSettled(answer) {
    if (!answer.ok) return answer;
    if (GOOD_STATES.includes(answer.status)) return answer;
    const why = [(answer.failure || {}).message, answer.message].find(isSentence);
    const error = { code: "payment_failed", message: why || SAY.failed, field: null, final: ["failed", "canceled"].includes(answer.status) };
    if (answer.status === "needs_action") error.code = "needs_action";
    if (answer.status === "undone") Object.assign(error, { code: "slot_taken", message: why || SAY.undone, final: true });
    return Object.assign({}, answer, { ok: false, error: error });
  }

  function makePay(env) {
    const keptKey = env.prefix + "paying";
    let step = null; // the one payment step on the page

    function settle(payment) {
      return env.run("pay.settle", { paymentId: payment.id, token: payment.token });
    }

    /* Asking where a payment stands is the one write that is sent again by itself: it only looks and
       writes down, and the customer has just paid. */
    async function settleSurely(payment) {
      const first = await settle(payment);
      if (first.ok || !["server", "not_ready"].includes(first.error.code)) return first;
      await wait(SETTLE_AGAIN_AFTER);
      return settle(payment);
    }

    /* ---------- mount ---------- */

    async function mount(place, payment, options) {
      const opts = options || {};
      if (!place || typeof place.appendChild !== "function") throw new Error("core.pay.mount: needs an element of the page");
      if (!isObject(payment) || !payment.id || !payment.token) return failure("bad_request", SAY.noPayment);
      if (step && step.busy) return failure("conflict", SAY.busy);
      unmount();
      const mine = { payment: payment, place: place, node: null, busy: null, done: null, paid: false, stripe: null, elements: null, element: null, keep: opts.keep, text: PAY_TEXT, bankAsked: false };
      step = mine;
      if (env.isLive) return mountLive(mine, opts);
      return mountDemo(mine, opts);
    }

    function unmount() {
      if (!step) return;
      const old = step;
      step = null;
      if (old.element) {
        try {
          old.element.destroy();
        } catch (err) {
          // Stripe refuses when the element is already gone from the page.
        }
      }
      if (old.node && old.node.parentNode) old.node.parentNode.removeChild(old.node);
    }

    function mountDemo(mine, opts) {
      const text = Object.assign({}, PAY_TEXT, opts.text);
      mine.text = text;
      const node = el("div", "c-paystep c-paystep--preview");
      const box = stayInside(el("fieldset", "c-paystep__box"));
      // Inside a part that has its own heading the box is only named, not headed a second time.
      if (opts.legend === false) box.setAttribute("aria-label", text.preview_title);
      else box.appendChild(stayInside(el("legend", "c-paystep__title", text.preview_title)));
      const rows = Array.isArray(mine.payment.summary) ? mine.payment.summary : [];
      if (rows.length && opts.summary !== false) box.appendChild(summaryList(rows, mine.payment, text));
      // One note, in the site's words or in ours. It can be styled and reworded, and not be left out.
      box.appendChild(el("p", "c-paystep__note", String(text.preview_note || "").trim() || PAY_TEXT.preview_note));
      if (wantsOutcomes()) box.appendChild(outcomeChoices(mine, text));
      node.appendChild(box);
      mine.node = node;
      empty(mine.place);
      mine.place.appendChild(node);
      return { ok: true };
    }

    /* A browser never makes a fieldset or its legend narrower than its longest word, whatever the box around it is.
       With large text they would stick out of it. */
    function stayInside(node) {
      if (node.style) Object.assign(node.style, { minWidth: "0", maxWidth: "100%", boxSizing: "border-box", overflowWrap: "anywhere" });
      return node;
    }

    function summaryList(rows, payment, text) {
      const list = el("dl", "c-paystep__rows");
      // An unpaid bill of a plan is charged to the new card at once. Then the terms say so, and not that nothing is.
      const terms = (payment.sentences || {}).now;
      const cardWords = terms && /\d/.test(terms) ? terms : text.setup_now;
      rows.forEach(function (row) {
        const line = el("div", "c-paystep__row");
        // The row that stands for the card to be saved. It is not saved yet, and there is no amount to it.
        const isCard = payment.mode === "setup" && row.cents === 0;
        line.appendChild(el("dt", "c-paystep__label", isCard ? cardWords : row.label));
        if (!isCard) line.appendChild(el("dd", "c-paystep__amount", root.CoreEngine.money(row.cents, env.catalog.shop())));
        list.appendChild(line);
      });
      return list;
    }

    function wantsOutcomes() {
      return !!root.location && new URLSearchParams(root.location.search).has("outcomes");
    }

    /* So that every site's error states can be looked at. */
    function outcomeChoices(mine, text) {
      const box = el("fieldset", "c-paystep__outcomes");
      box.appendChild(el("legend", "c-paystep__outcomes-title", text.outcome_title));
      [["ok", text.outcome_ok], ["declined", text.outcome_declined], ["needs_bank", text.outcome_bank]].forEach(function (choice) {
        const label = el("label", "c-paystep__outcome");
        const input = el("input");
        input.setAttribute("type", "radio");
        input.setAttribute("name", "c-outcome-" + mine.payment.id);
        input.setAttribute("value", choice[0]);
        input.checked = choice[0] === "ok";
        input.addEventListener("change", function () { if (input.checked) mine.outcome = choice[0]; });
        label.appendChild(input);
        label.appendChild(el("span", "", choice[1]));
        box.appendChild(label);
      });
      return box;
    }

    async function mountLive(mine, opts) {
      const node = el("div", "c-paystep");
      mine.node = node;
      empty(mine.place);
      mine.place.appendChild(node);
      try {
        const catalog = await env.catalog.get();
        const fromServer = catalog.ok && catalog.pay ? catalog.pay.stripeKey : null;
        const key = fromServer || env.shop.live.stripeKey;
        // Never anything but a publishable key: a mistake in the settings must not put a secret on a page.
        if (typeof key !== "string" || !key.startsWith("pk_") || !mine.payment.clientSecret) throw plainError(SAY.noStripe);
        await loadStripe();
        if (step !== mine) return failure("conflict", SAY.noStep);
        mine.stripe = root.Stripe(key);
        const settings = { clientSecret: mine.payment.clientSecret };
        if (opts.appearance) settings.appearance = opts.appearance;
        if (opts.fonts) settings.fonts = opts.fonts;
        mine.elements = mine.stripe.elements(settings);
        mine.element = mine.elements.create("payment");
        await elementReady(mine.element, node);
        if (step !== mine) return failure("conflict", SAY.noStep);
        return { ok: true };
      } catch (err) {
        if (step === mine) unmount();
        return failure("server", err && err.plain ? err.message : SAY.stripe);
      }
    }

    function elementReady(element, node) {
      return new Promise(function (resolve, reject) {
        const timer = root.setTimeout(function () { reject(plainError(SAY.stripe)); }, STRIPE_WAIT);
        element.on("ready", function () { root.clearTimeout(timer); resolve(); });
        element.on("loaderror", function () { root.clearTimeout(timer); reject(plainError(SAY.stripe)); });
        element.mount(node);
      });
    }

    /* ---------- confirm ---------- */

    function confirm() {
      if (!step) return Promise.resolve(failure("not_ready", SAY.noStep));
      const mine = step;
      if (mine.done) return Promise.resolve(mine.done);
      // A second press while the first is on its way gets the first one's answer. Nothing is sent twice.
      if (mine.busy) return mine.busy;
      mine.busy = (env.isLive ? confirmLive(mine) : confirmDemo(mine)).then(function (result) {
        if (result.ok || (result.error && result.error.final)) mine.done = result;
        return result;
      }, function (err) {
        report(err);
        return failure("server", SAY.server);
      }).finally(function () { mine.busy = null; });
      return mine.busy;
    }

    async function confirmDemo(mine) {
      const wanted = mine.outcome || "ok";
      // Live, the bank's window opens and the customer approves there. Here the second press stands for that.
      const outcome = wanted === "needs_bank" && mine.bankAsked ? "ok" : wanted;
      try {
        if (!mine.paid) await env.backend().finish(mine.payment.intentId, outcome);
        mine.bankAsked = outcome === "needs_bank";
        if (outcome === "ok") mine.paid = true;
      } catch (err) {
        // It can not be finished any more, for example because it lapsed. pay.settle says so in plain words.
        if (!err || err.code !== "gateway") throw err;
      }
      const result = readSettled(await settleSurely(mine.payment));
      if (!result.ok && result.error.code === "needs_action") result.error.message = mine.text.bank_asked;
      return result;
    }

    async function confirmLive(mine) {
      if (!mine.elements) return failure("not_ready", SAY.noStep);
      if (!mine.paid) {
        keep(mine.payment, mine.keep);
        const answer = await askStripe(mine);
        if (answer.error) {
          const known = await afterStripeError(mine, answer.error);
          if (known) return known;
        }
        mine.paid = true;
      }
      const result = readSettled(await settleSurely(mine.payment));
      if (result.ok || result.error.final) env.session.remove(keptKey);
      return result;
    }

    async function askStripe(mine) {
      const request = { elements: mine.elements, confirmParams: { return_url: returnAddress() }, redirect: "if_required" };
      try {
        return await (mine.payment.mode === "setup" ? mine.stripe.confirmSetup(request) : mine.stripe.confirmPayment(request));
      } catch (err) {
        return { error: { type: "api_connection_error" } };
      }
    }

    /* Null when the payment turns out to have gone through already: the caller settles it. */
    async function afterStripeError(mine, error) {
      const intent = error.payment_intent || error.setup_intent || {};
      if (["succeeded", "requires_capture", "processing"].includes(intent.status)) return null;
      // The form is not complete. Stripe has marked the field, and nothing was sent to the bank.
      if (error.type === "validation_error") return failure("bad_request", isSentence(error.message) ? error.message : SAY.failed);
      // The server counts declines, so it is told. Stripe's sentence is the more exact one.
      const settled = readSettled(await settle(mine.payment));
      if (settled.ok) return settled;
      const isCard = error.type === "card_error" && isSentence(error.message);
      if (settled.status === undefined) return failure("payment_failed", isCard ? error.message : SAY.failed);
      if (isCard && !settled.error.final) settled.error.message = error.message;
      if (settled.error.final) env.session.remove(keptKey);
      return settled;
    }

    /* ---------- back from the bank ---------- */

    /* This page, without a token and without what an earlier return left behind. */
    function returnAddress() {
      const url = new URL(root.location.href);
      url.hash = "";
      RETURN_NAMES.forEach(function (name) { url.searchParams.delete(name); });
      return url.href;
    }

    /* What is needed to pick the payment up again after the bank's page. Never the client secret:
       Stripe puts that in the address itself. `mine` is what the page asked to have back (mount's `keep`), and `page`
       what its place in the history held: the bank brings the customer to a new one. */
    function keep(payment, mine) {
      env.session.set(keptKey, JSON.stringify({
        kept: mine || null, page: pageState(),
        id: payment.id, token: payment.token, mode: payment.mode, amountCents: payment.amountCents, holdCents: payment.holdCents,
        summary: payment.summary, sentences: payment.sentences, intent: intentOf(payment.clientSecret)
      }));
    }

    function pageState() {
      try {
        JSON.stringify(root.history.state);
        return root.history.state || null;
      } catch (err) {
        return null; // something a page can hold and text can not
      }
    }

    function restorePage(state) {
      if (!state || root.history.state) return;
      try {
        root.history.replaceState(state, "");
      } catch (err) {
        // A page inside another one may not be allowed to. It opens as on a first visit.
      }
    }

    function intentOf(secret) {
      return String(secret || "").split("_secret")[0];
    }

    /* Call once on load. Null when this is an ordinary visit. */
    async function resume() {
      if (!root.location || !root.location.search) return null;
      const url = new URL(root.location.href);
      const intent = url.searchParams.get("payment_intent") || url.searchParams.get("setup_intent");
      const secret = url.searchParams.get("payment_intent_client_secret") || url.searchParams.get("setup_intent_client_secret");
      if (!intent) return null;
      RETURN_NAMES.forEach(function (name) { url.searchParams.delete(name); });
      cleanAddress(url.pathname + url.search + url.hash);
      if (!env.isLive) return null;
      const kept = readJson(env.session, keptKey);
      // Opened in another tab or browser by the bank's app. The webhook finishes it there.
      if (!isObject(kept) || kept.intent !== intent) return failure("not_ready", SAY.checking);
      restorePage(kept.page);
      const result = Object.assign({}, readSettled(await settleSurely(kept)), { kept: kept.kept || null });
      if (result.ok || result.error.final) {
        env.session.remove(keptKey);
        return result;
      }
      // The bank said no. The same payment can be tried again, so the page gets what it needs for that.
      const payment = Object.assign({}, kept, { clientSecret: secret });
      ["intent", "kept", "page"].forEach(function (name) { delete payment[name]; });
      return Object.assign({}, result, { payment: payment });
    }

    /* ---------- leaving without paying ---------- */

    const SUBJECTS = {
      booking: { get: "manage.get", cancel: "manage.cancel" },
      order: { get: "order.get", cancel: "order.cancel" },
      purchase: { get: "purchase.get", cancel: "purchase.cancel" }
    };
    const leaving = new Map(); // payment id -> the answer, or the one on its way

    /* Someone goes back to the form, or to another page: the time or the stock kept for them is free again at once, and
       not after ten minutes. `started` is what the *.start answered, or what core.pay.resume() gave back. Pressed twice
       it is done once. Nothing that was paid, held or is on its way is touched, and `left` is false then. */
    function leave(started) {
      const thing = unpaidThing(started);
      if (!thing) return Promise.resolve({ ok: true, left: false });
      const id = thing.payment.id;
      const isOpen = step && step.payment.id === id;
      if (isOpen && step.busy) return Promise.resolve(failure("conflict", SAY.busy));
      if (isOpen) unmount();
      if (!leaving.has(id)) {
        const answer = giveUp(thing).then(function (result) {
          if (!result.ok) leaving.delete(id); // not known, so it can be pressed again
          return result;
        }, function (err) {
          report(err);
          leaving.delete(id);
          return failure("server", SAY.server);
        });
        leaving.set(id, answer);
      }
      return leaving.get(id);
    }

    /* What the payment is for, or null when there is nothing that waits for money. */
    function unpaidThing(started) {
      if (!isObject(started) || !isObject(started.payment) || !started.payment.id || !started.payment.token) return null;
      const kept = isObject(started.kept) ? started.kept : started;
      const named = { booking: "booking", order: "order", purchase: "purchase", gift: "purchase", pack: "purchase", plan: "purchase", code: "purchase" };
      const kind = Object.keys(SUBJECTS).find(function (name) { return isObject(started[name]); }) ||
        (Object.prototype.hasOwnProperty.call(named, kept.what) ? named[kept.what] : null);
      const token = started.token || kept.token;
      return kind && token ? { kind: kind, token: token, payment: started.payment } : null;
    }

    async function giveUp(thing) {
      const ops = SUBJECTS[thing.kind];
      // The money first. The bank may have said yes a moment ago, in another tab or on a page of its own.
      const settled = await settle(thing.payment);
      if (settled.ok && GOOD_STATES.includes(settled.status)) return { ok: true, left: false, paid: settled };
      if (!settled.ok && ["server", "rate_limited"].includes(settled.error.code)) return settled;
      const seen = await env.run(ops.get, { token: thing.token });
      if (!seen.ok) return seen;
      const isGone = function (one) { return ["expired", "cancelled"].includes((one || {}).status); };
      if (isGone(seen[thing.kind])) return { ok: true, left: true };
      if ((seen[thing.kind] || {}).status !== "pending") return { ok: true, left: false };
      // unpaid: money that comes in at this very moment is not sent back with a fee. The thing stands then.
      const done = await env.run(ops.cancel, { token: thing.token, unpaid: true });
      if (!done.ok) return done;
      const now = done[thing.kind];
      if (!isGone(now)) {
        const stands = { ok: true, left: false, message: done.message || null };
        return (now || {}).status === "pending" ? stands : Object.assign(stands, { paid: { ok: true, status: "succeeded", [thing.kind]: now } });
      }
      const kept = readJson(env.session, keptKey);
      if (isObject(kept) && kept.id === thing.payment.id) env.session.remove(keptKey);
      return { ok: true, left: true };
    }

    return {
      mount: mount,
      confirm: confirm,
      unmount: unmount,
      leave: leave,
      resume: resume,
      link: function (token) { return env.run("pay.link", { token: token }); },
      linkStart: function (token, tipCents) { return env.run("pay.link.start", given(tipCents) ? { token: token, tipCents: tipCents } : { token: token }); }
    };
  }

  // ---------------------------------------------------------------------
  // 11. A calendar file
  // ---------------------------------------------------------------------

  function icsText(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
  }

  /* 20270105T170000Z. In UTC, so it is right on a phone in any time zone. */
  function icsTime(ms) {
    return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  }

  /* A line is at most 75 bytes. A longer one goes on after a line break and a space, and no letter is cut in two. */
  function icsFold(line) {
    const encoder = new TextEncoder();
    const pieces = [];
    let piece = "";
    let size = 0;
    for (const letter of line) {
      const bytes = encoder.encode(letter).length;
      if (size + bytes > 75) {
        pieces.push(piece);
        piece = "";
        size = 1; // the space it starts with
      }
      piece += letter;
      size += bytes;
    }
    pieces.push(piece);
    return pieces.join("\r\n ");
  }

  function addressText(address) {
    if (!isObject(address)) return "";
    const town = [address.region, address.postal].filter(Boolean).join(" ");
    return [address.line1, address.line2, address.city, town].filter(Boolean).join(", ");
  }

  function icsTimes(booking, shop) {
    const E = root.CoreEngine;
    const date = E.time.parts(booking.start, shop.tz).date;
    // Catering without an hour starts when the day does. A box picked up at half past ten is half past ten.
    if (booking.mode === "day" && booking.start === E.time.toMs(date, 0, shop.tz)) {
      // The whole day in the shop's zone, whatever zone the phone is in.
      const plain = function (day) { return day.replace(/-/g, ""); };
      return ["DTSTART;VALUE=DATE:" + plain(date), "DTEND;VALUE=DATE:" + plain(E.time.addDays(date, 1))];
    }
    return ["DTSTART:" + icsTime(booking.start), "DTEND:" + icsTime(booking.end || booking.start + HOUR)];
  }

  const PICKUP_LONG = 15 * MINUTE;

  /* An order has a number instead of a reference, and one moment instead of a start and an end. Numbers begin again
     every day, so the day is part of what the entry is known by. */
  function orderEntry(order, shop) {
    const at = order.readyAt || order.pickupAt;
    return { ref: "order-" + order.number + "-" + root.CoreEngine.time.parts(at, shop.tz).date, title: "Order " + order.number,
      start: at, end: at + PICKUP_LONG, lines: order.lines, status: order.status };
  }

  /* words: { title, note } in the page's own language. The title is what the calendar shows, the note what is inside. */
  function calendarFile(row, shop, nowMs, words) {
    const own = words || {};
    const isOrder = isObject(row) && !row.ref && given(row.number) && given(row.readyAt || row.pickupAt);
    const booking = isOrder ? orderEntry(row, shop) : row;
    if (!isObject(booking) || !booking.ref || !given(booking.start)) throw new Error("core.ics: needs a booking or an order");
    const lines = (booking.lines || []).map(function (line) { return (line.qty > 1 ? line.qty + " x " : "") + line.name; });
    const about = [
      lines.join(", "),
      booking.resourceName ? "With: " + booking.resourceName : "",
      booking.title || "Booking " + booking.ref,
      shop.phoneLabel || shop.phone || ""
    ].filter(Boolean).join("\n");
    const where = addressText(booking.address) || addressText(shop.address);
    const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Business core//Booking//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      // The same booking always has the same UID, so a moved one replaces the old entry.
      // SEQUENCE has to grow for that. The minute the file was made does, and nothing else about it is known to a customer's page.
      "UID:" + icsText(booking.ref + "@" + shop.id), "DTSTAMP:" + icsTime(nowMs), "SEQUENCE:" + Math.floor(nowMs / MINUTE)]
      .concat(icsTimes(booking, shop), ["SUMMARY:" + icsText(own.title || shop.name), "DESCRIPTION:" + icsText(own.note || about)],
        where ? ["LOCATION:" + icsText(where)] : [],
        ["STATUS:" + (booking.status === "cancelled" ? "CANCELLED" : "CONFIRMED"), "END:VEVENT", "END:VCALENDAR"]);
    return "data:text/calendar;charset=utf-8," + encodeURIComponent(out.map(icsFold).join("\r\n") + "\r\n");
  }

  // ---------------------------------------------------------------------
  // 12. A photo: made small, turned upright, and without what a phone writes into it
  // ---------------------------------------------------------------------

  const PHOTO_SIDE = 1600;

  /* A file as an input gives it -> { type, base64 }, ready for an operation, or the refusal in words. Drawing it again
     is what takes the place it was taken out of it: only the picture itself is on the canvas. */
  async function photo(file) {
    try {
      const canvas = await drawnSmall(file);
      const small = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/jpeg", 0.85); });
      canvas.width = 0; // phones have little room for these and are slow to let go of them
      return { type: "image/jpeg", base64: await base64Of(small) };
    } catch (err) {
      return { ok: false, error: { code: "bad_request", message: SAY.picture, field: "file" } };
    }
  }

  async function drawnSmall(file) {
    const url = root.URL.createObjectURL(file);
    try {
      // An image element turns the picture the way the phone was held. It also reads what only this device can.
      const image = root.document.createElement("img");
      await new Promise(function (resolve, reject) {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const wide = image.naturalWidth, high = image.naturalHeight;
      if (!wide || !high) throw new Error("a picture without a size");
      const scale = Math.min(1, PHOTO_SIDE / Math.max(wide, high));
      const canvas = root.document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(wide * scale));
      canvas.height = Math.max(1, Math.round(high * scale));
      const page = canvas.getContext("2d");
      page.fillStyle = "#fff"; // a see-through picture would turn black
      page.fillRect(0, 0, canvas.width, canvas.height);
      page.imageSmoothingQuality = "high";
      page.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      root.URL.revokeObjectURL(url);
    }
  }

  function base64Of(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new root.FileReader();
      reader.onload = function () { resolve(String(reader.result).split(",")[1]); };
      reader.onerror = reject;
      reader.readAsDataURL(blob); // no picture (null) throws here
    });
  }

  // ---------------------------------------------------------------------
  // 13. Core.init
  // ---------------------------------------------------------------------

  const made = new WeakMap(); // one core per shop.js, however many scripts of the page ask for it

  function init(SHOP, options) {
    if (!root.CoreEngine) throw new Error("Core.init: load engine.js before the page's own script.");
    if (isObject(SHOP) && !options && made.has(SHOP)) return made.get(SHOP);
    const read = readShop(SHOP);
    const core = build(freeze(root.CoreEngine.normalize(read.shop)), freeze(read.shop), read.sample, options || {});
    if (!options) made.set(SHOP, core);
    return core;
  }

  /* core.admin("booking.status", args) and core.admin.booking.status(args) are the same call. */
  function byName(send, path, extras) {
    return new Proxy(() => undefined, {
      get: function (target, key) {
        // "then" too: a core that looks like a promise would be called by every await.
        if (typeof key !== "string" || ["then", "toJSON", "prototype", "constructor"].includes(key)) return undefined;
        if (!path && extras && Object.prototype.hasOwnProperty.call(extras, key)) return extras[key];
        return byName(send, path ? path + "." + key : key);
      },
      apply: function (target, self, args) {
        return path ? send(path, args[0]) : send(args[0], args[1]);
      }
    });
  }

  function build(shop, raw, sample, options) {
    const E = root.CoreEngine;
    const isLive = !!shop.live;
    const real = options.now || function () { return Date.now(); };
    const prefix = "core:" + shop.id + ":";
    const local = device("localStorage");
    const clock = isLive ? null : makeDemoClock(shop, local, prefix + "clock", real);
    const now = clock ? clock.now : real;
    const session = device("sessionStorage");
    const events = makeEvents();
    const people = { client: makeSession(local, local, prefix + "session", now), staff: makeSession(session, local, prefix + "staff", now) };

    const env = {
      shop: shop,                             // as engine.js reads it
      raw: raw,                               // as shop.js has it, with the stand-ins
      print: function () { return printOf(JSON.stringify(raw) + (clock ? clock.mark() : "")); }, prefix: prefix, isLive: isLive, now: now, base: options.base || null, fetch: options.fetch || null,
      local: local, session: session, events: events, run: run, ended: ended, catalog: null,
      backend: function () { return backend; }
    };
    env.catalog = makeCatalog(env);
    const backend = isLive ? makeLive(env) : makeDemo(env);
    const tokens = makeTokens(env);
    const keep = makeKeep(env);
    const pay = makePay(env);

    /* ---------- opening ---------- */

    let opening = null;

    function open() {
      if (!opening) {
        opening = backend.open().then(startWatching);
        opening.catch(function (err) {
          opening = null; // the next call tries again
          if (!err || !err.plain) report(err);
        });
      }
      return opening;
    }

    function startWatching() {
      if (root.document && root.document.addEventListener) {
        root.document.addEventListener("visibilitychange", function () {
          if (!isVisible()) return;
          backend.shown();
          lookAtLine(); // what is on the page is as old as the page was away
        });
      }
      if (root.addEventListener) {
        // Signed in or out in another tab.
        root.addEventListener("storage", function (event) {
          if (event.key === people.client.key || event.key === people.staff.key) events.emit("account", { elsewhere: true });
          if (clock && event.key === clock.key) clock.read();
        });
        root.addEventListener("online", lookAtLine);
      }
      every(POLL_EVERY, lookAtLine);
    }

    function lookAtLine() {
      if (events.count("line") + events.count("line_read") > 0 && isVisible()) readLine();
    }

    function sentenceOf(err) {
      return sentenceFor(err);
    }

    async function ready() {
      try {
        await open();
      } catch (err) {
        throw plainError(sentenceOf(err));
      }
      const catalog = await env.catalog.get();
      if (catalog.ok) return { ok: true };
      events.notice(catalog.error.message);
      return catalog;
    }

    /* ---------- calling ---------- */

    /* who: "client" (the default) or "staff": whose session goes along. */
    async function run(op, asked, who) {
      const args = withPlainTimes(asked);
      const person = people[who || "client"];
      try {
        await open();
      } catch (err) {
        return failure("server", sentenceOf(err));
      }
      const token = person.token();
      const result = inWords(await backend.call(op, args, person));
      if (result.ok) signedInBy(op, args, result);
      else if (result.error.code === "sign_in" && token) ended(person, token);
      return result;
    }

    function signedInBy(op, args, result) {
      if (op === "account.open") people.client.put(result.session);
      else if (op === "staff.open" || op === "staff.pin") people.staff.put(result.session, isObject(args) && args.keep === true);
      // This device is a counter tablet from now on, and no longer the owner who made it one.
      else if (op === "admin.station.open") people.staff.put(result.session, true);
      else return;
      events.emit("account");
    }

    /* A session that no longer works. Another call may have cleared it, or signed in again, in the meantime. */
    function ended(person, token) {
      if (person.token() !== token) return;
      person.clear();
      events.emit("account");
    }

    /* Signing out works without a connection too: this device forgets the session whatever the server says. */
    async function signOut(op, args, who) {
      const result = await run(op, args || {}, who);
      const was = people[who].token();
      people[who].clear();
      if (was) events.emit("account");
      return result.ok || result.error.code === "sign_in" ? { ok: true } : result;
    }

    async function readLine() {
      const quietly = env.catalog.isTelling(); // a handler of "line_read" that asks again must not set itself off
      const line = await run("queue.get", {});
      if (!line.ok) return line;
      line.readAt = now();
      env.catalog.takeLine(line, quietly);
      return line;
    }

    /* The console looks for free times by the staff's own rules (no lead time, a year ahead). The operations are
       the public ones, and it is the staff session that makes the difference: core.admin.slots(q), .days(q), .next(q). */
    const FOR_STAFF = { "admin.slots": "slots.day", "admin.days": "slots.days", "admin.next": "slots.next" };

    function staffCall(area) {
      return function (name, args) {
        const op = area + name;
        if (op === "staff.out") return signOut(op, args, "staff");
        if (op === "admin.days") return askDays(args, "staff");
        return run(FOR_STAFF[op] || op, args, "staff");
      };
    }

    /* From today, unless the page asks for a later stretch. */
    function askDays(q, who) {
      return run("slots.days", Object.assign({ from: E.time.today(shop.tz, now()) }, q), who);
    }

    /* ---------- one order, kept up to date ---------- */

    const ORDER_OVER = ["picked_up", "cancelled", "expired"];

    function watchOrder(token, fn) {
      let shown = null;
      let over = false;
      let asking = false;
      let isStale = false;
      const off = events.on("order", look);
      const stopTimer = every(POLL_EVERY, function () { if (isVisible()) look(); });

      function stop() {
        over = true;
        off();
        stopTimer();
      }

      async function look() {
        if (asking) isStale = true;
        if (over || asking) return;
        asking = true;
        let result;
        do {
          isStale = false; // it changed while we asked: ask once more
          result = await run("order.get", { token: token });
        } while (isStale && !over);
        asking = false;
        if (over) return;
        // A connection that drops for a moment is not news once there is something on the page.
        if (!result.ok && result.error.code === "server" && shown !== null) return;
        const text = JSON.stringify(result);
        if (text !== shown) {
          shown = text;
          try {
            fn(result);
          } catch (err) {
            report(err);
          }
        }
        if (!result.ok ? result.error.code !== "server" && result.error.code !== "rate_limited" : result.order && ORDER_OVER.includes(result.order.status)) stop();
      }

      look();
      return stop;
    }

    /* ---------- totals while choosing ---------- */

    /* A gift card, a visit already paid for and a live discount code are only known to the server. They are left
       out here, `partial` says so, and core.quote() has the real total. */
    function localQuote(request) {
      const asked = Object.assign({}, request);
      const config = env.catalog.shop();
      const left = ["giftCode", "useCredit"].concat(isLive ? ["code"] : []).filter(function (name) { return !!asked[name]; });
      left.forEach(function (name) { delete asked[name]; });
      const quote = E.quote(config, asked, { nowMs: now(), gift: null, credits: [], plan: null, codeUsedBefore: false, code: null });
      if (isObject(quote.error)) return Object.assign({}, quote, { error: Object.assign({}, quote.error, { message: sentenceFor(quote.error) }) });
      return left.length ? Object.assign({}, quote, { partial: true }) : quote;
    }

    /* One email when a sold-out item is back. Pressed twice, it is still one: the key stays for this item and person. */
    const stockWaits = new Map();

    function stockWait(id, client) {
      const what = JSON.stringify([id, client]);
      if (!stockWaits.has(what)) stockWaits.set(what, newIdem());
      return run("stock.wait", { id: id, client: client, idem: stockWaits.get(what) });
    }

    /* A picture for a booking. The same file pressed again after an answer got lost is still one picture. */
    const pictureKeys = new WeakMap(); // file -> { what it was added to and with which words, idem }

    async function addPicture(token, file, opts) {
      const drawn = await photo(file);
      if (drawn.ok === false) return drawn;
      const caption = (opts && opts.caption) || null;
      const what = JSON.stringify([token, caption]);
      let known = pictureKeys.get(file);
      if (!known || known.what !== what) known = { what: what, idem: newIdem() };
      pictureKeys.set(file, known);
      // The token first: a server takes in more than a few lines only from somebody with a link that works.
      const args = { token: token, idem: known.idem, file: drawn };
      if (caption) args.caption = caption;
      const result = await run("manage.picture.add", args);
      if (result.ok) pictureKeys.delete(file);
      return result;
    }

    /* ---------- parts and QR, loaded when first used ---------- */

    const PART_NAMES = ["pay", "manage", "pictures", "account", "order", "purchase", "gift", "paylink", "times", "fields", "problem", "done", "wait", "fromLink"];

    /* Each part gives its handle back at once, { promise, destroy } or what parts.js says for it. When
       parts.js still has to come, the handle stands in for the real one until it is there. */
    function makeParts() {
      const parts = {
        /* For a page that wants the real handles straight away, for example fields().read. */
        load: function () { return loadScripts(PARTS_FILES, env.base).then(function () { return { ok: true }; }, function () { return failure("server", SAY.parts); }); }
      };
      PART_NAMES.forEach(function (name) {
        parts[name] = function (place) {
          const args = Array.from(arguments);
          return root.CoreParts ? partOf(name, args) : partLater(name, args, place);
        };
      });
      return parts;
    }

    function partLater(name, args, place) {
      let inner = null;
      let gone = false;
      function pass(method, before) {
        return function () { return inner && inner[method] ? inner[method].apply(inner, arguments) : before; };
      }
      const promise = loadScripts(PARTS_FILES, env.base).then(function () {
        if (gone) return null;
        inner = partOf(name, args);
        return inner.promise;
      }, function () {
        if (place && place.appendChild) {
          const line = el("p", "c-error", SAY.parts);
          line.setAttribute("role", "alert");
          place.appendChild(line);
        }
        return failure("server", SAY.parts);
      });
      const handle = {
        promise: promise,
        destroy: function () {
          gone = true;
          if (inner) inner.destroy();
        },
        refresh: pass("refresh", null),
        get root() { return inner ? inner.root || null : null; }
      };
      // Nothing can be sent before the form is drawn.
      if (name === "fields") Object.assign(handle, { read: pass("read", {}), check: pass("check", false), showError: pass("showError", false), signedName: pass("signedName", null) });
      if (name === "fromLink") Object.defineProperty(handle, "name", { enumerable: true, get: function () { return inner ? inner.name : null; } });
      return handle;
    }

    let partsMade = null;

    function partOf(name, args) {
      partsMade = partsMade || root.CoreParts.make(core);
      return partsMade[name].apply(partsMade, args);
    }

    /* The element is there at once. When qr.js is not loaded yet, the drawing follows a moment later. */
    function qr(text, opts) {
      if (root.CoreQR) return root.CoreQR.svg(text, opts);
      const box = root.document.createElementNS("http://www.w3.org/2000/svg", "svg");
      box.setAttribute("role", "img");
      box.setAttribute("aria-label", (opts && opts.title) || "QR code");
      loadScripts(QR_FILES, env.base).then(function () {
        const drawn = root.CoreQR.svg(text, opts);
        Array.from(drawn.attributes).forEach(function (attribute) { box.setAttribute(attribute.name, attribute.value); });
        while (drawn.firstChild) box.appendChild(drawn.firstChild);
      }).catch(function (err) {
        if (!err || !err.plain) report(err);
        events.notice(SAY.parts);
      });
      return box;
    }

    /* ---------- the object ---------- */

    function withToken(op) {
      return function (token) { return run(op, { token: token }); };
    }

    function withArgs(op) {
      return function (args) { return run(op, args); };
    }

    /* The *.start calls: the quote the page showed goes along as what it expects to pay. */
    function starting(op) {
      return function (args) { return run(op, withExpected(args)); };
    }

    const core = {
      mode: isLive ? "live" : "demo",
      get shop() { return env.catalog.shop(); },
      sample: Object.freeze(sample.slice()),
      ready: ready,

      catalog: async function () {
        try {
          await open();
        } catch (err) {
          return failure("server", sentenceOf(err));
        }
        return env.catalog.get();
      },
      slots: withArgs("slots.day"),
      days: function (q) { return askDays(q); },
      next: withArgs("slots.next"),
      quote: withArgs("quote.get"),
      line: readLine,
      pickup: withArgs("order.times"),
      stockWait: stockWait,
      gallery: function () { return run("gallery.get", {}); },

      book: { start: starting("book.start") },
      order: { start: starting("order.start"), get: withToken("order.get"), cancel: withToken("order.cancel"), watch: watchOrder },
      gift: { start: starting("gift.start"), check: function (code) { return run("gift.check", { code: code }); }, open: function (code) { return run("gift.open", { code: code }); } },
      pack: { start: starting("pack.start") },
      plan: { start: starting("plan.start") },
      code: { start: starting("code.start") },
      purchase: { get: withToken("purchase.get"), cancel: withToken("purchase.cancel") },
      pay: pay,
      manage: {
        get: withToken("manage.get"),
        cancel: withToken("manage.cancel"),
        move: function (token, slot) { return run("manage.move", { token: token, slot: slot }); },
        card: withToken("manage.card"),
        form: function (token, formId, answers, signedName) {
          const args = { token: token, formId: formId, answers: answers || {} };
          if (given(signedName)) args.signedName = signedName;
          return run("manage.form", args);
        },
        change: function (token, change) { return run("manage.change", Object.assign({}, change, { token: token })); },
        picture: Object.freeze({
          add: addPicture,
          remove: function (token, id) { return run("manage.picture.remove", { token: token, id: id }); }
        })
      },
      photo: photo,
      wait: { join: withArgs("wait.join"), get: withToken("wait.get"), leave: withToken("wait.leave") },
      account: {
        link: function (email) { return run("account.link", { email: email }); },
        // Only in a demo: signs in as the sample client with the fullest page, or as the one shop.js names (sampleRegular).
        sample: async function () {
          const found = await (env.raw.sampleRegular ? run("account.link", { email: env.raw.sampleRegular }) : run("account.sample", {}));
          if (!found.ok) return found;
          const token = /[#&]in=([\w-]+)/.exec(found.demoLink || "");
          return token ? run("account.open", { token: token[1] }) : failure("not_found", "This demo has no sample client to show yet.");
        },
        open: async function (token) {
          const result = await run("account.open", { token: token });
          // A sign-in link works once. Kept, a reload would show "this link was used" to someone who is signed in.
          if (result.ok || result.error.code !== "server") tokens.forget("in");
          return result;
        },
        me: function () { return run("account.me", {}); },
        save: withArgs("account.save"),
        out: function (args) { return signOut("account.out", args, "client"); },
        signedIn: function () { return people.client.token() !== null; },
        saveVehicle: function (vehicle) { return run("account.vehicle.save", { vehicle: vehicle }); },
        removeVehicle: function (id) { return run("account.vehicle.remove", { id: id }); },
        forgetCard: function (id) { return run("account.card.forget", { id: id }); },
        // Someone with more than one plan says which: { id }.
        stopPlan: function (args) { return run("account.plan.stop", args || {}); },
        changePlan: withArgs("account.plan.change"),
        planCard: function (args) { return run("account.plan.card", args || {}); },
        again: function (id) {
          if (isObject(id)) return run("account.again", id);
          return run("account.again", String(id).startsWith("od_") ? { orderId: id } : { bookingId: id });
        }
      },
      staff: byName(staffCall("staff."), "", { signedIn: function () { return people.staff.token() !== null; } }),
      admin: byName(staffCall("admin."), ""),

      token: tokens.get,
      remember: keep.remember,
      recall: keep.recall,
      forget: keep.forget,
      on: events.on,
      sentence: sentenceFor,
      previewLine: function () { return isLive ? "" : PREVIEW_LINE; },

      money: function (cents) { return E.money(cents, env.catalog.shop()); },
      moneyExact: function (cents) { return E.moneyExact(cents, env.catalog.shop()); },
      time: {
        now: now,
        today: function () { return E.time.today(shop.tz, now()); },
        // On a page only: an hour never stands at the end of a line without its AM. A file or a message has a plain space.
        label: function (ms, style) { return E.time.label(ms, shop.tz, shop.locale, style).replace(/ (?=[AP]M\b)/g, "\u00a0"); },
        parts: function (ms) { return E.time.parts(ms, shop.tz); },
        toMs: function (date, minutes) { return E.time.toMs(date, minutes || 0, shop.tz); },
        addDays: E.time.addDays
      },
      open: function () { return E.open(env.catalog.shop(), now()); },
      local: { quote: localQuote },
      parts: makeParts(),
      qr: qr,
      ics: function (booking, words) { return calendarFile(booking, env.catalog.shop(), now(), words); },
      idem: newIdem
    };
    ["book", "order", "gift", "pack", "plan", "code", "purchase", "pay", "manage", "wait", "account", "time", "local", "parts"]
      .forEach(function (name) { Object.freeze(core[name]); });
    return Object.freeze(core);
  }

  root.Core = { init: init };
})(typeof globalThis !== "undefined" ? globalThis : this);
