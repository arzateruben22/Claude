// Browser test: the shorter reviews section, the page's order with the app as a slim banner, and the policies box above the
// button that confirms a booking (Dec 2 2026).
//   1. Reviews: In our clients' words / one line / Write a review, no label, no "No reviews yet", no perk line; the newest three
//      under the heading with the button below them ("Show all" for more); less space above and below; nothing is given for a review
//   2. The page's order: Products, Booking, Glow Points, My Profile, Reviews, Gift Certificates, Contact & Questions, About Evelyn,
//      FAQs & Policies, then the app as a small banner above the footer; the menus follow
//   3. Above the confirm button, for every client: "Please review our FAQs and Booking Policies before confirming your appointment."
//      with both links opening over the booking (the treatment and time stay), and a box that has to be ticked
// Run (the site served on localhost:8765, as in the other browser tests):
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/reviews-order-policies.js [http://localhost:8765]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.argv[2] || "http://localhost:8765";
const ROOT = path.resolve(__dirname, "..", "..");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "t" + i, email: "t" + i + "@example.test", name: "Test Person" + i, rating: 5 - (i % 2), text: "Test review text number " + i + ", written only for this layout check.", about: "", at: new Date(Date.now() - i * 864e5).toISOString(), rewarded: false, hidden: false, reply: "" }));

