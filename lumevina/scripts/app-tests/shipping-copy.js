// Browser test: shipping is described as "calculated at checkout" wherever a client reads about it (no flat price in the
// copy), while the cart and checkout still show the real number they charge.
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/shipping-copy.js [http://localhost:8765] [/tmp/shots]
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:8765";
const SHOTS = process.argv[3] || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };
const norm = (t) => String(t || "").replace(/\s+/g, " ").replace(/ /g, " ").trim();

(async () => {
  const browser = await chromium.launch();
  for (const mode of ["v2", "v4"]) {
    console.log("\n== " + mode + " ==");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
    await p.goto(BASE + "/index.html" + (mode === "v4" ? "?preview=v4" : ""), { waitUntil: "load" });
    await p.waitForTimeout(1800);

    ok(mode + ": the line under the shelf heading says shipping is calculated at checkout", norm(await p.$eval(".shop-local", (e) => e.textContent)) === "Free pickup in Woodland Hills · shipping calculated at checkout");
    const faq = await p.evaluate(() => { const d = Array.from(document.querySelectorAll("details.policy")).find((x) => /Shipping, returns/i.test(x.querySelector("summary").textContent)); return d ? d.textContent.replace(/\s+/g, " ") : ""; });
    ok(mode + ": the FAQ says shipping is calculated at checkout, with no price", /Shipping is calculated at checkout, or pick up free at the spa/.test(faq) && !/\$[68]/.test(faq), faq.slice(0, 160));
    const page = await p.evaluate(() => document.body.textContent.replace(/\s+/g, " "));
    const bad = page.match(/(\$[68]\s*(shipping|an order|per order)|shipping (is|costs?|fee) \$|for \$6\b|\$[68] flat)/gi);
    ok(mode + ": no page text states a flat shipping price", !bad, JSON.stringify(bad));

    // the product pop-up, for every product on the shelf
    const hows = await p.evaluate(() => {
      const I = window.LumevinaInventory, S = window.LumevinaShop;
      const out = [];
      (I.live() || []).slice(0, 30).forEach((pr) => {
        S.show(pr.id);
        const h = document.querySelector(".pd-how");
        out.push({ id: pr.id, text: h && !h.hidden ? h.textContent.replace(/\s+/g, " ").trim() : "" });
      });
      return out;
    });
    const shown = hows.filter((h) => h.text);
    ok(mode + ": the product pop-up says it for " + shown.length + " products", shown.length > 5 && shown.every((h) => /Shipping is calculated at checkout\./.test(h.text) && !/\$/.test(h.text)), JSON.stringify(shown.filter((h) => !/calculated at checkout/.test(h.text)).slice(0, 2)));
    ok(mode + ": a product on her shelf reads \"Free pickup at Lumevina Aesthetics Spa, or direct shipping to your doorstep. Shipping is calculated at checkout.\"", shown.some((h) => h.text === "Free pickup at Lumevina Aesthetics Spa, or direct shipping to your doorstep. Shipping is calculated at checkout."));
    const popup = await p.evaluate(() => { const li = Array.from(document.querySelectorAll(".pd-notes li")).map((x) => x.textContent.replace(/\s+/g, " ").trim()); return li; });
    ok(mode + ": the pop-up's own note still says it ships in a few days or can be picked up free", popup.some((t) => /^Ships in a few days, or pick it up free at your next visit\.$/.test(t)), JSON.stringify(popup));
    if (SHOTS && mode === "v4") {
      await p.evaluate(() => { const I = window.LumevinaInventory; const pr = I.live().find((x) => window.LumevinaShop && I.onShelf && I.onShelf(x)) || I.live()[0]; window.LumevinaShop.show(pr.id); });
      await p.waitForTimeout(900); await p.screenshot({ path: SHOTS + "/product-popup.png" });
      await p.evaluate(() => { const x = document.querySelector(".pd-x, .shop-sheet .svc-x, [aria-label='Close']"); if (x) x.click(); });
      await p.evaluate(() => document.querySelector(".shop-local").scrollIntoView({ block: "center" })); await p.waitForTimeout(500);
      await p.screenshot({ path: SHOTS + "/shop-local.png" });
    }

    // the chat
    const ans = await p.evaluate(() => window.LumevinaAsk.classify("what skincare products do you sell").answer || "");
    ok(mode + ": the chat's shelf answer says it too", /Shipping is calculated at checkout, or pick up free at your visit\./.test(ans) && !/\$[68]/.test(ans), ans.slice(0, 200));

    // the machine-readable copy
    const ld = await p.evaluate(() => Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent).join("\n"));
    ok(mode + ": the structured data for the shelf has no shipping price (and still has its returns policy)", ld.length > 500 && !/shippingDetails|shippingRate/.test(ld) && /MerchantReturnPolicy/.test(ld), String(ld.length));
    ok(mode + ": no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }

  // the cart and checkout still say what they really charge
  console.log("\n== the checkout still shows the real charge ==");
  const cart = fs.readFileSync(__dirname + "/../../js/cart.js", "utf8");
  ok("js/cart.js still charges a flat $6 (free for members): that is what its checkout line and note show", /var SHIP_FEE = 6,/.test(cart) && /Free: a member perk/.test(cart));
  const server = fs.readFileSync(__dirname + "/../../server/functions/create-checkout/index.ts", "utf8");
  ok("the server charges the same $6 (SHIP_CENTS = 600)", /SHIP_CENTS = 600/.test(server));
  const mk = fs.readFileSync(__dirname + "/../../scripts/build-feed.mjs", "utf8");
  ok("the Google feed generator no longer writes a per-item shipping price", !/<g:shipping>/.test(mk.replace(/<!--[\s\S]*?-->/g, "")));
  const feed = fs.readFileSync(__dirname + "/../../feed/google.xml", "utf8");
  ok("and the committed feed has none", !/<g:shipping>/.test(feed));

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
