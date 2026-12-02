// Browser test: a first visit is shown as $250 and the returning Custom Facial as $200 with NO sentence explaining why (Evelyn, Dec 2 2026),
// Glow Premium's wording is never cut short, and the menu has no Ageless Grace and no separate Dermaplaning + Peel service.
//   1. Services & Pricing, the service pop-up, the first-visit list and the Book section's card show the prices and no price line
//   2. Glow Premium: "the most comprehensive facial, Evelyn chooses up to three enhancements" is never cut short on a phone
//   3. Ageless Grace (three ids) and a separate Dermaplaning + Peel service are not on the menu or in the booking; the peels' own
//      "+ Dermaplaning" options (inside each peel) are
// Run (the site served on localhost:8765, as in the other browser tests):
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/price-why.js [http://localhost:8765]
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8765";
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);

(async () => {
  const browser = await chromium.launch();
  const open = async (url) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); page.errs = [];
    page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
    await page.goto(BASE + url, { waitUntil: "load" }); await settle(page, 1500);
    return page;
  };

  console.log("== the menu shows the prices and no explanation ==");
  let p = await open("/index.html");
  const menu = await p.evaluate(() => {
    const row = (id) => document.querySelector('.wax-row[data-service="' + id + '"]');
    const text = (id) => { const r = row(id), f = r && r.querySelector(".wax-facts"); return f ? f.textContent.replace(/\s+/g, " ").trim() : ""; };   // the price · time · deposit line
    return { first: text("new-client-consultation"), custom: text("lumevina-custom-facial"), whyEls: document.querySelectorAll(".wax-why").length,
      page: document.querySelector("#services").textContent.replace(/\s+/g, " ") };
  });
  ok("New Clients Start Here shows $250 on its first-visit line", /^\$250\b/.test(menu.first), menu.first);
  ok("the Lumevina Custom Facial shows $200 on its line", /^\$200\b/.test(menu.custom), menu.custom);
  ok("no price line under any service", menu.whyEls === 0, menu.whyEls);
  ok("nowhere on the menu does it say why a first visit costs $20 more", !/because it includes/i.test(menu.page) && !/\$20 more/.test(menu.page));

  console.log("== the pop-up and the first-visit list ==");
  await p.evaluate(() => document.querySelector('.sector-btn[data-sector="facials"]').scrollIntoView({ block: "center" })); await settle(p, 500);
  await p.click('.sector-btn[data-sector="facials"]'); await settle(p, 700);   // Facials opens in place
  await p.click('.wax-row[data-service="custom-facial-menu"] .wax-item'); await settle(p, 900);
  const sheet = await p.evaluate(() => ({ why: !!document.querySelector(".svc-sheet .svc-why"), text: document.querySelector(".svc-sheet").textContent.replace(/\s+/g, " ") }));
  ok("the Custom Facial's pop-up has no price line", !sheet.why && !/because it includes/i.test(sheet.text), sheet.text.slice(0, 160));
  await p.keyboard.press("Escape"); await settle(p, 500);
  await p.context().close();
  p = await open("/index.html?preview=v4");
  const fv = await p.evaluate(() => {
    const first = document.querySelector("[data-first-visit], .fv-open, .hero-first, #first-visit-btn");
    return { btn: !!first, whys: document.querySelectorAll(".fv-why").length, hasPrice: /\$250/.test(document.body.textContent) };
  });
  ok("no first-visit explanation line exists, and $250 is still on the page", fv.whys === 0 && fv.hasPrice, JSON.stringify(fv));
  await p.context().close();

  console.log("== Glow Premium's wording is never cut short ==");
  p = await open("/index.html");
  const gp = await p.evaluate(() => {
    const row = document.querySelector('.wax-row[data-service="glow-premium-menu"]');
    const lead = row && row.querySelector(".wax-desc-lead");
    if (!lead) return null;
    const cs = getComputedStyle(lead);
    return { text: lead.textContent.replace(/\s+/g, " ").trim(), clamp: cs.webkitLineClamp, overflow: cs.overflow, cut: lead.scrollHeight > lead.clientHeight + 1, h: Math.round(lead.getBoundingClientRect().height) };
  });
  ok("its first two sentences are one block of their own", !!gp && /^Our most comprehensive facial includes up to three enhancements at no extra charge\. Evelyn chooses what best suits your skin that day, so you can book without selecting add-ons\.$/.test(gp.text), gp && gp.text);
  ok("and they are shown in full on a phone (no line clamp, nothing cut off)", !!gp && (gp.clamp === "none" || gp.clamp === "") && !gp.cut, JSON.stringify(gp));
  await p.context().close();

  console.log("== the Book section's treatment card ==");
  p = await open("/index.html?preview=v4");
  await p.evaluate(() => document.querySelector(".bkl").scrollIntoView({ block: "start" })); await settle(p, 700);
  const card = async (id) => {
    await p.selectOption("#bkl-svc", id); await settle(p, 400);
    return p.evaluate(() => { const w = document.querySelector(".bkl-why"); return { hidden: !w || w.hidden, text: w ? w.textContent.replace(/\s+/g, " ").trim() : "", meta: document.querySelector(".bkl-pick-meta").textContent.replace(/\s+/g, " ").trim() }; });
  };
  const c1 = await card("lumevina-custom-facial"), c2 = await card("new-client-consultation"), c3 = await card("brazilian-wax");
  ok("choosing the Custom Facial shows its price and deposit, and no line under the card", c1.hidden && c1.text === "" && /\$200/.test(c1.meta) && /\$50 deposit/.test(c1.meta), JSON.stringify(c1));
  ok("choosing New Clients Start Here shows $250 and no reason", c2.hidden && c2.text === "" && /\$250/.test(c2.meta), JSON.stringify(c2));
  ok("a waxing service shows its own deposit ($30 over $30)", c3.hidden && /\$75/.test(c3.meta) && /\$30 deposit/.test(c3.meta), JSON.stringify(c3));

  console.log("== Ageless Grace and a separate Dermaplaning + Peel are off ==");
  const gone = await p.evaluate(() => {
    const S = window.LUMEVINA_SERVICES, B = window.LumevinaBooking;
    const menuText = document.querySelector("#svc-menu") ? document.querySelector("#svc-menu").textContent : document.querySelector("#services").textContent;
    const names = S.all.map((s) => s.name);
    return {
      bookable: B.list().map((s) => s.id).filter((id) => /ageless/i.test(id)),
      menuAgeless: /ageless/i.test(menuText),
      standalone: names.filter((n) => /^\s*dermaplaning\s*\+/i.test(n)),
      rows: Array.from(document.querySelectorAll("#services .wax-row--parent .wax-item strong")).map((e) => e.textContent.trim()).filter((n) => /^dermaplaning/i.test(n)),
      peelOptions: S.all.filter((s) => /peel/i.test(s.name) && /\+\s*dermaplaning/i.test(s.name)).length,
    };
  });
  ok("none of the three Ageless Grace ids can be booked", gone.bookable.length === 0, JSON.stringify(gone.bookable));
  ok("the menu doesn't say Ageless Grace", !gone.menuAgeless);
  ok("no service starts with Dermaplaning + (no separate Dermaplaning + Peel), and no menu row does", gone.standalone.length === 0 && gone.rows.length === 0, JSON.stringify([gone.standalone, gone.rows]));
  ok("a peel's own + Dermaplaning option stays inside the peel", gone.peelOptions >= 1, gone.peelOptions);
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
