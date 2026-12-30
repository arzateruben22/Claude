/* The live viewer. It opens every page of every site in a frame, at the hour of that shop's day, and steps
   through them with buttons, a swipe on the bar, or keys. The sites are our own files, so the viewer can listen
   inside a frame. Where the browser forbids that (a preview that runs inside another page), the buttons still do
   everything. */
(function () {
  "use strict";
  const STUDIO = window.STUDIO, links = window.STUDIO_LINKS;
  const $ = (what, from) => (from || document).querySelector(what);
  const $$ = (what, from) => Array.from((from || document).querySelectorAll(what));
  const make = (tag, kind, text) => { const e = document.createElement(tag); if (kind) e.className = kind; if (text != null) e.textContent = text; return e; };
  const put = (box, ...kids) => { box.append(...kids.filter(Boolean)); return box; };
  const press = (kind, text, fn) => { const b = make("button", kind, text); b.type = "button"; b.addEventListener("click", fn); return b; };

  const wide = matchMedia("(min-width:64rem)"), roomy = matchMedia("(min-width:77.5rem)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const bar = $(".bar"), stage = $(".stage"), row = $(".row"), sheet = $(".sheet"), strip = $(".try"), aloud = $(".aloud");
  const nameButton = $(".name", bar), line = $(".line", bar), turnButton = $(".turn", bar), sendButton = $(".send", bar);
  $$(".plain").forEach((e) => e.remove());
  $$(".scripted").forEach((e) => { e.hidden = false; });

  const order = links.styles.filter((s) => s.pages.length);
  const WAYS = [["phone", "Phone"], ["computer", "Computer"], ["both", "Both sides"]];
  const isInside = (() => { try { return window.top !== window; } catch (err) { return true; } })();
  const isHere = location.protocol === "file:" || /^(localhost|127\.|\[::1\])/.test(location.hostname);

  /* The two sides meet in this browser's storage. Without it nothing can arrive, and nothing is promised. */
  const isShared = (() => { try { const k = "studio-asks"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; } catch (err) { return false; } })();

  let cur = null;                 // { style, kind, screen }: the page in view
  let way = "phone";              // how a computer shows it. A phone always fills its screen
  let customer = "site";          // the page to come back to from the shop's side
  let open_ = null;               // the sheet: null, "about", "send" or "all"
  let isUnknown = false;
  let opener = null;
  const shells = {};              // customer and owner: at most two live pages
  const touchedOnce = new Set();  // the line to try goes at the first touch and stays away
  let toldSignedIn = false;
  let isTrying = false;           // the card step asks what the bank should say
  const TRY_CARD = "At payment, pick a declined card";

  const has = (style, kind) => !!links.pageOf(style, kind);
  const isPaired = () => wide.matches && roomy.matches && way === "both" && !!cur && has(cur.style, "owner");
  const mode = () => (!wide.matches ? "fill" : isPaired() ? "both" : way === "computer" ? "computer" : "phone");

  // ---------------------------------------------------------------- the address and the Back button

  /* Each step into something Back should undo is one entry: the shop's side on a phone, and a sheet. */
  const layers = [];
  const address = () => {
    if (open_ === "all") return "all";
    if (!cur) return "";
    return links.name(cur.style.id, isPaired() ? "both" : cur.kind, cur.screen);
  };
  function write(isNew) {
    if (!cur && open_ !== "all") return false;
    try {
      history[isNew ? "pushState" : "replaceState"]({ depth: layers.length }, "", "#" + address());
      return true;
    } catch (err) { return false; }
  }
  function enter(layer) {
    layers.push(layer);
    if (!write(true)) layers.pop();
  }
  /* Closes the top layer through the history when it is there, so that Back does not have to do it again. */
  function leave(layer, close) {
    if (layers[layers.length - 1] === layer) history.back(); else close();
  }
  addEventListener("popstate", (e) => {
    const depth = e.state && Number.isInteger(e.state.depth) ? e.state.depth : -1;
    if (depth >= 0 && depth < layers.length) {
      while (layers.length > depth) {
        const layer = layers.pop();
        if (layer === "sheet") closeSheet(); else if (layer === "turn" && cur) show({ style: cur.style, kind: customer });
      }
      write(false);
      return;
    }
    if (depth > layers.length) { write(false); return; } // Forward, to a sheet that was closed
    layers.length = 0;
    fromAddress();
  });

  function fromAddress() {
    const to = links.read(location.hash);
    isUnknown = !!to.missing;
    if (to.all || to.missing || !to.style.pages.length) {
      if (to.style) picked = to.style;
      openSheet("all", false);
      return;
    }
    if (open_) closeSheet();
    if (to.kind === "both") { way = "both"; to.kind = "site"; }
    show(to);
    write(false);
  }

  // ---------------------------------------------------------------- the frames

  const sideOf = (kind) => (kind === "owner" ? "owner" : "customer");
  const lineFor = (style, kind) => (isTrying && kind !== "owner" ? TRY_CARD : (links.pageOf(style, kind) || [])[2] || style.try);

  function drop(side) {
    const shell = shells[side];
    if (!shell) return;
    clearTimeout(shell.slow);
    clearTimeout(shell.pin);
    shell.box.remove();
    delete shells[side];
  }

  function load(style, kind, screen) {
    const side = sideOf(kind), old = shells[side];
    if (old && old.style === style && old.kind === kind && !old.isAway && (!screen || old.screen === screen)) return old;
    drop(side);
    const box = make("div", "shell"), frame = make("iframe");
    const shell = shells[side] = { style: style, kind: kind, screen: screen || null, box: box, frame: frame, isPressed: false, isForeign: true };
    box.dataset.side = side;
    box.style.setProperty("--ground", style.ground);
    if (kind === "site") {
      const picture = make("img", "still");
      picture.alt = "";
      picture.onerror = () => picture.remove();
      picture.src = "shots/" + style.id + "-" + (mode() === "computer" ? "1440" : innerWidth >= 600 && !wide.matches ? "768" : "390") + ".webp";
      box.append(picture);
    } else box.append(make("p", "wait", kind === "owner" ? "Opening the shop’s side" : "Opening the client’s page"));
    frame.title = style.client + ", " + (kind === "owner" ? "the shop’s side" : STUDIO.pageWords[kind].toLowerCase());
    frame.addEventListener("load", () => loaded(shell));
    frame.src = links.open(style, kind, screen, isTrying);        // set before it is in the page, so it adds no step to Back
    box.append(frame);
    row.append(box);
    shell.slow = setTimeout(() => {
      const own = make("a", "word", "Still loading. Open it on its own");
      own.href = links.open(style, kind, screen);
      box.append(put(make("p", "slow"), own));
    }, 8000);
    return shell;
  }

  /* A frame is ours to listen to when it is on the same origin. Everything here is a help on top of the buttons. */
  function loaded(shell) {
    if (!shell.since) shell.since = Date.now();
    const appear = () => {
      clearTimeout(shell.slow);
      shell.box.classList.add("is-in");
      const slow = $(".slow", shell.box);
      if (slow) slow.remove();
    };
    let inside, doc;
    try {
      inside = shell.frame.contentWindow;
      doc = inside.document;
      shell.path = inside.location.pathname;
      shell.isForeign = false;
    } catch (err) { shell.isForeign = true; appear(); return; }
    // The picture stays until the site has its times, so that it does not go from a full page to a waiting one.
    Promise.race([ready(inside), new Promise((go) => setTimeout(go, 5000))]).then(() => setTimeout(appear, 350));
    slim(shell);
    inside.addEventListener("keydown", (e) => { touched(shell); keyInside(e, shell, doc); });
    ["pointerdown", "touchstart", "wheel"].forEach((name) => doc.addEventListener(name, (e) => {
      if (name === "pointerdown") { shell.isPressed = true; shell.y = e.clientY; }
      touched(shell);
    }, { capture: true, passive: true }));
    doc.addEventListener("click", (e) => linkInside(e, shell), true);
    follow(shell);
    if (shell.kind === "owner") signIn(shell, doc, 0);
    listen(shell, inside);
  }

  const ready = async (inside) => { try { if (inside.Core && inside.SHOP) await inside.Core.init(inside.SHOP).ready(); } catch (err) { /* it says so itself */ } };

  /* The shop's side of a demo signs itself in. The first time it is seen, one line says why no code was asked for. */
  function signIn(shell, doc, tries) {
    shell.pin = setTimeout(() => {
      if (shells.owner !== shell) return;
      const place = $("#console", doc), isOpen = place && place.getAttribute("data-stage") === "open", asks = $("#k-pin", doc);
      if (isOpen && links.isAbout(shell.screen) && !shell.isAt) jump(shell);
      if (cur.kind === "owner" && isOpen && !toldSignedIn) {
        toldSignedIn = true;
        say(isShared ? "This is a demo, so you are already signed in. A real shop signs in with a code by email."
          : "Your browser blocks storage on this page, so what you book on the other side won’t show up here.", true);
      } else if (cur.kind === "owner" && asks && tries > 8) say("The PIN is on the page", true);
      else if (tries < 40 && !(isOpen && toldSignedIn)) signIn(shell, doc, tries + 1);
    }, 350);
  }

  /* A screen about one visit, client or payment opens on one that fits. */
  function jump(shell) {
    shell.isAt = true;
    const inside = shell.frame.contentWindow, tables = tablesOf(inside);
    let id = null;
    try { id = links.about(shell.screen, tables, inside.Core.init(inside.SHOP).time.now()); } catch (err) { /* the list it began on is fine too */ }
    if (id) inside.location.hash = "#/" + shell.screen + "/" + id;
  }

  /* A site 390 wide on a computer looks like it does in the hand: without a scroll bar taking 15 of them. */
  function slim(shell) {
    if (shell.isForeign) return;
    try { shell.frame.contentDocument.documentElement.style.scrollbarWidth = ["phone", "both"].includes(mode()) && !(shell.kind === "owner" && mode() === "both") ? "none" : ""; } catch (err) { /* gone */ }
  }

  /* The site moved on by itself, for example from the website to the client's page. */
  function follow(shell) {
    const page = shell.style.pages.find((p) => new URL(p[1], location.href).pathname === shell.path);
    shell.isAway = !page || page[0] !== shell.kind;
    if (page && page[0] !== shell.kind && page[0] !== "owner" && cur && cur.kind === shell.kind) {
      shell.kind = customer = page[0];
      shell.isAway = false;
      cur = { style: cur.style, kind: page[0], screen: null };
      words();
      write(false);
    }
  }

  function linkInside(e, shell) {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented) return;
    const to = new URL(a.href, shell.frame.contentWindow.location.href);
    const owner = links.pageOf(shell.style, "owner");
    if (owner && shell.kind !== "owner" && to.pathname === new URL(owner[1], location.href).pathname) {
      e.preventDefault();                               // the way to the shop's side is the turn, not a second copy
      if (!isPaired()) turn();
    } else if (/^https?:$/.test(to.protocol) && to.origin !== location.origin) { a.target = "_blank"; a.rel = "noopener noreferrer"; } // a map has no place in a frame
  }

  // ---------------------------------------------------------------- what is booked arrives on the other side

  function tablesOf(inside) {
    try {
      const store = inside.localStorage, start = "core:" + inside.SHOP.id + ":v", key = Object.keys(store).find((k) => k.startsWith(start) && /^\d+$/.test(k.slice(start.length)));
      return JSON.parse(store.getItem(key)).tables;
    } catch (err) { return null; }                      // no storage here: each side keeps to itself
  }

  /* The visits, orders and sales of a demo that really went through, from the storage both pages share. */
  function been(inside) {
    const found = new Map(), tables = tablesOf(inside);
    if (!tables) return null;
    const add = (rows, kind, ready) => (rows || []).forEach((r) => { if (ready.includes(r.status) && !r.sample) found.set(r.id, { kind: kind, id: r.id, name: (r.contact && r.contact.name) || "" }); });
    add(tables.bookings, "booking", ["confirmed"]);
    add(tables.orders, "order", ["received", "making"]);
    add(tables.purchases, "sale", ["paid"]);
    return found;
  }

  function listen(shell, inside) {
    if (shell.kind === "owner") return;
    let core;
    try { core = inside.Core && inside.SHOP && inside.Core.init(inside.SHOP); } catch (err) { return; }
    if (!core) return;
    let before = null;
    core.ready().then(() => { before = been(inside); }, () => {});
    const look = (what) => {
      if (what.elsewhere || !before) return;
      const now = been(inside);
      if (!now) return;
      const fresh = Array.from(now.keys()).filter((id) => !before.has(id));
      before = now;
      if (fresh.length) landed(shell, now.get(fresh[fresh.length - 1]));
    };
    ["booking", "order", "account"].forEach((name) => core.on(name, look));
  }

  function landed(shell, news) {
    if (shells.customer !== shell || !has(shell.style, "owner")) return;
    const did = { booking: "Booked", order: "Ordered", sale: "Sold" }[news.kind];
    if (!isPaired()) { offer(); return; }
    let tries = 0;
    const seek = () => {
      const owner = shells.owner, at = owner && !owner.isForeign && news.name ? find(owner, news.name) : null;
      if (at) { draw(shell, at); tell(did + ". It is on the right"); return; }
      tries += 1;
      // A visit on another day is not in today's list, and a sale is on no first screen: open it.
      if (tries === 6 && owner && !owner.isForeign) try { owner.frame.contentWindow.location.hash = "#/" + { booking: "visit/" + news.id, order: "order/" + news.id, sale: "payments" }[news.kind]; } catch (err) { /* then it is found by hand */ }
      if (tries < 24) setTimeout(seek, 250); else tell(did + ". It is on the shop’s side");
    };
    seek();
  }

  function find(shell, name) {
    const doc = shell.frame.contentDocument, walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (!walk.currentNode.data.includes(name)) continue;
      const e = walk.currentNode.parentElement, height = shell.frame.clientHeight;
      let at = e.getBoundingClientRect();
      if (!at.height) continue;
      if (at.top < 0 || at.bottom > height * 0.75) { doc.scrollingElement.scrollTop += at.top - height / 3; at = e.getBoundingClientRect(); }
      if (at.top > 0 && at.bottom < height) return at.top + at.height / 2;
    }
    return null;
  }

  function draw(shell, y2) {
    const from = shell.box.getBoundingClientRect(), to = shells.owner.box.getBoundingClientRect(), top = stage.getBoundingClientRect().top;
    const y1 = Math.max(24, Math.min(shell.y || from.height / 2, from.height - 24)) + from.top - top, m = (from.right + to.left) / 2, r = Math.min(16, Math.abs(y2 - y1) / 2), d = y2 > y1 ? 1 : -1;
    const path = "M" + from.right + " " + y1 + " H" + (m - r) + " Q" + m + " " + y1 + " " + m + " " + (y1 + d * r) + " V" + (y2 - d * r) + " Q" + m + " " + y2 + " " + (m + r) + " " + y2 + " H" + to.left;
    $$(".light path", stage).forEach((p) => { p.setAttribute("d", path); p.classList.remove("is-drawn"); void p.getBoundingClientRect(); if (!still.matches) p.classList.add("is-drawn"); });
  }
  const undraw = () => $$(".light path", stage).forEach((p) => p.removeAttribute("d"));

  // ---------------------------------------------------------------- the line to try

  const spoil = (style, kind) => style.id + " " + kind;
  function say(text, isNote) {
    strip.textContent = text;
    strip.className = "try" + (isNote ? " is-note" : "");
    strip.hidden = !text;
  }
  function offer() {
    strip.textContent = "";
    strip.className = "try is-offer";
    strip.append(press("word", "See it on your side", () => { say(""); turn(); }));
    strip.hidden = false;
    aloud.textContent = "It arrived on your side.";
  }
  function touched(shell) {
    if (!cur || !shell.style) return;
    touchedOnce.add(spoil(shell.style, shell.kind));
    if (!strip.classList.contains("is-offer")) say("");
    // They are staying: have the other side ready for the turn.
    if (!shells.owner && has(cur.style, "owner") && !shell.waits) shell.waits = setTimeout(() => { if (cur && cur.style === shell.style && !shells.owner) { load(cur.style, "owner"); place(); } }, 1200);
  }
  function tell(text) {
    line.textContent = text;
    aloud.textContent = text;
  }

  function paintTry() {
    const style = cur.style, kind = cur.kind;
    say(!wide.matches && !touchedOnce.has(spoil(style, kind)) ? lineFor(style, kind) : "");
  }

  // ---------------------------------------------------------------- showing a page

  function show(to) {
    const kind = has(to.style, to.kind) ? to.kind : "site", isOther = !cur || cur.style !== to.style;
    if (isOther) { drop("customer"); drop("owner"); customer = "site"; isTrying = false; }
    if (kind !== "owner") customer = kind;
    cur = { style: to.style, kind: kind, screen: (kind === "owner" && to.screen) || null };
    picked = to.style;
    document.documentElement.style.setProperty("--light", to.style.light);
    undraw();
    if (kind !== "owner" || isPaired()) load(cur.style, customer);
    if (kind === "owner" || isPaired()) load(cur.style, "owner", cur.screen);
    place();
    words();
    paintTry();
    aloud.textContent = to.style.short + ", " + STUDIO.pageWords[kind].toLowerCase();
    const next = new Image();
    next.src = "shots/" + neighbor(1).id + (wide.matches ? "-390" : innerWidth >= 600 ? "-768" : "-390") + ".webp";
  }

  /* Who stands where. The frames are only moved and never loaded again for it. */
  function place() {
    const now = mode();
    stage.dataset.mode = now;
    stage.classList.toggle("is-turned", cur.kind === "owner");
    Object.keys(shells).forEach((side) => {
      const isFront = now === "both" || side === sideOf(cur.kind);
      shells[side].box.classList.toggle("is-front", isFront);
      shells[side].box.inert = !isFront;
      slim(shells[side]);
    });
    $$(".beside", row).forEach((e) => e.remove());
    if (now === "phone") [-2, -1, 1, 2].forEach((k) => {
      const style = neighbor(k), side = press("beside", null, () => step(k)), picture = make("img");
      side.style.setProperty("--k", k);
      side.style.setProperty("--ground", style.ground);
      side.setAttribute("aria-label", style.short + ": " + style.asks);
      side.tabIndex = -1;                               // the arrows of the bar do the same
      picture.alt = "";
      picture.src = "shots/" + style.id + "-390.webp";
      side.append(picture);
      row.append(side);
    });
  }

  function words() {
    const style = cur.style, five = links.of(style.trade).filter((s) => s.pages.length), paired = isPaired();
    document.title = style.short + ", " + STUDIO.pageWords[paired ? "site" : cur.kind].toLowerCase();
    $("b", nameButton).textContent = style.short;
    line.textContent = !wide.matches ? "Send or switch" : isTrying && paired ? TRY_CARD : paired && isShared ? style.both || "Take a time on the left. It lands on the right" : lineFor(style, cur.kind);
    $(".x", bar).href = "index.html#" + style.id;
    const full = $(".full", bar);
    full.href = links.open(style, paired ? "site" : cur.kind, paired ? null : cur.screen);
    full.hidden = isInside; // a page inside another one can not open the site by itself
    bar.style.setProperty("--at", five.indexOf(style));
    bar.style.setProperty("--n", five.length);
    turnButton.hidden = !has(style, "owner");
    turnButton.textContent = cur.kind === "owner" ? "Their side" : "Your side";
    const pages = $(".pages", bar), ways = $(".frames", bar);
    const keep = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.textContent : "";
    pages.textContent = ways.textContent = "";
    pages.hidden = paired;
    put(pages, ...pageWords());
    WAYS.forEach(([id, text]) => {
      if (id === "both" && (!roomy.matches || !has(style, "owner"))) return;
      const b = press("word", text, () => setWay(id));
      if (id === (paired ? "both" : way === "both" ? "phone" : way)) b.setAttribute("aria-pressed", "true"); else b.setAttribute("aria-pressed", "false");
      ways.append(b);
    });
    const again = keep && $$("button", bar).find((b) => b.textContent === keep && b.isConnected);
    if (again && document.activeElement === document.body) again.focus();
  }

  const pageWords = () => cur.style.pages.map(([kind]) => {
    const b = press("word", STUDIO.pageWords[kind], () => { if (kind === "owner") { if (cur.kind !== "owner") turn(); else if (open_) leave("sheet", closeSheet); } else toPage(kind); });
    b.setAttribute("aria-pressed", String(cur.kind === kind));
    return b;
  });

  function toPage(kind) {
    if (open_) closeAnd(() => toPage(kind));
    else if (cur.kind === "owner" && layers[layers.length - 1] === "turn") { customer = kind; history.back(); }
    else { show({ style: cur.style, kind: kind }); write(false); }
  }

  /* From the customer's page to the shop's, and back. */
  function turn() {
    if (open_) { closeAnd(turn); return; }
    if (cur.kind === "owner") { leave("turn", () => { show({ style: cur.style, kind: customer }); write(false); }); return; }
    if (!has(cur.style, "owner")) return;
    cur = { style: cur.style, kind: "owner", screen: null };
    enter("turn");
    load(cur.style, "owner");
    place();
    void stage.offsetHeight;
    show({ style: cur.style, kind: "owner" });
    write(false);
  }

  /* The website again, from its first screen, with a card step where the bank's answer is picked by hand. */
  function tryCard() {
    if (open_) { closeAnd(tryCard); return; }
    if (cur.kind === "owner" && layers[layers.length - 1] === "turn") { customer = "site"; closeAnd(tryCard, "turn"); return; }
    isTrying = true;
    drop("customer");
    touchedOnce.delete(spoil(cur.style, "site"));
    show({ style: cur.style, kind: "site" });
    write(false);
  }

  function setWay(id) {
    if (!wide.matches || (id === "both" && (!roomy.matches || !has(cur.style, "owner")))) return;
    if (open_) { closeAnd(() => setWay(id)); return; }
    way = id;
    if (id === "both" && cur.kind === "owner") cur.kind = customer;
    show({ style: cur.style, kind: cur.kind, screen: cur.screen });
    write(false);
  }

  function neighbor(k) { return order[(order.indexOf(cur ? cur.style : order[0]) + k + order.length * 2) % order.length]; }

  function step(k) {
    if (open_ === "all") { pickIn(k); return; }
    if (!cur) return;
    const style = neighbor(k);
    show({ style: style, kind: cur.kind });
    write(false);
    if (open_) drawSheet();
    if (mode() === "phone" && !still.matches && row.animate) row.animate([{ transform: "translateX(" + k * 390 + "px)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.75,.2,1)" });
  }

  // ---------------------------------------------------------------- sheets

  let picked = order[0];
  function openSheet(kind, isLayer) {
    if (!open_) opener = document.activeElement && bar.contains(document.activeElement) ? document.activeElement : nameButton;
    const wasOpen = !!open_;
    open_ = kind;
    document.body.dataset.sheet = kind;
    if (isLayer !== false && !wasOpen) enter("sheet"); else write(false);
    drawSheet();
    if (!sheet.open) sheet.show();
    stage.inert = true;
    nameButton.setAttribute("aria-expanded", "true");
    sheet.scrollTop = 0;
    const head = $("#sheet-title", sheet);
    if (head) head.focus({ preventScroll: true });
  }
  function closeSheet() {
    if (!open_) return;
    open_ = null;
    delete document.body.dataset.sheet;
    sheet.close();
    sheet.textContent = "";
    stage.inert = false;
    nameButton.setAttribute("aria-expanded", "false");
    if (!cur) { location.href = "index.html"; return; }
    words();
    (opener && opener.isConnected ? opener : nameButton).focus({ preventScroll: true });
  }
  const close = () => leave("sheet", () => { closeSheet(); write(false); });
  /* Closing goes through the history, which answers a moment later. */
  function closeAnd(fn, layer) {
    if (layers[layers.length - 1] !== (layer || "sheet")) { closeSheet(); fn(); return; }
    addEventListener("popstate", () => setTimeout(fn, 0), { once: true });
    history.back();
  }

  function heading(text) {
    const h = make("h1", "big", text);
    h.id = "sheet-title";
    h.tabIndex = -1;
    return put(make("div", "head"), h, cur ? press("word", "Close", close) : null);
  }

  const WHO = {
    client: (s) => s.client + ", shown with the owner’s OK", study: (s) => s.client + ", a second look at the same shop",
    sample: (s) => s.client + ", a made-up shop", preview: (s) => s.client + ", a preview the shop hasn’t approved yet", request: (s) => s.client + ", shown on request"
  };

  function drawSheet() {
    sheet.textContent = "";
    if (open_ === "all") return drawAll();
    const style = cur.style;
    if (open_ === "send") return drawSend(style);
    put(sheet, heading(style.short), make("p", "who-for", WHO[style.status](style)), put(make("div", "words"), ...pageWords()));
    const built = make("ul", "built");
    style.built.forEach((text) => built.append(make("li", "", text)));
    const start = make("a", "go is-second", "Start with it"), own = make("a", "word", "Open full site");
    start.href = "index.html#start-" + style.id;
    own.href = links.open(style, cur.kind, cur.screen);
    put(sheet, built, put(make("div", "acts"), press("go", "Send this one", () => openSheet("send", false)), start), put(make("p", "own"), own), put(make("p", "own"), press("word", "Try it with a declined card", tryCard)),
      toldSignedIn ? make("p", "who-for", "The shop’s side opens signed in, because this is a demo. A real shop signs in with a code by email.") : null);
    if (wide.matches) {
      const keys = make("dl", "keys");
      [["Left, Right", "previous, next site"], ["P, C, B", "phone, computer, both sides"], ["S, L", "send, copy the link"], ["A", "every site"], ["Escape", "from the site back to the bar"]]
        .forEach(([key, does]) => put(keys, make("dt", "", key), make("dd", "", does)));
      put(sheet, put(make("p", "own"), press("word", "See all " + links.count(), () => openSheet("all", false))), keys);
    } else put(sheet, make("h2", "ask", "What do people ask you all day?"), ...everyRow());
    return null;
  }

  function choose(style) {
    if (!style.pages.length) { location.href = "index.html#start-" + style.id; return; }
    const kind = cur ? cur.kind : "site", go = () => { show({ style: style, kind: kind }); write(false); };
    isUnknown = false;
    if (layers[layers.length - 1] === "sheet") closeAnd(go);
    else { if (!cur) cur = { style: style, kind: "site", screen: null }; closeSheet(); go(); }
  }
  const linkTo = (kind, style) => {
    const a = make("a", kind);
    a.href = style.pages.length ? "#" + style.id : "index.html#start-" + style.id;
    a.dataset.id = style.id;
    a.addEventListener("click", (e) => { e.preventDefault(); choose(style); });
    if (cur && cur.style === style) a.setAttribute("aria-current", "true");
    return a;
  };
  const upper = (text) => text[0].toUpperCase() + text.slice(1);

  function everyRow() {
    return links.trades.flatMap((trade) => [make("h3", "", upper(trade.word)), ...links.of(trade.id).map((style) => {
      const a = linkTo("ask-row", style), piece = make("i");
      piece.style.setProperty("--ground", style.ground);
      const picture = make("img");
      picture.alt = ""; picture.loading = "lazy"; picture.width = 390; picture.height = 844;
      picture.onerror = () => picture.remove();
      picture.src = "shots/" + style.id + "-390.webp";                     // the phone picture, moved up to the piece worth showing
      picture.style.setProperty("--strip", style.strip);
      piece.append(picture);
      return put(a, put(make("span"), make("b", "", style.asks), make("span", "note", style.short)), piece);
    })]);
  }

  function drawAll() {
    const ask = "What do people ask you all day?";
    put(sheet, heading(isUnknown ? "That site isn’t here." : ask), isUnknown ? make("p", "who-for", ask) : null);
    $("b", nameButton).textContent = cur ? cur.style.short : STUDIO.name;
    line.textContent = "";
    if (!wide.matches) { put(sheet, ...everyRow()); return; }
    const all = make("div", "all");
    links.trades.forEach((trade) => {
      const five = make("div", "five");
      links.of(trade.id).forEach((style) => {
        const a = linkTo("slice", style), piece = make("i"), picture = make("img");
        a.setAttribute("aria-label", style.short + ": " + style.asks);
        piece.style.setProperty("--ground", style.ground);
        picture.alt = "";
        picture.onerror = () => picture.remove();
        picture.src = "shots/" + style.id + "-slice.webp";
        piece.append(picture);
        put(a, piece, make("span", "", style.short));
        ["pointermove", "focus"].forEach((name) => a.addEventListener(name, () => { if (picked !== style) paintPicked(style); }));
        five.append(a);
      });
      all.append(put(make("div"), make("h2", "", upper(trade.word)), five));
    });
    const go = press("go", "", () => choose(picked));
    put(sheet, all, put(make("div", "picked"), put(make("div"), make("p", "asks"), make("p", "note")), go));
    paintPicked(picked);
  }
  function paintPicked(style) {
    picked = style;
    const box = $(".picked", sheet);
    if (!box) return;
    $(".asks", box).textContent = style.asks;
    $(".note", box).textContent = style.note;
    $(".go", box).textContent = style.pages.length ? "Open it" : "Ask to see it";
    $$(".slice", sheet).forEach((a) => a.classList.toggle("is-picked", a.dataset.id === style.id));
    document.documentElement.style.setProperty("--light", style.light);
  }
  function pickIn(k) {
    const all = links.styles, to = all[(all.indexOf(picked) + k + all.length) % all.length];
    const a = $('[data-id="' + to.id + '"]', sheet);
    if (wide.matches) paintPicked(to); else picked = to;
    if (a) a.focus();
  }

  // ---------------------------------------------------------------- sending

  const linkNow = () => location.href.split(/[?#]/)[0] + "#" + links.name(cur.style.id, isPaired() ? "both" : cur.kind, cur.screen);

  function copyLink(done, refused) {
    const text = linkNow();
    try { navigator.clipboard.writeText(text).then(done, () => refused(text)); } catch (err) { refused(text); }
  }

  function drawSend(style) {
    const cut = put(make("div", "cut-of"), Object.assign(make("img"), { alt: "", src: "shots/" + style.id + "-390.webp" }));
    cut.style.setProperty("--strip", style.strip);
    cut.style.setProperty("--ground", style.ground);
    const start = make("a", "word", "Start my shop with this one");
    start.href = "index.html#start-" + style.id;
    put(sheet, cut, heading("Send " + style.short));
    if (isInside || isHere) {
      put(sheet, make("p", "who-for", isInside ? "This is a private preview. The code and the link work once the page has its own address." : "This copy only opens on this device."), put(make("p", "own"), start));
      return;
    }
    const code = make("div", "code"), point = make("p", "who-for", "Point the other phone’s camera here."), acts = make("div", "stack"), text = linkNow();
    put(sheet, point, code);
    const paint = () => { try { code.append(window.CoreQR.svg(text, { title: "Code for " + style.short })); } catch (err) { code.remove(); point.remove(); } };
    if (window.CoreQR) paint();
    else {
      const script = make("script");
      script.src = "qr.js";
      script.onload = paint;
      script.onerror = () => { code.remove(); point.remove(); };
      document.head.append(script);
    }
    const sms = make("a", "go", "Text it");
    sms.href = "sms:?&body=" + encodeURIComponent("Have a look at this one: " + text);
    const copy = press("go is-second", "Copy the link", () => copyLink(() => { copy.textContent = aloud.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy the link"; }, 3000); }, () => byHand(text)));
    put(acts, sms, copy);
    if (navigator.share) acts.append(press("go is-second", "Share", () => { navigator.share({ title: style.short, url: text }).catch(() => {}); }));
    put(sheet, acts, put(make("p", "own"), start));
  }
  /* The browser refused to copy: the link as text, marked and ready. */
  function byHand(text) {
    let line_ = $(".link", sheet);
    if (!line_) { line_ = make("p", "link"); $(".stack", sheet).after(line_); }
    line_.textContent = text;
    const range = document.createRange();
    range.selectNodeContents(line_);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    aloud.textContent = "Copy the marked link.";
  }

  // ---------------------------------------------------------------- keys and focus

  const MINE = "input,textarea,select,[contenteditable],[role=slider],[role=radio],[role=radiogroup],[role=listbox],[role=option],[role=combobox],[role=tab],[role=menu],[role=menuitem],[role=grid],[role=spinbutton],[role=dialog],[role=application],dialog,video,audio";

  function key(e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || e.isComposing) return false;
    const does = {
      arrowleft: () => step(-1), arrowright: () => step(1), p: () => setWay("phone"), c: () => setWay("computer"), d: () => setWay("computer"), b: () => setWay("both"),
      s: () => { if (cur) openSheet("send", open_ ? false : undefined); }, l: () => { if (cur) copyAnywhere(); }, a: () => { if (open_ !== "all") openSheet("all", open_ ? false : undefined); }
    }[String(e.key).toLowerCase()];
    if (!does || (!wide.matches && /^[pcdb]$/i.test(e.key))) return false;
    e.preventDefault();
    does();
    return true;
  }
  function copyAnywhere() {
    if (isInside || isHere) { openSheet("send", open_ ? false : undefined); return; }
    copyLink(() => { tell("Link copied"); setTimeout(() => { if (cur && line.textContent === "Link copied") words(); }, 2500); }, (text) => { openSheet("send", open_ ? false : undefined); byHand(text); });
  }

  /* While something in the site needs the keys, all but Escape are the site's. */
  function keyInside(e, shell, doc) {
    const at = doc.activeElement;
    if (e.key === "Escape") {
      if (e.defaultPrevented || $("dialog[open],[role=dialog]:not([hidden])", doc)) return;
      bar.focus();
      shell.isPressed = false;
      nameButton.focus();
      return;
    }
    if (at && at.closest && at.closest(MINE)) return;
    if (key(e)) { shell.isPressed = false; if (!open_) nameButton.focus({ preventScroll: true }); }
  }

  document.addEventListener("keydown", (e) => {
    lastTab = e.key === "Tab" ? Date.now() : 0;
    if (e.key === "Escape") {
      if (open_ && cur) { e.preventDefault(); close(); } else if (cur || !open_) location.href = $(".x", bar).href; else location.href = "index.html";
      return;
    }
    key(e);
  });

  /* A page that takes the focus while it opens, without anybody having pressed in it, gives it back. Later on the
     focus may come from a screen reader, and then it stays. */
  let lastTab = 0, isOver = false;
  row.addEventListener("pointerover", (e) => { isOver = e.target.tagName === "IFRAME"; });
  row.addEventListener("pointerout", () => { isOver = false; });
  addEventListener("blur", () => setTimeout(() => {
    const shell = Object.values(shells).find((s) => s.frame === document.activeElement);
    if (!shell) return;
    if (shell.isPressed || Date.now() - lastTab < 400 || (shell.since && Date.now() - shell.since > 8000) || (shell.isForeign && (isOver || !wide.matches))) { shell.isPressed = true; if (shell.isForeign) touched(shell); return; }
    shell.frame.blur();
    bar.focus({ preventScroll: true });
  }, 0));

  // ---------------------------------------------------------------- the bar

  nameButton.addEventListener("click", () => { if (open_ === "about") close(); else if (cur) openSheet("about", open_ ? false : undefined); });
  sendButton.addEventListener("click", () => { if (open_ === "send") close(); else openSheet("send", open_ ? false : undefined); });
  turnButton.addEventListener("click", turn);
  $(".back", bar).addEventListener("click", () => step(-1));
  $(".next", bar).addEventListener("click", () => step(1));

  let from = null;
  bar.addEventListener("pointerdown", (e) => { from = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }; });
  bar.addEventListener("pointerup", (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 2) return;
    bar.addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true });
    setTimeout(() => step(dx < 0 ? 1 : -1), 0);
  });

  [wide, roomy].forEach((q) => q.addEventListener("change", () => { if (cur) show({ style: cur.style, kind: cur.kind, screen: cur.screen }); if (open_) drawSheet(); }));

  fromAddress();
})();
