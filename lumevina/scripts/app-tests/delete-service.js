// Browser test: deleting a service in Studio takes it off the website everywhere and the layout closes up (Dec 8 2026).
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/delete-service.js [path/to/lumevina]
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };
let STORED = { deposits: {}, forms: [], formsFor: {}, added: [], enhancements: [], at: "2026-12-08T00:00:00.000Z", services: {} };
const wire = async (ctx, studio) => {
  await ctx.route(/^https:\/\/lumevina\.com\//, (r) => { let p = decodeURIComponent(new URL(r.request().url()).pathname); if (p === "/") p = "/index.html";
    try { return r.fulfill({ status: 200, contentType: types[path.extname(p)] || "application/octet-stream", body: fs.readFileSync(path.join(ROOT, p)) }); } catch (e) { return r.fulfill({ status: 404, body: "" }); } });
  await ctx.route(/rest\/v1\/site_settings\?key=eq\.service_settings/, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ value: STORED }]) }));
  await ctx.route(/functions\/v1\/studio/, (r) => { const b = JSON.parse(r.request().postData() || "{}"); if (b.action === "service_settings_set") STORED = b.value;
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ value: b.value || {} }) }); });
  if (studio) await ctx.addInitScript(() => { try { localStorage.setItem("lumevina_studio_key", "test"); } catch (e) {} });
};
(async () => {
  const browser = await chromium.launch();
  /* 1) Studio: Delete Wax Wednesday (two taps) */
  const sc = await browser.newContext({ viewport: { width: 420, height: 900 } }); await wire(sc, true);
  const st = await sc.newPage(); const errs = []; st.on("pageerror", (e) => errs.push("studio " + e.message));
  await st.goto("https://lumevina.com/dashboard.html#/tool/deposits", { waitUntil: "load" }); await st.waitForTimeout(3500);
  const del = () => st.evaluate(() => { const r = [...document.querySelectorAll("#deposits-card .ss-dep-row")].find((x) => x.querySelector(".ss-dep-name strong").textContent === "Wax Wednesday"); const b = r && r.querySelector(".ss-del"); if (b) b.click(); return b ? b.textContent : null; });
  ok("Studio: Wax Wednesday has a Delete button", (await del()) !== null);
  ok("Studio: the first tap only asks", !(STORED.services["wax-wednesday"] || {}).deleted);
  await del(); await st.waitForTimeout(800);
  ok("Studio: the second tap deletes it (saved)", !!(STORED.services["wax-wednesday"] || {}).deleted, JSON.stringify(STORED.services["wax-wednesday"]));
  const lists = await st.evaluate(() => ({ inGroup: [...document.querySelectorAll("#deposits-card .ss-group:not(.ss-deleted) .ss-dep-name strong")].some((x) => x.textContent === "Wax Wednesday"),
    deleted: [...document.querySelectorAll("#deposits-card .ss-deleted .ss-dep-name strong")].map((x) => x.textContent) }));
  ok("Studio: it left its group and is listed under Deleted", !lists.inGroup && lists.deleted.includes("Wax Wednesday"), JSON.stringify(lists));
  const sellable = await st.evaluate(() => window.LUMEVINA_SERVICES.all.filter((s) => !s.ask && !s.deleted).some((s) => s.id === "wax-wednesday"));
  ok("Studio: it isn't offered in Studio's own lists", !sellable);
  /* 2) The website: gone, and a whole section goes when everything in it is deleted */
  ["refresh-peel", "refresh-peel-dermaplaning", "corrective-peel", "corrective-peel-dermaplaning"].forEach((id) => { STORED.services[id] = { deleted: true }; });
  STORED.at = new Date().toISOString();
  const wc = await browser.newContext({ viewport: { width: 1100, height: 900 } }); await wire(wc, false);
  const p = await wc.newPage(); p.on("pageerror", (e) => errs.push("site " + e.message));
  await p.goto("https://lumevina.com/", { waitUntil: "load" }); await p.waitForTimeout(4000);
  const site = await p.evaluate(() => ({ waxRow: document.querySelector('.wax-row[data-service="wax-wednesday"]').hidden,
    peelsCard: document.querySelector('.sector-btn[data-sector="peels"]').hidden, cards: document.querySelector(".sector-grid").getAttribute("data-count"),
    cardsShown: [...document.querySelectorAll(".sector-btn")].filter((b) => getComputedStyle(b).display !== "none").length,
    waxFrom: document.querySelector('.sector-btn[data-sector="waxing"] .sector-price').textContent,
    peelPanelRows: document.querySelectorAll('.sector-panel[data-sector="peels"] .wax-row:not([hidden])').length,
    brazilian: window.LumevinaAsk.classify("how much is a brazilian").answer }));
  ok("Website: Wax Wednesday's row is gone", site.waxRow === true);
  ok("Website: the Peels section card is gone when all its services are deleted", site.peelsCard === true && site.cardsShown === 5, JSON.stringify(site));
  ok("Website: the Waxing card still shows a from-price", /^from \$\d/.test(site.waxFrom), site.waxFrom);
  ok("Website: the chat no longer mentions Wax Wednesday", !/wednesday/i.test(site.brazilian), site.brazilian);
  await p.evaluate(() => window.LumevinaBooking.open()); await p.waitForTimeout(700);
  const booking = await p.evaluate(() => [...document.querySelectorAll(".bk-card-title")].map((x) => x.textContent));
  ok("Booking page: no card for a deleted service", !booking.includes("Wax Wednesday") && !booking.some((t) => /peel/i.test(t)), JSON.stringify(booking.filter((t) => /wax|peel/i.test(t))));
  /* 3) Put back */
  await st.reload({ waitUntil: "load" }); await st.waitForTimeout(3500);
  await st.evaluate(() => { const r = [...document.querySelectorAll("#deposits-card .ss-deleted .ss-dep-row")].find((x) => x.querySelector("strong").textContent === "Wax Wednesday"); r.querySelector("button").click(); });
  await st.waitForTimeout(800);
  ok("Studio: Put back brings it back", !(STORED.services["wax-wednesday"] || {}).deleted, JSON.stringify(STORED.services["wax-wednesday"] || {}));
  ok("no page errors", !errs.length, errs.join(" | "));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
