// Browser test: the simpler phone booking page (Dec 1 2026).
//   1. the head: "Book an appointment", Evelyn's one line, two buttons of the same width, the link to Services & Pricing
//   2. "Book your first visit" opens the services a new client can book (price, time, deposit); "Book your next visit" is quick rebooking
//   3. Services & Pricing: full-width rows on a phone that open in place (cards on a computer), each service with its price,
//      time and any deposit beside it
//   4. the distractions are gone (the products help line, the floating Everything Lumevina tab in the hub copy)
//   5. the small Last-minute openings link shows only while there are openings to promote
// Run (the site served on localhost:8765, as in the other browser tests):
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/booking-head.js [http://localhost:8765] [/tmp/shots]
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const BASE = process.argv[2] || "http://localhost:8765";
const SHOTS = process.argv[3] || "";
const ROOT = path.resolve(__dirname, "..", "..");
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);
const norm = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const txt = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, " ").trim()).catch(() => null);

(async () => {
  const browser = await chromium.launch();
  const open = async (url, opts = {}) => {
    const phone = !opts.desktop;
    const ctx = await browser.newContext(phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    if (opts.init) await ctx.addInitScript(opts.init);
    const page = await ctx.newPage();
    page.errs = [];
    page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
    await page.goto(BASE + url, { waitUntil: "load" });
    await settle(page, 1600);
    return page;
  };
  const shot = async (p, name) => { if (SHOTS) { await settle(p, 300); await p.screenshot({ path: SHOTS + "/" + name + ".png" }); } };
  const jump = async (p, sel, gap = 74) => {
    // scroll in steps (the page reveals its sections as they come into view), then land with the section under the header
    const where = () => p.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY), sel);
    const to = (y) => p.evaluate((a) => window.scrollTo({ top: a, behavior: "instant" }), y);
    let y = await where();
    for (let i = 0; i <= 6; i++) { await to(Math.max(0, (y - gap) * i / 6)); await settle(p, 80); }
    await settle(p, 700); y = await where(); await to(Math.max(0, y - gap)); await settle(p, 900);
  };
  const box = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });

  // ── 1. the head ──
  console.log("\n== the head ==");
  let p = await open("/index.html");
  const head = await p.evaluate(() => {
    const s = document.querySelector("#services .shop-head");
    const t = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : null);
    return { h: t(s.querySelector("h2")), sub: t(s.querySelector(".section-sub")), doors: Array.from(s.querySelectorAll(".book-door")).map(t),
      explore: t(s.querySelector(".book-explore")), eyebrow: !!s.querySelector(".eyebrow"), menuTitle: t(document.querySelector("#svc-menu .wax-title")) };
  });
  ok("the headline is Book an appointment", head.h === "Book an appointment", head.h);
  ok("one line under it, in Evelyn's words", head.sub === "Custom Facials, Advanced Facials, Acne Program & Waxing", head.sub);
  ok("the two buttons: Book your next visit, Book your first visit", JSON.stringify(head.doors) === JSON.stringify(["Book your next visit", "Book your first visit"]), JSON.stringify(head.doors));
  ok("the link under them: View services & pricing ↓", head.explore === "View services & pricing ↓", head.explore);
  ok("no eyebrow line above the headline", !head.eyebrow);
  ok("the menu's heading is Services & Pricing", head.menuTitle === "Services & Pricing", head.menuTitle);
  ok("nothing sits between that heading and the rows (no paragraph telling clients to tap)", await p.evaluate(() => { const h = document.querySelector("#svc-menu .wax-head"); return !!h && h.children.length === 1 && !document.querySelector("#svc-menu .wax-sub"); }));
  ok("the name is Acne Program on the page: the top line, the menu's group, the New Clients link; no Bootcamp anywhere", /Acne Program & Waxing/.test(await p.evaluate(() => document.querySelector("#services .shop-head .section-sub").textContent)) && !!(await p.$('.sector-btn[data-sector="acne"] .sector-name:text-is("Acne Program")')) && !!(await p.$('a[data-book-service="new-client-consultation-acne"]:text-is("Acne Program")')) && !/bootcamp/i.test(await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll("script,style,template").forEach((n) => n.remove()); return c.textContent; })));
  const acneAsk = await p.evaluate(() => ["tell me about the acne program", "what is the acne bootcamp", "I have acne, where do I start"].map((q) => { const r = window.LumevinaAsk.classify(q); return r && r.answer || ""; }));
  ok("the chat says Acne Program, whichever name the client types, and never Bootcamp", /Acne Program/.test(acneAsk[0]) && /Acne Program/.test(acneAsk[1]) && acneAsk.every((a) => !/bootcamp/i.test(a)), JSON.stringify(acneAsk.map((a) => a.slice(0, 80))));
  const gift = await p.evaluate(() => ({ gift: document.querySelector("#gift").textContent.replace(/\s+/g, " "), services: document.querySelector("#services").textContent.replace(/\s+/g, " "), last: document.querySelector("#services .section-inner").lastElementChild.className, note: !!document.querySelector("#services .shop-note") }));
  ok("the certificate note is in the gift card section, not under the services", /Certificates can be applied to any treatment\./.test(gift.gift) && !/Certificates can be applied/.test(gift.services));
  ok("and nothing follows the menu: no note, no Book with Evelyn line", /wax-menu/.test(gift.last) && !gift.note && !/Book with Evelyn/.test(gift.services));
  const page = await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll("script,style,template").forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, " "); });
  for (const gone of ["Explore Every Service", "Explore every service", "Explore all treatments", "Returning clients — Book now", "New clients — Start here", "Your glow, on your schedule", "Need help choosing products", "Facials, ProCell, peels, acne care and waxing", "Tap a group to open it", "Each service shows its price, time", "Prefer a date on the books right away", "Acne Bootcamp"])
    ok('"' + gone + '" is gone from the page', !page.includes(gone));

  const g = await p.evaluate(() => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    const [a, b] = document.querySelectorAll(".book-door");
    const sub = document.querySelector("#services .shop-head .section-sub"), h2 = document.querySelector("#services .shop-head h2");
    const fill = (e) => getComputedStyle(e).backgroundColor;
    return { a: r(a), b: r(b), sub: r(sub), h2: r(h2), fa: fill(a), fb: fill(b), vw: innerWidth, display: [getComputedStyle(a).display, getComputedStyle(b).display] };
  });
  ok("both buttons are the same width", Math.abs(g.a.w - g.b.w) < 1, g.a.w + " vs " + g.b.w);
  ok("and the same height", Math.abs(g.a.h - g.b.h) < 1.5, g.a.h + " vs " + g.b.h);
  ok("and stand on the same left edge", Math.abs(g.a.l - g.b.l) < 1);
  ok("one under the other, with a small gap", g.b.t - g.a.b > 4 && g.b.t - g.a.b < 18, String(g.b.t - g.a.b));
  ok("with room at the sides of a phone", g.a.l >= 16 && g.a.r <= g.vw - 16, g.a.l + ".." + g.a.r);
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; };
  ok("Book your next visit is the filled one (dark), Book your first visit is the outlined one", lum(g.fa) < 60 && (/rgba\(\s*0,\s*0,\s*0,\s*0\)|transparent/.test(g.fb) || (g.fb.match(/[\d.]+/g) || [])[3] === "0"), g.fa + " / " + g.fb);
  ok("the space from the line above to the first button is tight", g.a.t - g.sub.b <= 28, String(g.a.t - g.sub.b));
  ok("the headline sits right on its line", g.sub.t - g.h2.b <= 20, String(g.sub.t - g.h2.b));
  await jump(p, "#services");
  const first = await p.evaluate(() => { const b = document.querySelector(".book-explore").getBoundingClientRect(); const d = document.querySelectorAll(".book-door")[1].getBoundingClientRect(); return { door: d.bottom, explore: b.bottom, vh: innerHeight }; });
  ok("both buttons and the link below them are on the first screen of the section", first.explore < first.vh - 80, JSON.stringify(first));
  await shot(p, "1-head-v2");
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  // a smaller phone: still both buttons on the first screen
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const sp = await ctx.newPage();
    await sp.goto(BASE + "/index.html", { waitUntil: "load" }); await settle(sp, 1500);
    await jump(sp, "#services");
    const small = await sp.evaluate(() => { const d = document.querySelectorAll(".book-door"); return { a: d[0].getBoundingClientRect().width, b: d[1].getBoundingClientRect().width, bottom: d[1].getBoundingClientRect().bottom, vh: innerHeight, over: document.documentElement.scrollWidth > innerWidth }; });
    ok("on a 360 × 640 phone the buttons are still equal and on the first screen, with no sideways scroll", Math.abs(small.a - small.b) < 1 && small.bottom < small.vh - 60 && !small.over, JSON.stringify(small));
    await ctx.close();
  }

  // a computer: side by side, still the same width
  p = await open("/index.html", { desktop: true });
  const dg = await p.evaluate(() => { const [a, b] = Array.from(document.querySelectorAll(".book-door")).map((e) => e.getBoundingClientRect()); return { aw: a.width, bw: b.width, same: Math.abs(a.top - b.top) < 2, gap: b.left - a.right }; });
  ok("on a computer the two buttons sit side by side at the same width", Math.abs(dg.aw - dg.bw) < 1 && dg.same && dg.gap > 4, JSON.stringify(dg));
  await p.context().close();

  // ── 2. the first visit and the next visit (booking on GlossGenius: the default) ──
  console.log("\n== Book your first visit / Book your next visit (GlossGenius) ==");
  p = await open("/index.html");
  await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  const ggUrl = await p.evaluate(() => window.LumevinaBooking && window.LumevinaBooking.external);
  ok("booking runs on GlossGenius in this mode", !!ggUrl && /^https:\/\//.test(ggUrl), ggUrl);
  await jump(p, "#services");
  const doorNew = '.book-door[data-door="new"]', doorBack = '.book-door[data-door="returning"]';
  await p.click(doorNew); await settle(p, 800);
  const fv = await p.evaluate(() => {
    const s = document.querySelector(".fv-sheet");
    const t = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : "");
    return {
      shown: !!s && !s.hidden && s.classList.contains("show"), title: t(s.querySelector(".svc-title")), modal: s.getAttribute("aria-modal"),
      items: Array.from(s.querySelectorAll(".fv-item")).map((li) => ({ name: t(li.querySelector(".fv-name")), svc: t(li.querySelector(".fv-svc")), why: t(li.querySelector(".fv-why")), note: t(li.querySelector(".fv-note")),
        lines: Array.from(li.querySelectorAll(".fv-line")).map((l) => ({ t: t(l.querySelector(".fv-line-t strong")), facts: t(l.querySelector(".fv-line-t small")), price: t(l.querySelector(".fv-line-p")), book: !!l.querySelector("button.fv-book") })) })),
      gg: !s.querySelector(".fv-gg").hidden, locked: document.documentElement.classList.contains("svc-open"),
    };
  });
  ok("Book your first visit opens the list of what a new client can book", fv.shown && fv.title === "Book your first visit" && fv.modal === "true", JSON.stringify([fv.shown, fv.title]));
  ok("it shows three clear choices, in this order: a custom facial, an acne program visit, a skincare consultation", JSON.stringify(fv.items.map((i) => i.name)) === JSON.stringify(["Custom facial", "Acne Program visit", "Skincare consultation"]), JSON.stringify(fv.items.map((i) => i.name)));
  ok("the first choice says which service it is on GlossGenius, and shows $220 with no sentence explaining why", fv.items[0].svc === "New Clients Start Here" && fv.items[0].why === "" && fv.items[0].lines.some((l) => /\$220/.test(l.price)), JSON.stringify([fv.items[0].svc, fv.items[0].why]));
  ok("the consultation choice says who it's for", /begin with products first/i.test(fv.items[2].note), fv.items[2].note);
  const flat = fv.items.flatMap((i) => i.lines.map((l) => [l.t, l.facts, l.price].join(" | ")));
  ok("each bookable line has its time, deposit and price", JSON.stringify(flat) === JSON.stringify([
    "Consultation + Custom Facial | 60 min · $50 deposit | $220",
    "Consultation + Custom Facial with Dermaplaning | 70 min · $50 deposit | from $250",
    "New Client Consultation + Treatment | 80 min · $50 deposit | $220",
    "In-Person Consultation | 45 min · paid in full | $75",
  ]), JSON.stringify(flat));
  ok("every line has its own Book button", fv.items.every((i) => i.lines.every((l) => l.book)));
  ok("New Clients Start Here carries Evelyn's sentence", /^Your first visit includes a skin consultation, a review of your skincare routine, and a facial tailored to your skin\.$/.test(fv.items[0].note), fv.items[0].note);
  ok("Acne Program points acne clients to its first visit", /^If acne is your main concern, start here\.$/.test(fv.items[1].note), fv.items[1].note);
  ok("the page behind it doesn't scroll while it's open", fv.locked);
  ok("on GlossGenius it says where the booking opens", fv.gg);
  const sheetBox = await box(p, ".fv-sheet");
  ok("the sheet fits a phone: no sideways scroll", await p.evaluate(() => { const s = document.querySelector(".fv-sheet .svc-scroll"); return s.scrollWidth <= s.clientWidth + 1; }) && sheetBox.r <= 391);
  await shot(p, "2-first-visit-v2");
  await p.evaluate(() => { document.querySelector(".fv-sheet .svc-scroll").scrollTop = 99999; }); await settle(p, 300);
  await shot(p, "2-first-visit-v2-bottom");
  await p.keyboard.press("Escape"); await settle(p, 500);
  ok("Escape closes it and puts focus back on the button", await p.evaluate(() => document.querySelector(".fv-sheet").hidden && document.activeElement === document.querySelector('.book-door[data-door="new"]')));
  await jump(p, "#services");
  await p.click(doorNew); await settle(p, 700);
  await p.click('.fv-line:has-text("New Client Consultation + Treatment") .fv-book'); await settle(p, 700);
  const afterBook = await p.evaluate(() => ({ opened: window.__opened.slice(), sheetHidden: document.querySelector(".fv-sheet").hidden }));
  ok("a Book button there closes the list and sends the client to GlossGenius", afterBook.sheetHidden && afterBook.opened.length === 1 && afterBook.opened[0] === ggUrl, JSON.stringify(afterBook));
  await p.evaluate(() => { window.__opened.length = 0; });
  await jump(p, "#services");
  await p.click(doorBack); await settle(p, 600);
  const next = await p.evaluate(() => ({ opened: window.__opened.slice(), hash: location.hash }));
  ok("Book your next visit goes straight to GlossGenius (one tap to rebook), without leaving the page", next.opened.length === 1 && next.opened[0] === ggUrl && next.hash === "", JSON.stringify(next));
  // the menu's "New here? Start here" opens the same list
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" })); await settle(p, 400);
  await p.click(".nav-toggle"); await settle(p, 800);
  await p.click(".mobile-menu .mm-new"); await settle(p, 900);
  const viaMenu = await p.evaluate(() => ({ sheet: !document.querySelector(".fv-sheet").hidden, menuHidden: document.querySelector("#mobile-menu").hidden, title: document.querySelector(".fv-sheet .svc-title").textContent }));
  ok("the menu's New here? Start here opens the same list and the menu steps aside", viaMenu.sheet && viaMenu.menuHidden && viaMenu.title === "Book your first visit", JSON.stringify(viaMenu));
  await p.keyboard.press("Escape"); await settle(p, 500);
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  // ── 3. the same, with booking on the website (preview v4) ──
  console.log("\n== the same with booking on the website (v4) ==");
  p = await open("/index.html?preview=v4");
  await jump(p, "#services");
  await p.click(doorNew); await settle(p, 800);
  ok("the list doesn't send anyone to GlossGenius", await p.evaluate(() => document.querySelector(".fv-sheet .fv-gg").hidden));
  // every service in the list is one that can be booked here
  const bookable = await p.evaluate(() => Array.from(document.querySelectorAll(".fv-line .fv-book")).map((b) => {
    const label = b.getAttribute("aria-label").replace(/^Book /, "");
    return label;
  }));
  ok("four lines, each with a Book button", bookable.length === 4, JSON.stringify(bookable));
  const ids = await p.evaluate(() => { const S = window.LUMEVINA_SERVICES; const out = []; S.menu.forEach((gr) => (gr.subs || [{ items: gr.items }]).forEach((sg) => sg.items.forEach((s) => { if (s.first) (s.options || [s]).forEach((o) => out.push(o.id)); }))); return out; });
  ok("each one is a service the booking can take on the website", await p.evaluate((l) => l.every((id) => !!window.LumevinaBooking.service(id)), ids), JSON.stringify(ids));
  await p.click('.fv-line:has-text("New Client Consultation + Treatment") .fv-book'); await settle(p, 1800);
  const acne = await p.evaluate(() => { const o = document.querySelector(".booking-overlay"), w = document.querySelector(".bkl"), nm = document.querySelector(".bkl-pick-name"), pr = document.querySelector('[data-client="new"]');
    return { sheet: document.querySelector(".fv-sheet").hidden, modalOpen: !!o && !o.hidden && getComputedStyle(o).display !== "none", client: pr && pr.getAttribute("aria-pressed"), name: nm ? nm.textContent : "", top: Math.round(w.getBoundingClientRect().top),
      when: (document.querySelector(".bkl-when") || {}).textContent, meta: (document.querySelector(".bkl-meta") || {}).textContent }; });
  ok("Book on the acne visit closes the list and lands on the calendar, with New client and that visit already chosen (no pop-up in between)", acne.sheet && !acne.modalOpen && acne.client === "true" && /New Client Consultation \+ Treatment/.test(acne.name) && acne.top >= 0 && acne.top < 140, JSON.stringify(acne));
  ok("the choice carries its time, price and deposit", /80 min/.test(acne.meta) && /\$220/.test(acne.meta) && /\$50 deposit/.test(acne.meta), acne.meta);
  await shot(p, "3-acne-visit-calendar-v4");
  await jump(p, "#services");
  await p.click(doorBack); await settle(p, 1500);
  const ret = await p.evaluate(() => ({ pressed: (document.querySelector('[data-client="returning"]') || {}).getAttribute && document.querySelector('[data-client="returning"]').getAttribute("aria-pressed"), top: Math.round(document.querySelector(".bkl").getBoundingClientRect().top) }));
  ok("Book your next visit goes to the calendar with Returning client already chosen", ret.pressed === "true" && ret.top >= 0 && ret.top < 140, JSON.stringify(ret));
  const order = await p.evaluate(() => ["bkl-client", "bkl-pick", "bkl-addons", "bkl-cal", "bkl-times"].map((c) => { const e = document.querySelector("." + c); return e && !e.hidden && e.getClientRects().length ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }));
  ok("on a phone it reads in the order they choose: client type, treatment, the extras they can add, then the calendar and times", order.every((y) => y !== null) && order.every((y, i) => i === 0 || y > order[i - 1]), JSON.stringify(order));
  await shot(p, "3-next-visit-v4");
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  // ── 4. Services & Pricing: rows on a phone ──
  console.log("\n== Services & Pricing on a phone: rows that open in place ==");
  p = await open("/index.html");
  await jump(p, "#svc-menu");
  const rows = await p.$$eval(".sector-grid .sector-btn", (els) => els.map((e) => { const r = e.getBoundingClientRect(); const face = e.querySelector(".sector-face"); const cs = getComputedStyle(face); const chev = e.querySelector(".sector-chev").getBoundingClientRect();
    return { name: e.querySelector(".sector-name").textContent.trim(), price: e.querySelector(".sector-price").textContent.trim(), text: e.innerText.replace(/\s+/g, " ").trim(), tags: e.querySelectorAll(".sector-tag").length, chev: chev.width > 0, w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), bg: cs.backgroundColor, layers: Array.from(e.querySelectorAll(".sl")).every((s) => getComputedStyle(s).display === "none"), word: e.querySelector(".t-open") ? getComputedStyle(e.querySelector(".t-open")).display : "" }; }));
  ok("six groups, one row each", rows.length === 6, JSON.stringify(rows.map((r) => r.name)));
  ok("every row is full width (the same as the page column)", rows.every((r) => r.w === rows[0].w && r.w >= 340 && r.l === rows[0].l), JSON.stringify(rows.map((r) => r.w)));
  ok("and a slim one: a single line, under 72px tall", rows.every((r) => r.h > 44 && r.h < 72), JSON.stringify(rows.map((r) => r.h)));
  ok("no stacked-card edges and no card fill", rows.every((r) => r.layers && /rgba\(0, 0, 0, 0\)|transparent/.test(r.bg)), JSON.stringify(rows.map((r) => r.bg)));
  ok("each row is just the name, what it starts at and an arrow, like Facials · from $200 ⌄ (no counts)", JSON.stringify(rows.map((r) => r.name)) === JSON.stringify(["Facials", "ProCell Microchanneling", "Peels", "Acne Program", "Consultations", "Waxing"]) && rows.every((r) => r.tags === 0 && r.chev && r.text === r.name + " " + r.price && /^from \$[\d,]+$/.test(r.price)), JSON.stringify(rows.map((r) => r.text)));
  ok("the Open/Close words are gone (the chevron is the cue)", rows.every((r) => r.word === "none"));
  await shot(p, "4-rows-closed");
  const sec = (k) => '.sector-btn[data-sector="' + k + '"]';
  const state = () => p.evaluate(() => Array.from(document.querySelectorAll(".sector-btn")).map((b) => { const pn = document.querySelector('.sector-panel[data-sector="' + b.dataset.sector + '"]'); return { k: b.dataset.sector, open: b.getAttribute("aria-expanded") === "true", panelShown: !pn.hidden, next: b.nextElementSibling === pn, gap: Math.round(pn.getBoundingClientRect().top - b.getBoundingClientRect().bottom) }; }));
  ok("all closed to start", (await state()).every((s) => !s.open && !s.panelShown));
  await p.click(sec("facials")); await settle(p, 900);
  let st = await state();
  ok("tapping Facials opens it right under its row", st.find((s) => s.k === "facials").open && st.find((s) => s.k === "facials").panelShown && st.find((s) => s.k === "facials").next && Math.abs(st.find((s) => s.k === "facials").gap) <= 3, JSON.stringify(st.find((s) => s.k === "facials")));
  ok("the others stay closed", st.filter((s) => s.k !== "facials").every((s) => !s.open && !s.panelShown));
  const rowTop = await p.evaluate(() => Math.round(document.querySelector('.sector-btn[data-sector="facials"]').getBoundingClientRect().top));
  ok("the row comes up under the header, so its services are on screen", rowTop >= 50 && rowTop <= 260, String(rowTop));
  await shot(p, "4-rows-facials-open");
  await p.click(sec("waxing")); await settle(p, 900);
  st = await state();
  ok("opening Waxing closes Facials and opens Waxing under its row", !st.find((s) => s.k === "facials").panelShown && st.find((s) => s.k === "waxing").panelShown && st.find((s) => s.k === "waxing").next, JSON.stringify(st.filter((s) => s.open || s.panelShown)));
  await shot(p, "4-rows-waxing-open");
  await p.click(sec("waxing")); await settle(p, 500);
  ok("tapping the open row closes it", (await state()).every((s) => !s.open && !s.panelShown));
  ok("the whole page never scrolls sideways", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

// inside each service: the price, the time and any deposit on one line, with Book at the end of it
  console.log("\n== inside each service: price · time · deposit, then Book ==");
  let checked = 0; const bad = [];
  for (const k of ["facials", "procell", "peels", "acne", "consult", "waxing"]) {
    await p.click(sec(k)); await settle(p, 550);
    const res = await p.evaluate((key) => {
      const S = window.LUMEVINA_SERVICES, out = [];
      const money = (n) => "$" + Number(n).toLocaleString("en-US");
      document.querySelectorAll('.sector-panel[data-sector="' + key + '"] .wax-row[data-service]').forEach((row) => {
        const facts = row.querySelector(".wax-facts"), btn = row.querySelector(".wax-book");
        if (!facts || !btn) return;                       // the headings above the options have neither
        const id = row.getAttribute("data-service"), svc = S.get(id);
        if (!svc) return;
        // what the booking itself uses for this service: the price, the time, the deposit (an option inherits its parent's; "paid in full" when the deposit is the whole price)
        const priceText = id === "after-hours-facial" ? "+" + money(svc.price) : (svc.from ? "from " : "") + money(svc.price);
        const want = [priceText].concat(svc.min ? [svc.min + " min"] : [], Number(svc.deposit) > 0 ? [svc.price > 0 && Number(svc.deposit) >= svc.price ? "paid in full" : money(svc.deposit) + " deposit"] : []).join(" · ");
        const got = facts.textContent.replace(/\s+/g, " ").trim();
        const name = row.querySelector(".wax-item"), fb = facts.getBoundingClientRect(), bb = btn.getBoundingClientRect(), nb = name.getBoundingClientRect(), rb = row.getBoundingClientRect();
        const problems = [];
        if (got !== want) problems.push("'" + got + "' is not '" + want + "'");
        if (fb.height === 0) problems.push("not shown");
        if (Math.abs((fb.top + fb.bottom) / 2 - (bb.top + bb.bottom) / 2) > 14) problems.push("not on Book's line");
        if (fb.right > bb.left - 2) problems.push("runs into Book");
        if (nb.bottom > fb.top + 2) problems.push("the name is not above it");
        if (bb.right > innerWidth + 1 || rb.right > innerWidth + 1) problems.push("past the screen edge");
        ["wax-price", "wax-meta"].forEach((c) => { const e = row.querySelector("." + c); if (e && e.getBoundingClientRect().height > 0) problems.push(c + " is still shown beside it"); });
        out.push({ id, problems });
      });
      return out;
    }, k);
    res.forEach((r) => { checked++; if (r.problems.length) bad.push(r.id + ": " + r.problems.join("; ")); });
    await p.click(sec(k)); await settle(p, 250);
  }
  ok("every service shows its price, time and any deposit on one line with Book, and nothing overlaps (" + checked + " lines)", checked >= 35 && bad.length === 0, bad.slice(0, 4).join(" | ") || checked);
  ok("the four peels each say $50 deposit", await (async () => { await p.click(sec("peels")); await settle(p, 450); const t = await p.$$eval('.sector-panel[data-sector="peels"] .wax-facts', (e) => e.map((x) => x.textContent.trim())); await p.click(sec("peels")); return t.length === 4 && t.every((x) => /· \$50 deposit$/.test(x)); })());
  ok("a wax at $30 or less says no deposit, and a wax over $30 says $30 deposit", await (async () => { await p.click(sec("waxing")); await settle(p, 450); const t = await p.evaluate(() => { const S = window.LUMEVINA_SERVICES; return Array.from(document.querySelectorAll('.sector-panel[data-sector="waxing"] .wax-row[data-service]')).map((r) => { const f = r.querySelector(".wax-facts"), s = S.get(r.getAttribute("data-service")); return f && s ? { price: s.price, facts: f.textContent.replace(/\s+/g, " ").trim() } : null; }).filter(Boolean); }); await p.click(sec("waxing")); const low = t.filter((x) => x.price <= 30), high = t.filter((x) => x.price > 30); return low.length >= 3 && high.length >= 3 && low.every((x) => !/deposit/.test(x.facts)) && high.every((x) => /· \$30 deposit$/.test(x.facts)); })());
  ok("the five Facials lines say $50 deposit", await (async () => { await p.click(sec("facials")); await settle(p, 450); const a = await p.$$eval('.sector-panel[data-sector="facials"] .wax-row--option .wax-facts', (e) => e.map((x) => x.textContent.trim())); await p.click(sec("facials")); return a.length === 5 && a.every((x) => /· \$50 deposit$/.test(x)); })());

  // descriptions: two lines on a phone, the sentence with a link never cut
  await p.click(sec("facials")); await settle(p, 500);
  const clamp = await p.evaluate(() => {
    const m = document.querySelector('.wax-row[data-service="new-client-menu"] .wax-desc-main'), l = document.querySelector('.wax-row[data-service="new-client-menu"] .wax-desc-link');
    const lh = parseFloat(getComputedStyle(m).lineHeight) || 18;
    return { clamp: getComputedStyle(m).webkitLineClamp, lines: Math.round(m.getBoundingClientRect().height / lh), linkIn: !!l.querySelector("a") && l.getBoundingClientRect().height > 0, linkClamped: !!l.closest(".wax-desc-main"), cut: m.scrollHeight > m.clientHeight + 1, tail: l.textContent.trim() };
  });
  ok("a long description is cut to two lines on a phone", clamp.clamp === "2" && clamp.lines <= 2 && clamp.cut, JSON.stringify(clamp));
  ok("but the sentence with the Acne Program link is whole and visible", clamp.linkIn && !clamp.linkClamped && clamp.tail === "If acne is your main concern, start with Acne Program.", clamp.tail);
  ok("the full description is one tap away (the service pop-up)", await p.evaluate(() => { const row = document.querySelector('.wax-row[data-service="new-client-menu"] .wax-item'); return row.getAttribute("role") === "button" && /full details/.test(row.getAttribute("aria-label")); }));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));

  // the same page, resized: panels follow the screen
  await p.setViewportSize({ width: 1280, height: 800 }); await settle(p, 700);
  const wide = await p.evaluate(() => ({ inHolder: Array.from(document.querySelectorAll(".sector-panel")).every((x) => x.parentElement.classList.contains("sector-panels")), cols: getComputedStyle(document.querySelector(".sector-grid")).gridTemplateColumns.split(" ").length, layers: getComputedStyle(document.querySelector(".sector-grid .sl")).display, clamp: getComputedStyle(document.querySelector(".wax-desc-main")).webkitLineClamp }));
  ok("widened to a computer, the panels go back below the cards", wide.inHolder, JSON.stringify(wide));
  ok("and the groups are cards again (3 across, edges showing), descriptions whole", wide.cols === 3 && wide.layers !== "none" && wide.clamp === "none", JSON.stringify(wide));
  await p.setViewportSize({ width: 390, height: 844 }); await settle(p, 700);
  ok("narrowed again, each panel sits under its row", await p.evaluate(() => Array.from(document.querySelectorAll(".sector-btn")).every((b) => b.nextElementSibling && b.nextElementSibling.classList.contains("sector-panel") && b.nextElementSibling.dataset.sector === b.dataset.sector)));
  await p.context().close();

  // a computer from the start: cards, the menu below them
  p = await open("/index.html", { desktop: true });
  await p.click(sec("facials")); await settle(p, 700);
  const d2 = await p.evaluate(() => { const pn = document.querySelector('.sector-panel[data-sector="facials"]'), g = document.querySelector(".sector-grid").getBoundingClientRect(); return { below: pn.getBoundingClientRect().top >= g.bottom - 1, inHolder: pn.parentElement.classList.contains("sector-panels"), open: !pn.hidden }; });
  ok("on a computer Facials opens below the cards, as before", d2.open && d2.below && d2.inHolder, JSON.stringify(d2));
  ok("and its lines keep their price at the right and the time under the name (the one-line facts are for phones)", await p.evaluate(() => { const r = document.querySelector('.wax-row[data-service="lumevina-custom-facial"]'); return r.querySelector(".wax-price").getBoundingClientRect().height > 0 && r.querySelector(".wax-meta").getBoundingClientRect().height > 0 && r.querySelector(".wax-facts").getBoundingClientRect().height === 0; }));
  ok("and the cards have no counts either", (await p.$$(".sector-tag")).length === 0);
  await shot(p, "4-desktop-cards");
  await p.context().close();

  // ── 4b. links land on the booking buttons, whatever the page above did on the way down ──
  console.log("\n== links to the booking area land on it ==");
  {
    const landed = (pg) => pg.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const d = document.querySelectorAll(".book-door"); return { sec: Math.round(r("#services").top), door: Math.round(d[0].getBoundingClientRect().top), door2: Math.round(d[1].getBoundingClientRect().bottom), vh: innerHeight }; });
    const good = (l) => Math.abs(l.sec - 76) <= 8 && l.door > 60 && l.door2 < l.vh - 40;
    p = await open("/index.html");
    const before = await p.evaluate(() => Math.round(document.querySelector("#services").getBoundingClientRect().top + scrollY));
    await p.locator('.hero a[href="#services"]').first().click(); await settle(p, 5500);
    let l = await landed(p);
    const after = await p.evaluate(() => Math.round(document.querySelector("#services").getBoundingClientRect().top + scrollY));
    ok("the hero's Book an appointment lands on the two booking buttons (the shop above changed size on the way by " + (before - after) + "px)", good(l), JSON.stringify(l));
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" })); await settle(p, 500);
    await p.click(".nav-toggle"); await settle(p, 800);
    await p.click('.mm-links a[href="#services"]'); await settle(p, 5500);
    l = await landed(p);
    ok("the menu's Services link lands there too", good(l), JSON.stringify(l));
    await p.click(".book-explore"); await settle(p, 3000);
    const menu = await p.evaluate(() => ({ sec: Math.round(document.querySelector("#svc-menu").getBoundingClientRect().top), title: Math.round(document.querySelector("#svc-menu .wax-title").getBoundingClientRect().top) }));
    ok("View services & pricing ↓ lands on the Services & Pricing heading, clear of the header", Math.abs(menu.sec - 76) <= 8 && menu.title > 62, JSON.stringify(menu));
    ok("no page errors", p.errs.length === 0, p.errs.join("; "));
    await p.context().close();

    p = await open("/index.html", { desktop: true });
    await p.click('header a[href="#services"], .nav a[href="#services"]'); await settle(p, 5500);
    l = await landed(p);
    ok("on a computer the nav's Services link lands on it too", good(l), JSON.stringify(l));
    await p.context().close();
  }

  // ── 5. the distractions ──
  console.log("\n== the distractions ==");
  p = await open("/index.html");
  ok("the Need help choosing products? line is gone from the page", (await p.$$(".sh-fine")).length === 0);
  ok("the small chat icon stays, bottom corner", await p.evaluate(() => { const f = document.querySelector(".ask-fab"); if (!f) return false; const r = f.getBoundingClientRect(); return r.width > 30 && r.width < 70 && r.bottom <= innerHeight && r.top > innerHeight - 140; }));
  ok("the real site has no floating Everything Lumevina tab (that is the preview's, and it's covered next)", (await p.$$(".hub-back")).length === 0);
  ok("nothing else floats over the service rows but the chat icon", await p.evaluate(() => {
    const fixed = Array.from(document.querySelectorAll("body *")).filter((e) => { const c = getComputedStyle(e); return c.position === "fixed" && c.display !== "none" && c.visibility !== "hidden" && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().top > 100 && e.getBoundingClientRect().bottom < innerHeight + 1 && !e.closest("[hidden]") && Number(c.opacity) > 0.05; });
    return fixed.every((e) => e.classList.contains("ask-fab") || !!e.closest(".ask-fab") || e.matches("header *, .site-header, .nav, .nav *"));
  }));
  await p.context().close();

  // ── 6. Last-minute openings ──
  console.log("\n== the Last-minute openings link ==");
  const lm = 'a[data-lastminute]';
  const seeded = () => { try { const d = new Date(); d.setDate(d.getDate() + 2); localStorage.setItem("lumevina_flash", JSON.stringify({ on: true, banner: false, offers: [{ id: "x1", dayKey: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), slot: 600, services: [], incentive: { type: "percent", value: 10 }, audience: "all" }] })); } catch (e) { /* storage blocked */ } };
  p = await open("/index.html", { init: seeded });
  ok("on GlossGenius the link isn't shown, even with openings saved (the openings are booked on the website)", await p.evaluate((s) => { const a = document.querySelector(s); return !!a && a.hidden && getComputedStyle(a).display === "none"; }, lm));
  await p.context().close();

  p = await open("/index.html?preview=v4");
  ok("on the website, with no openings, the link is hidden", await p.evaluate((s) => { const a = document.querySelector(s); return !!a && a.hidden && getComputedStyle(a).display === "none"; }, lm));
  // post an opening on the first day that has a free time, as Evelyn would in the Studio
  const posted = await p.evaluate(() => {
    const B = window.LumevinaBooking, F = window.LumevinaFlash, id = "lumevina-custom-facial";
    for (let i = 1; i < 21; i++) {
      const d = new Date(); d.setDate(d.getDate() + i); const k = F.keyOf(d);
      const t = (B.times(k, id) || []).find((x) => x.free);
      if (t) { const o = F.add({ dayKey: k, slot: t.slot, services: [id], incentive: { type: "percent", value: 10 }, audience: "all" }); return o && o.id; }
    }
    return null;
  });
  ok("an opening was posted", !!posted, String(posted));
  await settle(p, 600);
  const lmOn = await p.evaluate((s) => { const a = document.querySelector(s), r = a.getBoundingClientRect(), doors = document.querySelectorAll(".book-door"), ex = document.querySelector(".book-explore").getBoundingClientRect(), b2 = doors[1].getBoundingClientRect();
    return { shown: !a.hidden && getComputedStyle(a).display !== "none", text: a.textContent.trim(), under: r.top >= b2.bottom - 1 && r.bottom <= ex.top + 1, small: parseFloat(getComputedStyle(a).fontSize) <= 15, section: !document.getElementById("flash").hidden }; }, lm);
  ok("with an opening posted, a small Last-minute openings link shows under the booking buttons", lmOn.shown && lmOn.text === "Last-minute openings" && lmOn.under && lmOn.small && lmOn.section, JSON.stringify(lmOn));
  await jump(p, "#services");
  await shot(p, "5-last-minute-v4");
  await p.click(lm); await settle(p, 1400);
  ok("tapping it goes to the openings", await p.evaluate(() => { const t = document.getElementById("flash").getBoundingClientRect().top; return t > -60 && t < 300; }));
  await p.evaluate((id) => window.LumevinaFlash.setOn(false), posted); await settle(p, 400);
  ok("turning the openings section off hides the link too", await p.evaluate((s) => document.querySelector(s).hidden, lm));
  await p.evaluate(() => window.LumevinaFlash.setOn(true)); await settle(p, 400);
  ok("and turning it back on shows it again", await p.evaluate((s) => !document.querySelector(s).hidden, lm));
  await p.evaluate((id) => window.LumevinaFlash.remove(id), posted); await settle(p, 400);
  ok("once the opening is gone (or booked), the link goes away", await p.evaluate((s) => document.querySelector(s).hidden && getComputedStyle(document.querySelector(s)).display === "none", lm));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  // ── 7. the preview hub's copy of the site: the Everything Lumevina tab moves into the menu on a phone ──
  console.log("\n== the hub's copy of the site ==");
  const hub = fs.mkdtempSync(path.join(os.tmpdir(), "lumevina-hub-"));
  let built = true;
  try { execFileSync("bash", ["scripts/preview/build-hub.sh", hub], { cwd: ROOT, stdio: "pipe" }); } catch (e) { built = false; console.log("  (hub build failed: " + String(e.stderr || e.message).slice(0, 200) + ")"); }
  ok("the hub builds", built);
  if (built) {
    for (const f of ["site.html", "site-simple.html"]) {
      for (const [label, vp, mobile] of [["phone", { width: 390, height: 844 }, true], ["computer", { width: 1280, height: 800 }, false]]) {
        const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
        const hp = await ctx.newPage();
        await hp.goto("file://" + path.join(hub, f), { waitUntil: "load" }); await settle(hp, 1200);
        const r = await hp.evaluate(() => { const pill = document.querySelector(".hub-back"), link = document.querySelector("a.mm-hub"); return { pill: !!pill && getComputedStyle(pill).display !== "none" && pill.getBoundingClientRect().width > 0, href: link && link.getAttribute("href"), text: link && link.textContent.trim() }; });
        if (label === "phone") {
          // the single-file copy carries the new script too: the first-visit list opens there
          await hp.evaluate(() => { const d = document.querySelector('.book-door[data-door="new"]'); d.scrollIntoView({ block: "center" }); }); await settle(hp, 600);
          await hp.click('.book-door[data-door="new"]'); await settle(hp, 800);
          ok(f + " on a phone: Book your first visit opens its list in the hub's copy too", await hp.evaluate(() => { const s = document.querySelector(".fv-sheet"); return !!s && !s.hidden && s.querySelectorAll(".fv-line").length === 4; }));
          await hp.keyboard.press("Escape"); await settle(hp, 500);
          ok(f + " on a phone: no floating tab over the page", !r.pill);
          await hp.click(".nav-toggle"); await settle(hp, 900);
          const vis = await hp.evaluate(() => { const a = document.querySelector("a.mm-hub").getBoundingClientRect(); return a.height > 20 && a.bottom < innerHeight; });
          ok(f + " on a phone: the menu has ← Everything Lumevina, going back to the hub", r.href === "index.html" && r.text === "← Everything Lumevina" && vis, JSON.stringify(r));
        } else ok(f + " on a computer: the tab is where it was", r.pill, JSON.stringify(r));
        await ctx.close();
      }
    }
    for (const f of ["dashboard.html", "checkout.html", "school.html"]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const hp = await ctx.newPage();
      await hp.goto("file://" + path.join(hub, f), { waitUntil: "load" }); await settle(hp, 900);
      ok(f + ": its way back to the hub is unchanged", await hp.evaluate(() => { const pill = document.querySelector(".hub-back"); return !!pill && getComputedStyle(pill).display !== "none" && !document.querySelector("a.mm-hub"); }));
      await ctx.close();
    }
  }
  try { fs.rmSync(hub, { recursive: true, force: true }); } catch (e) { /* temp folder */ }

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
