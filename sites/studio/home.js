/* The home page: the wall of sites, the sentence about what is behind them, and the form.
   Without this file the page still reads, and every site on it is a plain link. */
(function () {
  "use strict";
  const STUDIO = window.STUDIO, links = window.STUDIO_LINKS;
  const $ = (what, from) => (from || document).querySelector(what);
  const $$ = (what, from) => Array.from((from || document).querySelectorAll(what));
  const make = (tag, kind, text) => { const e = document.createElement(tag); if (kind) e.className = kind; if (text != null) e.textContent = text; return e; };
  const wide = matchMedia("(min-width:64rem)"), broad = matchMedia("(min-width:112.5rem)"), middle = matchMedia("(min-width:37.5rem)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const size = () => (broad.matches ? "1440" : wide.matches ? "1024" : middle.matches ? "768" : "390");
  const BOX = { 390: [390, 844], 768: [768, 1024], 1024: [1024, 720], 1440: [1440, 900] };
  const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 2500 }) : (fn) => setTimeout(fn, 600);

  $$(".plain").forEach((e) => e.remove());
  $$(".scripted").forEach((e) => { e.hidden = false; });

  const wall = $(".wall"), form = $("form");
  let trade = links.trades[0].id;
  const openIn = {};                                    // which site was open in each trade
  const list = () => links.of(trade);
  const chosen = () => list()[openIn[trade] || 0] || list()[0];

  /* ---------- the wall ---------- */

  function load(pane, isFirst) {
    const image = $(".full", pane);
    if (!image || image.src) return;
    if (isFirst) image.fetchPriority = "high";
    else image.classList.add("is-late");
    image.onload = () => image.classList.remove("is-late");
    image.onerror = () => failed(pane);
    image.src = "shots/" + pane.dataset.id + "-" + size() + ".webp";
  }

  /* No picture: the site's own ground and its name, so that it can still be opened. */
  function failed(pane) {
    const style = links.find(pane.dataset.id);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(style.ground.slice(i, i + 2), 16));
    const shot = $(".shot", pane);
    shot.textContent = "";
    pane.classList.add("is-bare");
    const name = make("span", "bare", style.style);
    name.style.color = r * 0.3 + g * 0.59 + b * 0.11 > 140 ? "#000" : "#fff";
    shot.append(name);
  }

  const where = (style) => (style.pages.length ? "viewer.html#" + style.id : "#start");
  const word = (style) => (style.pages.length ? "Open it" : "Ask to see it");
  function goTo(style) {
    if (style.pages.length) location.href = where(style); else toForm();
  }

  function draw() {
    const sites = list(), at = size();
    wall.textContent = "";
    wall.style.setProperty("--n", sites.length);
    sites.forEach((style, i) => {
      const pane = make("div", "pane"), button = make("button"), shot = make("span", "shot");
      pane.dataset.id = style.id;
      pane.style.cssText = "--i:" + i + ";--strip:" + style.strip + ";--mid:" + style.mid + ";--slice:" + style.slice + ";--ground:" + style.ground;
      button.type = "button";
      button.setAttribute("aria-label", style.style + ": " + style.asks);
      const full = make("img", "full");
      full.alt = ""; full.width = BOX[at][0]; full.height = BOX[at][1];
      shot.append(full);
      if (at !== "768") {                               // what shows of a closed site is a small picture of its own
        const cut = make("img", "cut");
        cut.alt = "";
        [cut.width, cut.height] = at === "390" ? [390, 96] : [120, 720];
        cut.onerror = () => { cut.remove(); load(pane); };
        cut.src = "shots/" + style.id + (at === "390" ? "-strip" : "-slice") + ".webp";
        shot.append(cut);
      }
      button.append(shot);
      button.addEventListener("click", () => { if (style === chosen()) goTo(style); else pick(i, true); });
      button.addEventListener("pointerenter", () => load(pane));
      button.addEventListener("keydown", (e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        pick((i + step + sites.length) % sites.length, true);
        $("button", wall.children[openIn[trade]]).focus();
      });
      const foot = make("div", "foot"), open = make("div", "open"), says = make("div"), go = make("a", "go", word(style));
      go.href = where(style);
      go.addEventListener("click", asked);
      says.append(make("p", "asks", style.asks), make("p", "note", style.note));
      open.append(says, go);
      foot.append(make("p", "style", style.style), open);
      pane.append(button, foot);
      wall.append(pane);
    });
    paint(true);
    idle(() => { if (at === "768") $$(".pane", wall).forEach((p) => load(p)); else ahead(); });
  }

  function ahead() {
    const next = wall.children[((openIn[trade] || 0) + 1) % wall.children.length];
    if (next) load(next);
  }

  function asked(e) {
    if (chosen().pages.length) return;
    e.preventDefault();
    toForm();
  }

  function paint(isNew) {
    const style = chosen(), at = list().indexOf(style);
    document.documentElement.style.setProperty("--light", style.light);
    $$(".pane", wall).forEach((pane, i) => {
      pane.classList.toggle("is-open", i === at);
      pane.style.setProperty("--past", i > at ? 1 : 0);
      $("button", pane).setAttribute("aria-expanded", String(i === at));
      if (i === at) load(pane, isNew);
    });
    const go = $(".now .go");
    $(".now .asks").textContent = style.asks;
    $(".now .note").textContent = style.note;
    go.textContent = word(style);
    go.href = where(style);
    $$("h1 a").forEach((a) => { if (a.hash === "#" + trade) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    paintBand();
    lines(isNew);
  }

  function pick(i, keep) {
    openIn[trade] = i;
    paint(false);
    idle(ahead);
    if (keep) address(chosen().id);
  }

  function pickTrade(id) {
    trade = id;
    draw();
  }

  /* The address follows, so that Back from a site comes to the same place. A page inside another one may not be
     allowed to change it, and nothing here depends on it. */
  function address(name) {
    try { history.replaceState(null, "", "#" + name); } catch (err) { /* then it stays as it was */ }
  }

  $$("h1 a").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (a.hash.slice(1) === trade) return;
    pickTrade(a.hash.slice(1));
    address(openIn[trade] ? chosen().id : trade);
  }));
  $(".now .go").addEventListener("click", asked);

  /* ---------- what is behind it ---------- */

  const behind = $(".both"), pair = $(".pair"), rows = pair ? pair.dataset.rows.split(",").map(Number) : []; // no such section while the site in it is off
  let phrase = $(".say a[aria-current]");
  function turnTo(a) {
    const style = links.find(a.dataset.id), n = a.dataset.n, isFirst = n === "1";
    $$(".say a").forEach((one) => { if (one === a) one.setAttribute("aria-current", "true"); else one.removeAttribute("aria-current"); });
    phrase = a;
    const theirs = $(".theirs img"), yours = $(".yours img"), source = $(".yours source");
    theirs.src = "shots/" + (isFirst ? "both-site" : style.id) + "-390.webp";
    theirs.alt = style.client + ", the website";
    source.srcset = "shots/" + (isFirst ? "both-owner" : "behind-" + n) + "-834.webp";
    yours.src = "shots/" + (isFirst ? "both-owner" : "behind-" + n) + "-390.webp";
    yours.alt = "The shop’s side: " + a.textContent;
    $(".took").hidden = !isFirst;
    const go = $(".after .go");
    go.textContent = isFirst ? "Open both sides" : "Open this screen";
    go.href = "viewer.html#" + (isFirst ? style.id + "-both" : a.dataset.id + "-owner-" + a.dataset.screen);
    behind.style.setProperty("--light", style.light);
    lines(false);
  }
  $$(".say a").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (a === phrase) location.href = $(".after .go").href; else turnTo(a);
  }));

  /* ---------- the light: one line from the word you picked to the site and its button ---------- */

  const box = (e, from) => { const a = e.getBoundingClientRect(), b = from.getBoundingClientRect(); return { left: a.left - b.left, right: a.right - b.left, top: a.top - b.top, bottom: a.bottom - b.top, width: a.width }; };
  const put = (section, d) => $$(".light path", section).forEach((p) => p.setAttribute("d", d));

  function lines(isNew) {
    const first = $(".first"), W = first.clientWidth;
    const a = box($("h1 [aria-current]"), first), w = box(wall, first);
    // Clear of the tail of a "p", which only the last line has.
    let y = Math.min(a.bottom + (wide.matches ? -4 : w.top - a.bottom < 24 ? 1 : -3), w.top - 3), d;
    if (wide.matches) {
      d = "M" + a.left + " " + y + " H" + (a.right + 4) + " Q" + (a.right + 22) + " " + y + " " + (a.right + 22) + " " + (y + 18) + " V" + (w.top + 60);
    } else {
      const isLeft = (a.left + a.right) / 2 < W / 2, g = 9, k = Math.min(10, Math.max(4, w.top - y));
      d = isLeft
        ? "M" + a.right + " " + y + " H" + (g + k) + " Q" + g + " " + y + " " + g + " " + (y + k) + " V" + (w.top + 60)
        : "M" + a.left + " " + y + " H" + (W - g - k) + " Q" + (W - g) + " " + y + " " + (W - g) + " " + (y + k) + " V" + (w.top + 60);
      const b = box($(".now .go"), first), x = b.left + b.width / 2;
      if (b.top - w.bottom < 32) d += " M" + x + " " + (w.bottom - 40) + " V" + (b.top + 10);
    }
    put(first, d);
    if (isNew && !still.matches) $$(".light path", first).forEach((p) => { p.classList.remove("is-drawn"); void p.getBoundingClientRect(); p.classList.add("is-drawn"); });

    const A = behind && box($(".theirs"), behind), B = behind && box($(".yours"), behind);
    if (behind && wide.matches) {
      const isFirst = phrase && phrase.dataset.n === "1" && rows[0];
      const y1 = A.top + (isFirst ? rows[0] : 312), y2 = B.top + (isFirst ? rows[1] : 312), m = (A.right + B.left) / 2, turn = Math.min(16, Math.abs(y2 - y1) / 2), way = y2 > y1 ? 1 : -1;
      d = turn < 2 ? "M" + (A.right - 40) + " " + y1 + " H" + (B.left + 30)
        : "M" + (A.right - 40) + " " + y1 + " H" + (m - turn) + " Q" + m + " " + y1 + " " + m + " " + (y1 + way * turn) + " V" + (y2 - way * turn) + " Q" + m + " " + y2 + " " + (m + turn) + " " + y2 + " H" + (B.left + 30);
    } else if (behind) d = "M" + (A.left + A.right) / 2 + " " + (A.bottom - 30) + " V" + (B.top + 30);
    if (behind) put(behind, d);

    const start = $(".start"), band = box($(".band"), start), field = box(form.elements.shop, start), x = wide.matches ? field.left - 24 : 9;
    y = field.bottom - 1;
    put(start, "M" + x + " " + (band.bottom - 20) + " V" + (y - 12) + " Q" + x + " " + y + " " + (x + 12) + " " + y + " H" + field.right);
  }

  let tick = 0, was = size();
  function again() {
    cancelAnimationFrame(tick);
    tick = requestAnimationFrame(() => { if (size() !== was) { was = size(); draw(); } else { lines(false); paintBand(); } });
  }
  addEventListener("resize", again);
  if (window.ResizeObserver) new ResizeObserver(again).observe($("h1"));
  if (document.fonts) document.fonts.ready.then(() => lines(false));

  /* ---------- start ---------- */

  const band = $(".band");
  let bandIsOn = false;
  function paintBand() {
    const style = chosen();
    $(".chosen").textContent = style.note;
    band.style.setProperty("--ground", style.ground);
    if (!bandIsOn) return;
    const isWide = wide.matches, k = innerWidth / (isWide ? 1024 : 390);
    band.style.backgroundImage = "url(shots/" + style.id + (isWide ? "-1024" : "-strip") + ".webp)";
    band.style.backgroundPosition = "0 " + -(isWide ? style.band : Math.min(12, style.strip)) * k + "px";
  }
  function showBand() { if (!bandIsOn) { bandIsOn = true; paintBand(); } }
  if (window.IntersectionObserver) {
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); showBand(); } }, { rootMargin: "1200px" });
    eye.observe(band);
  } else showBand();

  const roll = (to) => to.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });
  function toForm() { showBand(); roll($("#start")); form.elements.shop.focus({ preventScroll: true }); }
  $$('a[href="#start"]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); toForm(); }));
  $$('a[href="#top"]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); roll(document.body); $("h1 [aria-current]").focus({ preventScroll: true }); }));

  const button = $(".send .go"), message = $(".message"), note = form.elements.note;
  button.textContent = STUDIO.email ? "Send it" : "Write the message";
  note.addEventListener("input", () => { note.style.height = "auto"; note.style.height = note.scrollHeight + "px"; });

  function wrong(name, text) {
    const field = form.elements[name];
    $("#" + name + "-wrong").textContent = text;
    if (text) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    return !!text;
  }
  ["shop", "reach"].forEach((name) => form.elements[name].addEventListener("input", () => { if (wrong(name, "")) return; lines(false); }));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const shop = form.elements.shop.value.trim(), reach = form.elements.reach.value.trim(), more = note.value.trim();
    const noShop = wrong("shop", shop ? "" : "We need the shop’s name.");
    const noReach = wrong("reach", /\S+@\S+\.\S+/.test(reach) || reach.replace(/\D/g, "").length >= 7 ? "" : "We need a phone number or an email to answer you.");
    lines(false);
    if (noShop || noReach) { form.elements[noShop ? "shop" : "reach"].focus(); return; }
    const style = chosen(), text = ["We’d like a site like " + style.style + ".", "Our shop: " + shop, "Reach us at: " + reach].concat(more ? [more] : []).join("\n");
    const what = $(".what", message);
    message.hidden = false;
    $("pre", message).textContent = text;
    what.textContent = "";
    if (STUDIO.email) {
      const mail = make("a", "word", STUDIO.email);
      mail.href = "mailto:" + STUDIO.email + "?subject=" + encodeURIComponent("A site for " + shop) + "&body=" + encodeURIComponent(text);
      what.append("Your mail app has the message. Press send there. If nothing opened, write to ", mail);
      location.href = mail.href;
    } else what.textContent = "The studio’s address isn’t set yet, so this gives you the message to copy.";
    what.focus();
  });
  form.addEventListener("input", () => { message.hidden = true; });

  const copy = $(".message .go");
  copy.addEventListener("click", () => {
    const block = $("pre", message), done = (text) => { copy.textContent = text; };
    const byHand = () => { const range = document.createRange(); range.selectNodeContents(block); const picked = getSelection(); picked.removeAllRanges(); picked.addRange(range); done("Copy the marked text"); };
    try { navigator.clipboard.writeText(block.textContent).then(() => done("Copied"), byHand); } catch (err) { byHand(); }
    setTimeout(() => done("Copy it"), 6000);
  });

  /* ---------- where the address says to begin ---------- */

  function fromAddress() {
    const old = new URLSearchParams(location.search).get("like");
    let name = location.hash.slice(1);
    const toStart = name === "start" || name.startsWith("start-");
    if (toStart) name = name.slice(6) || old || "";
    const style = links.find(STUDIO.moved[name] || name);
    if (style) { trade = style.trade; openIn[trade] = list().indexOf(style); }
    else if (links.trades.some((t) => t.id === name)) trade = name;
    return toStart;
  }
  const toStart = fromAddress();
  draw();
  if (toStart) { showBand(); $("#start").scrollIntoView(); }
  addEventListener("hashchange", () => { const start = fromAddress(); draw(); if (start) toForm(); });
})();
