// Browser test: Location & Parking in Evelyn's words, and two products out of More (Dec 2 2026).
//
//   node scripts/app-tests/location-and-shelf.js [base url]        (from lumevina/, with the site served, e.g. python3 -m http.server 8765)
//
// Needs Node and `playwright` with a Chromium. Nothing here touches a real server.
// What it proves:
//   1. The FAQ item says what Evelyn wrote, word for word, in three short paragraphs, with no street address in it (the repo is public:
//      the address comes from the confirmation email); its chip still reads Location
//   2. Nobody is told the old way in: the old directions (park in the lot, wait in your car and text) are gone from the page, the chat's
//      answer, the confirmation and reminder emails, the text reminder, the iPhone app sample and everything the chat is built from
//   3. Dermathod Med Shield Epidermal Cream sits under Moisturizers and GlyMed Plus Fulvic Elixir under Serums in the shop (and in her
//      inventory), not under More; the seed for the database says so too
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.argv[2] || "http://localhost:8765";
const ROOT = path.resolve(__dirname, "..", "..");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const P1 = "Lumevina Aesthetics Spa is in Woodland Hills, CA. You’ll find the exact address in your appointment confirmation email.";
const P2 = "Free street parking is available in front of the building or along either side of the building. Please avoid parking in the building’s lot.";
const P3 = "When you arrive, press Call on the intercom and check in at the front desk. Then make yourself comfortable in the downstairs lobby and enjoy complimentary coffee, tea, or water while you wait.";

