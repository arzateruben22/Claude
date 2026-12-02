// Browser test: why a first visit is $220 and the returning Custom Facial $200, and the menu without Ageless Grace (Dec 2 2026).
//   1. Services & Pricing: a plain line says why, under New Clients Start Here and under the Lumevina Custom Facial; the same line is in
//      the service pop-up and, on the website, on the Book section's treatment card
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

  console.log("== the menu says why ==");
  let p = await open("/index.html");
  const why = await p.evaluate(() => {
    const t = (id) => { const e = document.querySelector('.wax-row[data-service="' + id + '"] .wax-why'); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; };
    return { first: t("new-client-menu"), custom: t("custom-facial-menu") };
  });
  ok("New Clients Start Here explains its $220: it includes the skin consultation and a review of the skincare routine", !!why.first && /\$220/.test(why.first) && /consultation/.test(why.first) && /routine/.test(why.first) && /\$200/.test(why.first), why.first);
  ok("the Lumevina Custom Facial explains its $200: for returning clients, and why a first visit is $20 more", !!why.custom && /\$200/.test(why.custom) && /\$220/.test(why.custom) && /returning/i.test(why.custom), why.custom);
  ok("no other service carries a price line (only the two the question is about)", await p.evaluate(() => document.querySelectorAll(".wax-why").length === 2), await p.evaluate(() => document.querySelectorAll(".wax-why").length));

  console.log("== the pop-up says it too ==");
  await p.evaluate(() => document.querySelector('.sector-btn[data-sector="facials"]').scrollIntoView({ block: "center" })); await settle(p, 500);
  await p.click('.sector-btn[data-sector="facials"]'); await settle(p, 700);   // Facials opens in place
  await p.click('.wax-row[data-service="custom-facial-menu"] .wax-item'); await settle(p, 900);
  const sheet = await p.evaluate(() => { const e = document.querySelector(".svc-sheet .svc-why"); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; });
  ok("the Custom Facial's pop-up carries the same line", !!sheet && /\$200/.test(sheet) && /\$220/.test(sheet), sheet);
  await p.keyboard.press("Escape"); await settle(p, 500);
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
    return p.evaluate(() => { const w = document.querySelector(".bkl-why"); return { hidden: w.hidden, text: w.textContent.replace(/\s+/g, " ").trim(), name: document.querySelector(".bkl-pick-name").textContent }; });
  };
  const c1 = await card("lumevina-custom-facial"), c2 = await card("new-client-consultation"), c3 = await card("brazilian-wax");
  ok("choosing the Custom Facial shows its line under the card ($200 for returning clients)", !c1.hidden && /\$200/.test(c1.text) && /\$220/.test(c1.text), JSON.stringify(c1));
  ok("choosing New Clients Start Here shows why it is $220", !c2.hidden && /\$220/.test(c2.text) && /consultation/.test(c2.text), JSON.stringify(c2));
  ok("a treatment with nothing to explain shows no line", c3.hidden && c3.text === "", JSON.stringify(c3));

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
