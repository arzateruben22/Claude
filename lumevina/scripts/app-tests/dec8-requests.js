// Browser test for Evelyn's Dec 8 2026 requests: the After-Hours Appointment closes every section of the menu, Custom Procell
// has a with-dermaplaning option ($380) right under it, her wording reaches every After-Hours row, and her prices
// as she set them in Studio are what the page starts with (no old price shows first).
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/dec8-requests.js [path/to/lumevina]
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };
const STORED = { deposits: {}, forms: [], formsFor: {}, added: [], enhancements: [], at: "2026-12-08T00:00:00.000Z",
  services: { "after-hours-facial": { name: "After-Hours Visit" }, "glow-premium-facial": { price: 300 }, "brazilian-wax": { price: 70, min: 30 } } };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ ...devices["iPhone 14"] });
  await c.route(/^https:\/\/lumevina\.com\//, (r) => { let p = decodeURIComponent(new URL(r.request().url()).pathname); if (p === "/") p = "/index.html";
    try { return r.fulfill({ status: 200, contentType: types[path.extname(p)] || "application/octet-stream", body: fs.readFileSync(path.join(ROOT, p)) }); } catch (e) { return r.fulfill({ status: 404, body: "" }); } });
  await c.route(/rest\/v1\/site_settings\?key=eq\.service_settings/, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ value: STORED }]) }));
  const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  /* the page as it arrives, before her settings load */
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  ok("starting text: Glow Premium membership is $250, saving $50 on a $300 facial", /data-price="ageless">\$250</.test(html) && /Save \$50 per visit · Regularly \$300/.test(html));
  ok("starting text: no $310 or $240 Glow Premium left", !/Regularly \$310|data-price="ageless">\$240/.test(html));
  await p.goto("https://lumevina.com/", { waitUntil: "load" }); await p.waitForTimeout(3500);
  const panels = await p.evaluate(() => [...document.querySelectorAll(".sector-panel")].map((x) => ({ sector: x.dataset.sector, after: x.querySelectorAll('.wax-row[data-service="after-hours-facial"]').length })));
  ok("every section of the menu ends with After-Hours", panels.length >= 6 && panels.every((x) => x.after === 1), JSON.stringify(panels));
  const names = await p.evaluate(() => [...document.querySelectorAll('.wax-row[data-service="after-hours-facial"] .wax-item > strong')].map((x) => x.textContent));
  ok("her wording reaches every After-Hours row", names.length >= 6 && names.every((n) => n === "After-Hours Visit"), JSON.stringify(names));
  const prices = await p.evaluate(() => [...document.querySelectorAll(".sector-btn")].map((x) => x.dataset.sector + " " + x.querySelector(".sector-price").textContent));
  ok("section prices don't count After-Hours or the add-on", prices.some((x) => x === "procell from $350") && prices.some((x) => x === "facials from $200"), JSON.stringify(prices));
  /* Custom Procell is a heading with two options right under it, like the Custom Facial (her request, 12:27 AM) */
  const pc = await p.evaluate(() => { const h = document.querySelector('.wax-row--parent[data-service="procell-custom-menu"]'); if (!h) return null;
    const o1 = h.nextElementSibling, o2 = o1 && o1.nextElementSibling;
    return { head: h.querySelector(".wax-item > strong").textContent, o1: o1 && o1.dataset.service, o1t: o1 && o1.textContent.replace(/\s+/g, " "), o2: o2 && o2.dataset.service, o2t: o2 && o2.textContent.replace(/\s+/g, " "),
      addOn: !!document.querySelector('[data-service="procell-dermaplaning-add-on"]') }; });
  ok("ProCell: “Custom Procell” heading, then Custom Procell $350, then Custom Procell with Dermaplaning $380", pc && pc.head === "Custom Procell" && pc.o1 === "procell-microchanneling" && /\$350/.test(pc.o1t)
    && pc.o2 === "procell-microchanneling-dermaplaning" && /Custom Procell with Dermaplaning/.test(pc.o2t) && /\$380/.test(pc.o2t), JSON.stringify(pc));
  ok("the separate Dermaplaning Add On row is gone", pc && !pc.addOn);
  const offered = async (svc) => p.evaluate((svc) => { const s = document.querySelector("#bkl-svc"); s.value = svc; s.dispatchEvent(new Event("change", { bubbles: true }));
    const a = document.querySelector(".bkl-addons"); return a && !a.hidden ? a.textContent : ""; }, svc);
  const withCustom = await offered("procell-microchanneling");
  ok("booking Custom Procell offers the upgrade to Custom Procell with Dermaplaning (+$30)", /Custom Procell with Dermaplaning/.test(withCustom) && /30/.test(withCustom), withCustom.slice(0, 160));
  ok("booking Advanced Procell doesn't (dermaplaning is included)", !/Dermaplaning/.test(await offered("procell-acne-scars-1")));
  const sheet = await p.evaluate(() => { const r = document.querySelector('.wax-row[data-service="procell-microchanneling-dermaplaning"] .wax-item'); r.click(); return new Promise((res) => setTimeout(() => res(document.body.innerText), 600)); });
  ok("its details mention dermaplaning", /dermaplaning/i.test(sheet));
  ok("no page errors", !errs.length, errs.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
