/* The home page: the shelves of sites, the sentence about what is behind them, and the form.
   Without this file the page still reads, and every site on it is a plain link. */
(function () {
  "use strict";
  const STUDIO = window.STUDIO, links = window.STUDIO_LINKS;
  const $ = (what, from) => (from || document).querySelector(what);
  const $$ = (what, from) => Array.from((from || document).querySelectorAll(what));
  const make = (tag, kind, text) => { const e = document.createElement(tag); if (kind) e.className = kind; if (text != null) e.textContent = text; return e; };
  const wide = matchMedia("(min-width:64rem)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  $$(".plain").forEach((e) => e.remove());
  $$(".scripted").forEach((e) => { e.hidden = false; });
  const form = $("form"), like = form.elements.like;

  /* ---------- the shelves: plain links on the page, which open the site itself in a tab of its own ---------- */

  // Inside another page nothing can open in a tab of its own: there the links go to the viewer.
  const isInside = (() => { try { return window.top !== window; } catch (err) { return true; } })();
  const alone = (a) => { a.target = "_blank"; a.rel = "noopener"; };

  $$("[data-open]").forEach((a) => {
    if (!isInside) { alone(a); a.append(make("span", "aloud", ", opens in a new tab")); return; }
    a.href = "viewer.html#" + a.dataset.open;
    a.addEventListener("click", () => { const face = $(".face", a.closest(".tile")); if (face) face.style.viewTransitionName = "site"; });
  });
  addEventListener("pageshow", () => $$(".face").forEach((face) => { face.style.viewTransitionName = ""; }));

  /* The bar says which trade is on the screen. */
  const bar = $(".trades"), shelves = $$(".shelf");
  let now = null;
  function mark() {
    const line = bar.getBoundingClientRect().bottom + innerHeight * 0.3;
    const last = shelves[shelves.length - 1].getBoundingClientRect();
    const here = last.bottom < line ? null : shelves.filter((one) => one.getBoundingClientRect().top <= line).pop() || null;
    if (here === now) return;
    now = here;
    $$("a", bar).forEach((a) => { if (here && a.hash === "#" + here.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }
  let waits = 0;
  addEventListener("scroll", () => { if (!waits) waits = requestAnimationFrame(() => { waits = 0; mark(); }); }, { passive: true });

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
    if (!isInside && !isFirst) { go.href = links.open(style, "owner", a.dataset.screen); alone(go); } else go.removeAttribute("target");
    behind.style.setProperty("--light", style.light);
    lines();
  }
  $$(".say a").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    if (a === phrase) location.href = $(".after .go").href; else turnTo(a);
  }));

  /* ---------- the light: one line from the client's side to the shop's ---------- */

  const box = (e, from) => { const a = e.getBoundingClientRect(), b = from.getBoundingClientRect(); return { left: a.left - b.left, right: a.right - b.left, top: a.top - b.top, bottom: a.bottom - b.top, width: a.width }; };

  function lines() {
    if (!behind) return;
    const A = box($(".theirs"), behind), B = box($(".yours"), behind);
    let d;
    if (wide.matches) {
      const isFirst = phrase && phrase.dataset.n === "1" && rows[0];
      const y1 = A.top + (isFirst ? rows[0] : 312), y2 = B.top + (isFirst ? rows[1] : 312), m = (A.right + B.left) / 2, turn = Math.min(16, Math.abs(y2 - y1) / 2), way = y2 > y1 ? 1 : -1;
      d = turn < 2 ? "M" + (A.right - 40) + " " + y1 + " H" + (B.left + 30)
        : "M" + (A.right - 40) + " " + y1 + " H" + (m - turn) + " Q" + m + " " + y1 + " " + m + " " + (y1 + way * turn) + " V" + (y2 - way * turn) + " Q" + m + " " + y2 + " " + (m + turn) + " " + y2 + " H" + (B.left + 30);
    } else d = "M" + (A.left + A.right) / 2 + " " + (A.bottom - 30) + " V" + (B.top + 30);
    $$(".light path", behind).forEach((p) => p.setAttribute("d", d));
  }
  let tick = 0;
  addEventListener("resize", () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(() => { lines(); mark(); }); });
  if (window.ResizeObserver && behind) new ResizeObserver(lines).observe(behind);

  /* ---------- start ---------- */

  links.trades.forEach((trade) => {
    const group = make("optgroup");
    group.label = trade.word[0].toUpperCase() + trade.word.slice(1);
    links.of(trade.id).forEach((style) => { const one = make("option", "", style.short); one.value = style.id; group.append(one); });
    like.append(group);
  });
  const chosen = () => links.find(like.value);
  const roll = (to) => to.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });

  const button = $(".send .go"), message = $(".message"), note = form.elements.note;
  button.textContent = STUDIO.email ? "Send it" : "Write the message";
  note.addEventListener("input", () => { note.style.height = "auto"; note.style.height = note.scrollHeight + "px"; });

  function wrong(name, text) {
    const field = form.elements[name];
    $("#" + name + "-wrong").textContent = text;
    if (text) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
    return !!text;
  }
  ["shop", "reach"].forEach((name) => form.elements[name].addEventListener("input", () => { wrong(name, ""); }));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const shop = form.elements.shop.value.trim(), reach = form.elements.reach.value.trim(), more = note.value.trim();
    const noShop = wrong("shop", shop ? "" : "We need the shop’s name.");
    const noReach = wrong("reach", /\S+@\S+\.\S+/.test(reach) || reach.replace(/\D/g, "").length >= 7 ? "" : "We need a phone number or an email to answer you.");
    if (noShop || noReach) { form.elements[noShop ? "shop" : "reach"].focus(); return; }
    const style = chosen(), text = ["We’d like a site like " + style.short + " (" + style.style + ").", "Our shop: " + shop, "Reach us at: " + reach].concat(more ? [more] : []).join("\n");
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

  /* #barbers and #timetable are places on this page. #start-timetable is the form, with that site chosen. */
  function fromAddress() {
    const old = new URLSearchParams(location.search).get("like");
    let name = location.hash.slice(1);
    const toStart = name === "start" || name.startsWith("start-");
    if (toStart) name = name.slice(6) || old || "";
    const style = links.find(STUDIO.moved[name] || name);
    if (style) like.value = style.id;
    if (toStart) { roll($("#start")); return; }
    const tile = style && document.getElementById(style.id);
    if (tile) { roll(tile.closest(".shelf")); tile.parentNode.scrollLeft = tile.offsetLeft - tile.parentNode.offsetLeft - 20; }
  }
  lines();
  mark();
  fromAddress();
  addEventListener("hashchange", fromAddress);
})();
