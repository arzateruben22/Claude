/* The owner console: reading a code. The camera, a hand scanner that types, a box to type in, and the answer in
   letters that can be read from three steps away. One look is one question, one redeem is one use.

   Screens   scan   the camera.       at.hand { orderId } for a gift card that pays an order
             code   what a code says.  at.hand { code, orderId }, or code/<voucher id> from a client's page
   CoreConsole.readCode(text, prefix) -> the 16 characters, or null when it can not be a code of this shop
   CoreConsole.scan                   -> { blocked: true } once the camera was refused or the reader did not load

   A code is worth money. It is never put into the address, never stored, and a scanned link is never opened. */
(function (root) {
  "use strict";

  if (root.CoreConsole.readCode) return;      // line.js loads this file too

  const EVERY = 150;              // one picture in 150 ms is plenty, and leaves the phone cool
  const WIDE = 640;
  const HAND_FAST = 300;          // a hand scanner types its 16 characters faster than this. Nobody else does
  const ALPHABET = /^[A-HJ-NP-Z2-9]{16}$/;
  const NOT_OURS = "That isn’t one of our codes.";
  const here = root.document.currentScript ? root.document.currentScript.src : new URL("../core/console/scan.js", root.document.baseURI).href;
  const state = { blocked: false, why: null };

  function list(value) { return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]; }
  function given(value) { return value !== undefined && value !== null; }

  /* 16 characters of the code's own alphabet, with or without the shop's letters and dashes in front, or a link that ends in
     #c= and the code. The core says whether it is one of this shop's: this only says whether it is worth asking. */
  function readCode(text, prefix) {
    let plain = String(text || "").trim();
    const link = /^https?:\/\/[^\s#]+#c=([A-Za-z0-9-]+)$/.exec(plain);
    if (link) plain = link[1];
    plain = plain.toUpperCase().replace(/[\s-]/g, "");
    const own = String(prefix || "").toUpperCase().replace(/[\s-]/g, "");
    if (own && plain.length === 16 + own.length && plain.startsWith(own)) plain = plain.slice(own.length);
    return ALPHABET.test(plain) ? plain : null;
  }

  function prefixOf(shop) { return shop.passes ? shop.passes.prefix : ""; }

  function buzz(isGood) {
    try { if (root.navigator.vibrate) root.navigator.vibrate(isGood ? 90 : [90, 80, 90]); } catch (err) { /* some browsers forbid it */ }
  }

  // ---------------------------------------------------------- the hand scanner

  /* It is a keyboard that types very fast and ends with Enter. It works on every screen, also with the cursor in a box:
     what it typed there is taken out again. */
  let typed = [];

  function onKey(event) {
    const app = root.CoreConsole.app;
    const now = event.timeStamp;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key.length === 1) {
      typed.push({ key: event.key, at: now });
      if (typed.length > 300) typed.shift();
      return;
    }
    if (event.key !== "Enter") { if (event.key !== "Shift") typed = []; return; }
    const last = typed;
    typed = [];
    // The keys that came right one after the other, counted back from the end.
    let from = last.length;
    while (from > 0 && (from === last.length || last[from].at - last[from - 1].at < HAND_FAST / 6)) from -= 1;
    const burst = last.slice(from);
    if (burst.length < 16 || burst[burst.length - 1].at - burst[burst.length - 16].at > HAND_FAST) return;
    const place = root.document.getElementById("console");
    if (!app || !place || place.getAttribute("data-stage") !== "open") return;
    const text = burst.map(function (one) { return one.key; }).join("");
    const code = readCode(text, prefixOf(app.shop));
    if (!code && !/^https?:/i.test(text)) return;
    // The Enter belongs to the scanner. It must press nothing, least of all a button with an amount on it.
    event.preventDefault();
    event.stopImmediatePropagation();
    const box = event.target;
    if (box && typeof box.value === "string" && box.value.endsWith(text)) { box.value = box.value.slice(0, -text.length); box.dispatchEvent(new Event("input", { bubbles: true })); }
    if (root.document.querySelector("dialog[open]")) return;
    app.said("");
    app.go("code", null, { hand: { code: text } });
  }

  root.addEventListener("keydown", onKey, true);

  // ---------------------------------------------------------- the reader

  let detector = null;
  let loading = null;

  /* -> a function (canvas) => text or null. The browser's own reader where it knows this kind of code, and otherwise the
     one in vendor/, which is fetched now and not before. Null when there is neither. */
  async function reader() {
    if (detector) return detector;
    if (typeof root.BarcodeDetector === "function") {
      try {
        const kinds = await root.BarcodeDetector.getSupportedFormats();
        if (kinds.includes("qr_code")) {
          const own = new root.BarcodeDetector({ formats: ["qr_code"] });
          detector = async function (canvas) { const found = await own.detect(canvas); return found.length ? found[0].rawValue : null; };
          return detector;
        }
      } catch (err) { /* it says it can and can't: take ours */ }
    }
    if (typeof root.jsQR !== "function") {
      loading = loading || new Promise(function (resolve) {
        const tag = root.document.createElement("script");
        tag.src = new URL("vendor/jsqr.js", here).href;
        tag.onload = function () { resolve(true); };
        tag.onerror = function () { tag.remove(); loading = null; resolve(false); };
        root.document.head.appendChild(tag);
      });
      await loading;
    }
    if (typeof root.jsQR !== "function") return null;
    detector = async function (canvas) {
      const picture = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
      const found = root.jsQR(picture.data, picture.width, picture.height, { inversionAttempts: "dontInvert" });
      return found ? found.data : null;
    };
    return detector;
  }

  // ---------------------------------------------------------- the camera

  const camera = { video: null, stream: null, run: 0 };

  function stop() {
    camera.run += 1;
    if (camera.stream) camera.stream.getTracks().forEach(function (track) { track.stop(); });
    camera.stream = null;
    if (camera.video) camera.video.srcObject = null;
  }

  /* One picture each time, until a code is read, the screen is left or the page is hidden. */
  async function start(at) {
    stop();
    const mine = camera.run;
    const isOver = function () { return camera.run !== mine || !camera.video.isConnected; };
    const fail = function (why) { if (camera.run !== mine) return; stop(); state.blocked = true; state.why = why; at.redraw(); };
    const look = await reader();
    if (camera.run !== mine) return;
    if (!look) { fail("The code reader did not load. Type the code instead."); return; }
    let stream;
    try {
      stream = await root.navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
    } catch (err) {
      fail(err && err.name === "NotFoundError" ? "There is no camera here. Type the code instead." : "The camera is blocked. Turn it on in your phone’s settings, or type the code.");
      return;
    }
    if (isOver()) { stream.getTracks().forEach(function (track) { track.stop(); }); return; }
    camera.stream = stream;
    camera.video.srcObject = stream;
    camera.video.play().catch(function () {});
    state.blocked = false;
    const canvas = root.document.createElement("canvas");
    let nothing = null;
    const next = async function () {
      if (isOver()) { if (camera.run === mine) stop(); return; }
      const video = camera.video;
      if (video.paused) video.play().catch(function () {});
      if (video.videoWidth) {
        const share = Math.min(1, WIDE / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * share);
        canvas.height = Math.round(video.videoHeight * share);
        canvas.getContext("2d", { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height);
        let text = null;
        try { text = await look(canvas); } catch (err) { /* a bad picture: the next one is on its way */ }
        if (isOver()) { if (camera.run === mine) stop(); return; }
        if (text) {
          if (readCode(text, prefixOf(at.shop))) { stop(); at.said(""); at.go("code", null, { replace: true, hand: { code: text, orderId: at.hand.orderId || null } }); return; }
          // Not ours: a menu, a poster. Said once for each, and the camera goes on looking.
          if (text !== nothing) { nothing = text; buzz(false); at.said(NOT_OURS, { alert: true }); }
        }
      }
      root.setTimeout(next, EVERY);
    };
    next();
  }

  root.document.addEventListener("visibilitychange", function () {
    const app = root.CoreConsole.app;
    if (root.document.visibilityState === "hidden") { if (camera.stream) { camera.wasOn = true; stop(); } return; }
    if (!camera.wasOn) return;
    camera.wasOn = false;
    if (app && app.current && app.current.name === "scan" && camera.at) start(camera.at);
  });

  function drawScan(at) {
    const ui = at.ui;
    const el = ui.el;
    const type = { say: state.blocked ? "Type a code" : "Type it instead", go: ["code", null, { replace: true, hand: { orderId: at.hand.orderId || null } }] };
    if (!at.keep.isOpen && !(root.navigator.mediaDevices && root.navigator.mediaDevices.getUserMedia)) { state.blocked = true; state.why = "This browser has no camera for us. Type the code instead."; }
    if (state.blocked && at.keep.isOpen !== false) {
      return {
        title: "Scan a code", body: [el("h1", { tabindex: "-1" }, "Scan a code"), el("p.k-what", { role: "alert" }, state.why || "The camera is blocked. Turn it on in your phone’s settings, or type the code."), ui.slabSpot(),
          root.navigator.mediaDevices ? ui.buttons([{ say: "Try the camera again", open: function () { state.blocked = false; at.keep.isOpen = null; at.redraw(); } }]) : null],
        slab: type
      };
    }
    if (!camera.video) {
      camera.video = el("video.k-cam__picture", { playsinline: true, muted: true, "aria-label": "What the camera sees" });
      camera.video.muted = true;
    }
    if (camera.at !== at || !at.keep.isOpen) {
      camera.at = at;
      at.keep.isOpen = true;
      // Once the picture is on the page.
      root.setTimeout(function () { if (camera.at === at && camera.video.isConnected) start(at); }, 0);
    }
    return {
      title: "Scan a code", class: "k-page--scan",
      body: [el("h1.k-hide", { tabindex: "-1" }, "Scan a code"), el("div.k-cam", camera.video, el("div.k-cam__square", { "aria-hidden": "true" }), el("p.k-cam__say", at.hand.orderId ? "Hold the gift card in the square." : "Hold the code in the square."))],
      slab: type
    };
  }

  // ---------------------------------------------------------- what the code says

  async function loadCode(at) {
    const keep = at.keep;
    if (given(at.hand.code) && !given(keep.text)) keep.text = at.hand.code;
    if (given(at.hand.orderId) && !given(keep.orderId)) keep.orderId = at.hand.orderId;
    if (keep.done) return keep.done;
    if (!at.id && !given(keep.text)) return { ok: true, asks: true };
    const code = at.id ? null : readCode(keep.text, prefixOf(at.shop));
    if (!at.id && !code) return { ok: true, bad: NOT_OURS };
    keep.which = at.id ? { voucherId: at.id } : { code: code };
    const look = await at.ask("voucher.look", keep.which);
    if (!look.ok) {
      if (["gift_invalid", "not_found"].includes(look.error.code)) return { ok: true, bad: "We don’t know that code. Check the letters." };
      return look;
    }
    const isMoney = look.voucher.balanceCents > 0;
    const orders = isMoney ? await at.ask("orders", {}) : null;
    return { ok: true, voucher: look.voucher, left: look.left, unpaid: orders && orders.ok ? [].concat(orders.received, orders.later, orders.making, orders.ready).filter(function (order) { return order.due > 0; }) : [] };
  }

  function lanesOf(at) { return list(at.shop.queue && at.shop.queue.lanes); }

  function laneName(at, id) {
    const lanes = lanesOf(at);
    const lane = lanes.find(function (one) { return one.id === id; });
    const same = lanes.filter(function (one) { return lane && one.name === lane.name; });
    return !lane ? "" : same.length > 1 ? lane.name + " " + (same.indexOf(lane) + 1) : lane.name;
  }

  function paidLane(at) {
    const lanes = lanesOf(at);
    return lanes.find(function (lane) { return /paid|ahead|express/i.test(lane.id + " " + lane.name); }) || lanes[0] || null;
  }

  function numberOf(at, itemId) {
    const place = list(at.shop.items).filter(function (item) { return !item.hidden; }).findIndex(function (item) { return item.id === itemId; });
    return place < 0 ? null : place + 1;
  }

  /* "Full Service, SUV" */
  function whatOf(at, voucher) {
    const item = voucher.item;
    if (!item) return voucher.what || "This code";
    const how = Object.keys(item.variants || {}).map(function (id) {
      const own = item.variants[id];
      if (own && own.name) return own.name;
      const variant = list(at.shop.variants).find(function (one) { return one.id === id; });
      const choice = variant && variant.choices.find(function (one) { return one.id === own; });
      return choice ? choice.name : null;
    }).filter(Boolean);
    const extra = list(item.options).map(function (one) { const option = typeof one === "string" ? list(at.shop.options).find(function (known) { return known.id === one; }) : one; return option ? option.name : null; }).filter(Boolean);
    return [item.name].concat(how, extra).join(", ");
  }

  function leftWords(at, voucher, left) {
    if (!given(voucher.usesLeft) || voucher.balanceCents > 0 || !lanesOf(at).length || !voucher.item) return left || "";
    return voucher.usesLeft ? at.plural(voucher.usesLeft, "wash", "washes") + " left on this code" : "That was the last wash on this code";
  }

  /* When it was used says more to somebody at a window than that nothing is left. */
  function usedWords(at, voucher) {
    if (voucher.status !== "used" || !voucher.lastUsedAt) return null;
    const time = at.label(voucher.lastUsedAt, "time");
    return at.core.time.parts(voucher.lastUsedAt).date === at.today() ? "Used today at " + time + "." : "Used " + at.label(voucher.lastUsedAt, "day") + ", at " + time + ".";
  }

  /* One use, and into the line. The same idem goes with a second try, so a dropped connection can't cost two washes. */
  function redeem(at, voucher, lane) {
    return async function () {
      at.keep.idem = at.keep.idem || at.core.idem();
      const got = await at.ask("voucher.redeem", Object.assign({ uses: 1, idem: at.keep.idem }, at.keep.which, lane ? { lane: lane } : {}));
      if (!got.ok) { if (got.error.code !== "server") at.keep.idem = null; return got; }
      at.keep.done = { ok: true, used: { lane: lane || null, itemId: voucher.item ? voucher.item.id : null, what: whatOf(at, voucher), who: voucher.recipient ? voucher.recipient.name : null, left: leftWords(at, got.voucher, got.left) } };
      return got;
    };
  }

  function giftSlip(at, orderId) {
    return at.slip(async function (what) {
      const [got, look] = await Promise.all([at.ask("order.get", { id: orderId }), at.ask("voucher.look", at.keep.which)]);
      if (!got.ok) return got;
      if (!look.ok) return look;
      const order = got.order;
      const card = look.voucher;
      if (!(order.due > 0)) return { ok: false, error: { message: "This order is already paid." } };
      if (!card.works || !(card.balanceCents > 0)) return { ok: false, error: { message: card.why || "Nothing is left on this card." } };
      const cents = given(what.cents) ? what.cents : Math.min(order.due, card.balanceCents);
      const short = order.due - cents;
      return {
        head: "Use a gift card", cents: cents, op: "voucher.redeem", args: Object.assign({ orderId: orderId, amountCents: cents }, at.keep.which),
        rows: [["Card", "ending " + card.hint + ", " + at.exact(card.balanceCents) + " on it"], ["For", (given(order.number) ? "Order " + order.number + ", " : "") + (order.name || "")], card.balanceCents > cents ? at.exact(card.balanceCents - cents) + " stays on the card." : null, short > 0 ? at.exact(cents) + " from the card. " + at.exact(short) + " still to pay." : null],
        button: "Use " + at.exact(cents) + " of the gift card", doing: "Using it",
        done: function (answer) { return { say: "Paid. " + at.exact(cents) + " from the gift card, " + at.label(at.now(), "time") + ".", more: answer.left || null }; }
      };
    }).then(function (answer) { if (answer) at.go("order", orderId, { replace: true }); });
  }

  function orderRows(at, data) {
    return data.unpaid.map(function (order) { return { key: order.id, say: (given(order.number) ? order.number + " " : "") + (order.name || "Order"), right: at.exact(order.due), open: function () { giftSlip(at, order.id); } }; });
  }

  function rescan(at) {
    const canSee = !state.blocked && root.navigator.mediaDevices;
    return canSee ? { key: "scan", say: "Scan another code", go: ["scan", null, { replace: true }] } : { key: "type", say: "Type another code", go: ["code", null, { replace: true, hand: {} }] };
  }

  function otherRows(at, more) {
    return list(more).concat([
      at.me.role !== "station" ? { key: "find", say: "Find them by plate or name", go: ["clients"] } : null, Object.assign({}, rescan(at)),
      { key: "type", say: "Type a code", go: ["code", null, { replace: true, hand: { orderId: at.keep.orderId || null } }] }
    ]).filter(function (row, i, all) { return row && all.findIndex(function (one) { return one && one.key === row.key; }) === i; });
  }

  function askPage(at, wrong) {
    const ui = at.ui;
    const box = ui.box({ name: "code", label: "Type a code", type: "code", big: true, need: "Type the 16 letters and numbers.", help: "It is on their phone or their card, under the square.", max: 80 });
    const holder = ui.el("form.k-typecode", { novalidate: true, onsubmit: function (event) { event.preventDefault(); lookUp(at); } }, box);
    holder.box_ = box;
    return { title: "Type a code", body: [ui.el("h1", { tabindex: "-1" }, "Type a code"), wrong ? ui.p(wrong) : null, holder, ui.slabSpot()], slab: { say: "Look it up", open: function () { lookUp(at); }, other: function () { return otherRows(at).filter(function (row) { return row.key !== "type"; }); } } };
  }

  function lookUp(at) {
    const holder = root.document.querySelector(".k-typecode");
    const text = holder ? holder.box_.read() : undefined;
    if (text === undefined) return;
    if (!readCode(text, prefixOf(at.shop))) { holder.box_.fail(NOT_OURS); return; }
    at.said("");
    at.go("code", null, { replace: true, hand: { code: text, orderId: at.keep.orderId || null } });
  }

  function drawCode(at, data) {
    const ui = at.ui;
    const el = ui.el;
    if (data.asks) return askPage(at);
    const hasLine = lanesOf(at).length > 0;
    const say = function (good) { if (at.keep.buzzed !== good) { at.keep.buzzed = good; buzz(good); } };
    if (data.used) {
      const used = data.used;
      const number = numberOf(at, used.itemId);
      return {
        title: "Code used", class: "k-page--code",
        body: [number && hasLine ? el("p.k-huge", number) : null, el("h1.k-code__what", { tabindex: "-1" }, used.lane ? "It’s in " + laneName(at, used.lane) : "Used"), el("p.k-what", [used.what, used.who].filter(Boolean).join(", ")), el("p.k-code__left", used.left), ui.slabSpot()],
        slab: Object.assign({}, rescan(at), { other: hasLine ? [{ key: "line", say: "Go to the line", go: ["line"] }] : [] })
      };
    }
    const no = data.bad || (data.voucher.works ? null : usedWords(at, data.voucher) || data.voucher.why || data.left);
    if (no) {
      say(false);
      const voucher = data.voucher;
      const rain = voucher && voucher.item && voucher.lastUsedAt ? [{ key: "again", say: "Do it over. One more on this code", note: "For a wash that has to be done again.", open: function () { rainCheck(at, "again"); } }, { key: "rain", say: "It rained. Give the last wash back", open: function () { rainCheck(at, "rain"); } }] : [];
      return {
        title: "Code", class: "k-page--code",
        body: [el("h1.k-code__no", { tabindex: "-1", role: "alert" }, no), voucher ? el("p.k-what", [whatOf(at, voucher), voucher.recipient ? voucher.recipient.name : null].filter(Boolean).join(", ")) : null, voucher && voucher.lastUsedAt && !usedWords(at, voucher) ? ui.p("Last used " + at.label(voucher.lastUsedAt, "day") + ", " + at.label(voucher.lastUsedAt, "time") + ".") : null, ui.slabSpot()],
        slab: hasLine ? { say: "Add a car", go: ["line-add"], other: otherRows(at, rain) } : Object.assign({}, rescan(at), { other: otherRows(at) })
      };
    }
    say(true);
    const voucher = data.voucher;
    const who = voucher.recipient && voucher.recipient.name;
    if (voucher.balanceCents > 0) {
      const rows = orderRows(at, data);
      const mine = data.unpaid.find(function (order) { return order.id === at.keep.orderId; });
      return {
        title: "Gift card", class: "k-page--code",
        body: [el("p.k-code__cents", at.exact(voucher.balanceCents)), el("h1.k-code__what", { tabindex: "-1" }, "Gift card ending " + voucher.hint), who ? el("p.k-what", "For " + who) : null, el("p.k-code__left", data.left), ui.slabSpot(), rows.length || !list(at.shop.items).length ? null : ui.soft("No order is waiting to be paid. For a visit, use the card in its checkout.")],
        slab: mine ? { say: "Use it on " + (given(mine.number) ? "order " + mine.number : "the order"), open: function () { giftSlip(at, mine.id); }, other: otherRows(at) }
          : rows.length ? { say: "Use it on an order", open: function () { at.sheet({ head: "Which order?", rows: orderRows(at, data), close: "Go back" }); }, other: otherRows(at) } : Object.assign({}, rescan(at), { other: otherRows(at) })
      };
    }
    const number = voucher.item ? numberOf(at, voucher.item.id) : null;
    const lane = paidLane(at);
    const others = lanesOf(at).filter(function (one) { return one !== lane; }).map(function (one) { return { key: "lane-" + one.id, say: "Put it in " + laneName(at, one.id), do: redeem(at, voucher, one.id) }; });
    return {
      title: "Code", class: "k-page--code",
      body: [number && hasLine ? el("p.k-huge", number) : null, el("h1.k-code__what", { tabindex: "-1" }, whatOf(at, voucher)), who ? el("p.k-what", who) : null, el("p.k-code__left", leftWords(at, voucher, data.left)), voucher.lastUsedAt ? ui.soft("Last used " + at.label(voucher.lastUsedAt, "day") + ", " + at.label(voucher.lastUsedAt, "time") + ".") : null, ui.slabSpot()],
      slab: hasLine && voucher.item ? { say: "Put it in " + laneName(at, lane.id), doing: "Putting it in the line", do: redeem(at, voucher, lane.id), other: otherRows(at, others) } : { say: "Use it once", doing: "Using it", do: redeem(at, voucher, null), other: otherRows(at) }
    };
  }

  async function rainCheck(at, reason) {
    at.keep.rainIdem = at.keep.rainIdem || at.core.idem();
    const got = await at.ask("voucher.raincheck", Object.assign({ reason: reason, idem: at.keep.rainIdem }, at.keep.which));
    if (!got.ok) { at.said(got.error.message, { alert: true }); return; }
    at.keep.rainIdem = null;
    at.keep.buzzed = null;
    at.said("One more wash is on this code.");
    at.again(true);
  }

  root.CoreConsole.readCode = readCode;
  root.CoreConsole.scan = state;
  root.CoreConsole.add({ screens: {
    scan: { place: "wide", under: "any", word: "codes", title: "Scan a code", draw: drawScan },
    code: { place: "wide", under: "any", word: "codes", title: "Code", getting: "the code", load: loadCode, draw: drawCode }
  } });
})(typeof globalThis !== "undefined" ? globalThis : this);