(async () => {
  const browser = await chromium.launch();
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

  console.log("== the FAQ ==");
  let ctx = await browser.newContext(phone), p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 200)));
  await p.goto(BASE + "/index.html", { waitUntil: "load" }); await settle(p, 1500);
  const faq = await p.evaluate(() => {
    const d = Array.from(document.querySelectorAll("#policies details.policy")).find((x) => /^Location/.test(x.querySelector("summary").textContent.trim()));
    if (!d) return null;
    const ps = Array.from(d.querySelectorAll(".policy-body p")).map((x) => x.textContent.replace(/\s+/g, " ").trim());
    const chip = Array.from(document.querySelectorAll(".fp-chip")).find((c) => /Location/.test(c.getAttribute("aria-label") || c.textContent));
    return { title: d.querySelector("summary").textContent.replace(/\s+/g, " ").trim(), ps, chip: chip ? chip.textContent.trim() : null, chipLabel: chip ? chip.getAttribute("aria-label") : null,
      gap: ps.length > 1 ? parseFloat(getComputedStyle(d.querySelectorAll(".policy-body p")[1]).marginTop) : 0, digits: /\d/.test(d.querySelector(".policy-body").textContent) };
  });
  ok("the question is called Location & Parking", !!faq && faq.title === "Location & Parking", faq && faq.title);
  ok("it has Evelyn's three paragraphs, word for word", !!faq && JSON.stringify(faq.ps) === JSON.stringify([P1, P2, P3]), faq && JSON.stringify(faq.ps));
  ok("a little air between them", !!faq && faq.gap >= 6, faq && faq.gap);
  ok("no street address in it (it comes in the confirmation email), and no numbers at all", !!faq && !faq.digits);
  ok("its chip still says Location, and is Location & Parking to a screen reader", !!faq && faq.chip === "Location" && faq.chipLabel === "Location & Parking", faq && JSON.stringify([faq.chip, faq.chipLabel]));
  await p.evaluate(() => { const c = Array.from(document.querySelectorAll(".fp-chip")).find((x) => x.textContent.trim() === "Location"); c.scrollIntoView({ block: "center" }); }); await settle(p, 400);
  await p.click('.fp-chip[aria-label="Location & Parking"]'); await settle(p, 500);
  ok("tapping it opens the answer", await p.evaluate(() => { const d = Array.from(document.querySelectorAll("#policies details.policy")).find((x) => /^Location/.test(x.querySelector("summary").textContent.trim())); return d.open && d.querySelector(".policy-body").getBoundingClientRect().height > 100; }));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await ctx.close();

  console.log("== nobody is told the old way in ==");
  const OLD = /wait in your car|park free in the lot|free parking lot|free parking in the lot|text before coming up|text evelyn before coming up/i;
  const files = ["index.html", "js/ask.js", "server/functions/_shared/bookings.ts", "server/functions/client-reminders/index.ts", "docs/app-sample/app.tpl.html", "docs/app-sample/index.html",
    "server/functions/_shared/knowledge.ts", "texting/knowledge.md", "knowledge/eval/bundle.json"];
  const stale = files.filter((f) => OLD.test(read(f)));
  ok("the old directions (the lot, wait in your car and text) are gone from every file a client's words come from", stale.length === 0, stale.join(", "));
  const askJs = read("js/ask.js");
  ok("the chat's own answer says what Evelyn wrote (the address comes in the confirmation email; street parking; press Call; the lobby)", /You’ll find the exact address in your appointment confirmation email\. Free street parking is available in front of the building or along either side of the building; please avoid parking in the building’s lot\. When you arrive, press Call on the intercom and check in at the front desk\. Then make yourself comfortable in the downstairs lobby and enjoy complimentary coffee, tea, or water while you wait\./.test(askJs));
  const mail = read("server/functions/_shared/bookings.ts");
  ok("the confirmation email tells them the same: street parking, avoid the lot, press Call, the lobby", /Free street parking is available in front of the building or along either side of the building\. Please avoid parking in the building's lot\./.test(mail) && /press Call on the intercom and check in at the front desk\. Then make yourself comfortable in the downstairs lobby and enjoy complimentary coffee, tea, or water while you wait\./.test(mail));
  ok("and the text reminder says to press Call on the intercom", /When you arrive, press Call on the intercom and check in at the front desk\. Need to change it\?/.test(read("server/functions/client-reminders/index.ts")));
  ok("the confirmation email's address still comes from the studio's own setting, not the repo", /Deno\.env\.get\("STUDIO_ADDRESS"\)/.test(mail));
  const built = ["server/functions/_shared/knowledge.ts", "texting/knowledge.md", "knowledge/eval/bundle.json"].every((f) => /Free street parking is available in front of the building/.test(read(f)) && /Location & Parking/.test(read(f)));
  ok("what the chat and the texting bot are built from carries the new text", built);
  ok("the iPhone app sample's answer is the new one", /press Call on the intercom/.test(read("docs/app-sample/index.html")) && /press Call on the intercom/.test(read("docs/app-sample/app.tpl.html")));
  ok("the Skin School lessons that say parking is free are still true: street parking is free", /Parking is free/.test(read("school.html")));

  console.log("== two products out of More ==");
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }); p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 200)));
  await p.goto(BASE + "/index.html", { waitUntil: "load" }); await settle(p, 1800);
  const shelf = await p.evaluate(() => {
    const INV = window.LumevinaInventory, ful = INV.get("gm-fulvic-elixir"), med = INV.get("dm-med-shield-e");
    const groups = {};
    Array.from(document.querySelectorAll("#shop .sh-sec")).forEach((s) => { const t = s.querySelector(".sh-sec-title"); if (t) groups[t.textContent.trim()] = Array.from(s.querySelectorAll(".sh-card")).map((c) => c.textContent.replace(/\s+/g, " ")); });
    const has = (g, name) => (groups[g] || []).some((t) => t.indexOf(name) !== -1);
    return { ful: ful && ful.cat, med: med && med.cat, serums: has("Serums", "Fulvic Elixir"), moist: has("Moisturizers", "Dermathod Med Shield Epidermal Cream"), moreHas: ["Fulvic Elixir", "Med Shield"].filter((n) => has("More from the shelf", n)),
      more: (groups["More from the shelf"] || []).length, nav: Array.from(document.querySelectorAll(".sh-nav a, .sh-nav button")).map((b) => b.textContent.trim()) };
  });
  ok("the catalog files GlyMed Plus Fulvic Elixir under Serums and Dermathod Med Shield Epidermal Cream under Moisturizers", shelf.ful === "Serums" && shelf.med === "Moisturizers", JSON.stringify([shelf.ful, shelf.med]));
  ok("the shop shows the Fulvic Elixir in the Serums group", shelf.serums);
  ok("and the Med Shield Epidermal Cream in the Moisturizers group", shelf.moist);
  ok("neither is under More any more (four products are left there)", shelf.moreHas.length === 0 && shelf.more === 4, JSON.stringify([shelf.moreHas, shelf.more]));
  ok("the jump links are unchanged (More is still there for what's left)", shelf.nav.some((x) => /^Serums/.test(x)) && shelf.nav.some((x) => /^Moisturizers/.test(x)) && shelf.nav.some((x) => /^More/.test(x)), JSON.stringify(shelf.nav));
  const seed = read("server/seed-products.sql");
  ok("the seed for the database says the same", /'gm-fulvic-elixir', 'Fulvic Elixir', 'GlyMed Plus', 'Serums'/.test(seed) && /'dm-med-shield-e', 'Dermathod Med Shield Epidermal Cream', 'Dermathod', 'Moisturizers'/.test(seed));
  await p.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" }); await settle(p, 1800);
  const inv = await p.$$eval("#inv-table tbody tr", (a) => a.map((r) => r.querySelector("td").innerText.replace(/\s+/g, " ")).filter((t) => /Fulvic Elixir|Med Shield/.test(t)));
  ok("and her inventory table lists them under those categories", inv.length === 2 && inv.some((t) => /GlyMed Plus · Serums/.test(t)) && inv.some((t) => /Dermathod · Moisturizers/.test(t)), JSON.stringify(inv));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await ctx.close();

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