(async () => {
  const browser = await chromium.launch();
  const open = async (url, o = {}) => {
    const ctx = await browser.newContext(o.desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    if (o.reviews) await ctx.addInitScript((rows) => { try { localStorage.setItem("lumevina_reviews", JSON.stringify(rows)); } catch (e) { /* private mode */ } }, o.reviews);
    const page = await ctx.newPage(); page.errs = [];
    page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
    await page.goto(BASE + url, { waitUntil: "load" }); await settle(page, 1300);
    return page;
  };

  console.log("== reviews ==");
  let p = await open("/index.html?preview=v4");
  const rv = await p.evaluate(() => {
    const s = document.getElementById("reviews"), t = (q) => { const e = s.querySelector(q); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; };
    return { h: t("h2"), lede: t(".rv-lede"), btn: t(".rv-write"), eyebrow: !!s.querySelector(".eyebrow"), perk: !!s.querySelector(".rv-perk"), text: s.innerText.replace(/\s+/g, " "), h2h: Math.round(s.getBoundingClientRect().height),
      padTop: parseFloat(getComputedStyle(s).paddingTop), padBottom: parseFloat(getComputedStyle(s).paddingBottom), fullPad: parseFloat(getComputedStyle(document.getElementById("gift")).paddingTop) };
  });
  ok("the heading is In our clients' words", rv.h === "In our clients’ words.", rv.h);
  ok("the line under it is Evelyn's: Visited Lumevina or shopped with us? We'd love to hear about your experience.", rv.lede === "Visited Lumevina or shopped with us? We’d love to hear about your experience.", rv.lede);
  ok("the button says Write a review", rv.btn === "Write a review", rv.btn);
  ok("the small Reviews label is gone", !rv.eyebrow);
  ok("with no reviews yet it doesn't say so, and Had a visit or an order? isn't there at all", !/No reviews yet/i.test(rv.text) && !/Had a visit or an order/i.test(rv.text) && !rv.perk, rv.text);
  ok("no review gets anything: no 10% in the section", !/10%/.test(rv.text), rv.text);
  ok("less space above and below than the other sections have", rv.padTop < rv.fullPad * 0.6 && rv.padBottom < rv.fullPad * 0.6, JSON.stringify([rv.padTop, rv.padBottom, rv.fullPad]));
  ok("the section is short on a phone with none yet (just the heading, the line and the button)", rv.h2h < 330, rv.h2h);
  await p.click(".rv-write"); await settle(p, 500);
  const form = await p.evaluate(() => { const m = document.querySelector(".rv-modal"); return m ? m.textContent.replace(/\s+/g, " ") : ""; });
  ok("the form doesn't promise a discount", form.length > 50 && !/10%|thank-you|discount|% off/i.test(form), form.slice(0, 200));
  ok("nothing in the site's rewards is left for a review", await p.evaluate(() => !(window.LumevinaRewards && window.LumevinaRewards.review)));
  await p.context().close();

  for (const n of [3, 7]) {
    p = await open("/index.html?preview=v4", { reviews: mk(n) });
    const s = await p.evaluate(() => { const s = document.getElementById("reviews"), l = s.querySelector(".rv-list").getBoundingClientRect(), b = s.querySelector(".rv-write").getBoundingClientRect(), h = s.querySelector("h2").getBoundingClientRect();
      const more = s.querySelector(".rv-more");
      return { cards: s.querySelectorAll(".rv-card").length, under: l.top > h.bottom - 1, btnBelow: b.top >= l.bottom - 1, more: more && !more.hidden ? s.querySelector(".rv-all").textContent : "", summary: !s.querySelector(".rv-summary").hidden }; });
    ok(n + " reviews: the newest three sit right under the heading, with Write a review below them", s.cards === 3 && s.under && s.btnBelow, JSON.stringify(s));
    if (n === 7) {
      ok("with more, Show all opens the rest (and says how many)", s.more === "Show all 7 reviews" && s.summary, JSON.stringify(s));
      await p.click(".rv-all"); await settle(p, 200);
      ok("Show all shows all seven, and Show fewer goes back", (await p.$$eval("#reviews .rv-card", (a) => a.length)) === 7 && (await p.$eval(".rv-all", (e) => e.textContent)) === "Show fewer");
    } else ok("three reviews need no Show all and no average yet", s.more === "" && !s.summary, JSON.stringify(s));
    await p.context().close();
  }

  console.log("== the page's order ==");
  p = await open("/index.html?preview=v4");
  const order = await p.evaluate(() => Array.from(document.querySelectorAll("main > section[id], main > aside[id]")).filter((e) => e.getClientRects().length).map((e) => e.id));
  ok("on the website: Products, Booking, Membership, Glow Points, My Profile, Reviews, Gift Certificates, Contact & Questions, About Evelyn, FAQs & Policies, then the app banner",
    JSON.stringify(order) === JSON.stringify(["shop", "services", "book", "membership", "rewards", "my", "reviews", "gift", "contact", "about", "policies", "app"]), JSON.stringify(order));
  const tail = await p.evaluate(() => { const app = document.getElementById("app"), f = document.querySelector("footer.footer"), pol = document.getElementById("policies"); const r = app.getBoundingClientRect();
    return { tag: app.tagName, h: Math.round(r.height), afterPolicies: pol.compareDocumentPosition(app) === 4 && pol.nextElementSibling === app, beforeFooter: app.compareDocumentPosition(f) === 4, text: app.textContent.replace(/\s+/g, " ").trim(), store: !!app.querySelector(".app-store"), phoneImg: !!app.querySelector("img") }; });
  ok("the app is a small banner right under FAQs & Policies and right above the footer", tail.afterPolicies && tail.beforeFooter && tail.h < 190 && tail.store, JSON.stringify(tail));
  ok("it still says what it did: Coming soon to iPhone, Booking, your skin plan and Glow Points in one app", /Coming soon to iPhone/.test(tail.text) && /Glow Points in one app/.test(tail.text) && /App Store/.test(tail.text), tail.text);
  const navs = await p.evaluate(() => ({ head: Array.from(document.querySelectorAll(".nav-links a")).map((a) => a.textContent.trim()), menu: Array.from(document.querySelectorAll(".mm-links a")).map((a) => a.textContent.replace(/^\d+/, "").trim()), foot: Array.from(document.querySelectorAll(".footer-nav a")).map((a) => a.textContent.trim()) }));
  ok("the header's links follow the page (and there is no App link to the bottom banner)", JSON.stringify(navs.head) === JSON.stringify(["Shop", "Services", "Book", "Contact", "About", "FAQ"]), JSON.stringify(navs.head));
  ok("the menu follows the page, with the names Evelyn gave", JSON.stringify(navs.menu) === JSON.stringify(["Shop", "Services", "Book an appointment", "Contact & Questions", "About Evelyn", "FAQs & Policies"]), JSON.stringify(navs.menu));
  ok("the footer too", JSON.stringify(navs.foot) === JSON.stringify(["Shop", "Services", "Book an appointment", "Gift Certificates", "Contact & Questions", "About Evelyn", "FAQs & Policies"]), JSON.stringify(navs.foot));
  const eyebrows = await p.evaluate(() => ["policies", "contact"].map((id) => document.querySelector("#" + id + " .eyebrow").textContent.trim()));
  ok("the section labels match: FAQs & Policies, Contact & Questions", JSON.stringify(eyebrows) === JSON.stringify(["FAQs & Policies", "Contact & Questions"]), JSON.stringify(eyebrows));
  await p.context().close();
  p = await open("/index.html");
  const v2 = await p.evaluate(() => Array.from(document.querySelectorAll("main > section[id], main > aside[id]")).filter((e) => e.getClientRects().length).map((e) => e.id));
  ok("on GlossGenius (v2) the same order, without the sections that come with the website's booking", JSON.stringify(v2) === JSON.stringify(["shop", "services", "book", "reviews", "gift", "contact", "about", "policies"]), JSON.stringify(v2));
  await p.context().close();

  console.log("== the policies box above Confirm ==");
  p = await open("/index.html?preview=v4");
  /* a free time on the website (the one a booking has just taken is gone for the next one) */
  const freshPick = () => p.evaluate(() => {
    const B = window.LumevinaBooking, id = "lumevina-custom-facial";
    for (let i = 2; i < 30; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      const t = B.times(key, id).filter((x) => x.free)[0];
      if (t) return { id, dayKey: key, slot: t.slot };
    }
  });
  ok("there is a free time to book on the website", !!(await freshPick()));
  const toPay = async (clientType, pick) => {
    await p.evaluate((k) => window.LumevinaBooking.open(k.id, { dayKey: k.dayKey, slot: k.slot, clientType: k.clientType }), Object.assign({ clientType: clientType }, pick));
    await settle(p, 500);
    await p.fill("#bk-name", "Test Person"); await p.fill("#bk-email", "test@example.test");
    await p.click(".booking-confirm"); await settle(p, 400);
    await p.check(".consent-terms"); await p.fill("#bk-consent-sign", "Test Person");
    await p.click(".booking-consent-continue"); await settle(p, 500);
  };
  for (const who of ["new", "returning"]) {
    const pick = await freshPick();
    await toPay(who, pick);
    const a = await p.evaluate(() => { const box = document.querySelector(".bk-policy-ack"), btn = document.querySelector(".booking-pay");
      return { remind: box.querySelector(".bk-policy-remind").textContent.replace(/\s+/g, " ").trim(), check: box.querySelector("label").textContent.trim(), above: box.getBoundingClientRect().bottom <= btn.getBoundingClientRect().top + 1,
        checkBelow: box.querySelector("label").getBoundingClientRect().top > box.querySelector(".bk-policy-remind").getBoundingClientRect().bottom - 1, ticked: box.querySelector("input").checked,
        links: Array.from(box.querySelectorAll("a")).map((x) => x.textContent + ":" + x.getAttribute("data-policy-sheet")) }; });
    ok(who + " client: the reminder is right above the confirm button, word for word", a.above && a.remind === "Please review our FAQs and Booking Policies before confirming your appointment.", JSON.stringify(a));
    ok(who + " client: the box is below it and starts unticked: I've read and agree to the booking policies.", a.checkBelow && !a.ticked && a.check === "I’ve read and agree to the booking policies.", JSON.stringify(a));
    ok(who + " client: both links are there (FAQs, Booking Policies)", JSON.stringify(a.links) === JSON.stringify(["FAQs:faqs", "Booking Policies:policies"]), JSON.stringify(a.links));
    await p.fill("#bk-card-name", "Test Person"); await p.fill("#bk-card", "4242 4242 4242 4242"); await p.fill("#bk-expiry", "12/30"); await p.fill("#bk-cvc", "123");
    await p.click(".booking-pay"); await settle(p, 300);
    const unticked = await p.evaluate(() => ({ done: !document.querySelector(".booking-success").hidden, msg: document.querySelector(".booking-pay-status").textContent, mark: document.querySelector(".bk-policy-ack").classList.contains("is-missing"), focus: document.activeElement.className }));
    ok(who + " client: unticked, Confirm doesn't book; it says what to do and shows where", !unticked.done && /read and agree to the booking policies/.test(unticked.msg) && unticked.mark && unticked.focus === "bk-policy-input", JSON.stringify(unticked));
    await p.click('.bk-policy-ack [data-policy-sheet="policies"]'); await settle(p, 400);
    const sheet = await p.evaluate(() => { const m = document.querySelector(".ps-modal"); return m ? { title: m.querySelector(".vf-title").textContent, items: Array.from(m.querySelectorAll("summary")).map((s) => s.textContent.replace(/\s+/g, " ").trim()), cancelling: (m.querySelector("details[open]") || { textContent: "" }).textContent.replace(/\s+/g, " "), booking: document.querySelector(".booking-modal").getAttribute("aria-hidden") === "false" } : null; });
    ok(who + " client: Booking Policies opens over the booking, on the cancelling policy with the 50% charge", !!sheet && sheet.title === "Booking policies" && sheet.booking && /Cancelling/.test(sheet.items.join("|")) && /50%/.test(sheet.cancelling) && /24 hours/.test(sheet.cancelling), JSON.stringify(sheet));
    await p.keyboard.press("Escape"); await settle(p, 300);
    await p.click('.bk-policy-ack [data-policy-sheet="faqs"]'); await settle(p, 300);
    ok(who + " client: FAQs opens the questions", await p.evaluate(() => { const m = document.querySelector(".ps-modal"); return !!m && m.querySelector(".vf-title").textContent === "FAQs" && /Hours/.test(m.textContent) && /Location/.test(m.textContent); }));
    await p.click(".ps-done"); await settle(p, 300);
    const still = await p.evaluate(() => document.querySelector(".booking-lines").textContent.replace(/\s+/g, " "));
    ok(who + " client: closing it leaves the treatment and time just as they were", /Lumevina Custom Facial/.test(still) && still.includes(new Date(pick.dayKey + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })), still.slice(0, 160));
    await p.check(".bk-policy-input"); await p.click(".booking-pay"); await settle(p, 1200);
    ok(who + " client: ticked, it books", await p.evaluate(() => !document.querySelector(".booking-success").hidden));
    await p.evaluate(() => { const x = document.querySelector(".booking-done"); if (x) x.click(); }); await settle(p, 400);
  }
  const bookingJs = fs.readFileSync(path.join(ROOT, "js", "booking.js"), "utf8");
  const bookFn = fs.readFileSync(path.join(ROOT, "server", "functions", "book", "index.ts"), "utf8");
  ok("the website sends the tick with the booking (consent.policies)", /consent: \{ signature: consentSignature, policies: true \}/.test(bookingJs));
  ok("the server won't hold a time without it (reason: policies) and keeps it on the booking", /body\.consent\?\.policies !== true\) return json\(\{ reason: "policies" \}, 400\)/.test(bookFn) && /policiesAck: true/.test(bookFn));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
