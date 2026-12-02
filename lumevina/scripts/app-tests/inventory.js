// Tests for Evelyn's inventory control (dashboard.html → Inventory: js/inventory.js)
//
//   node scripts/app-tests/inventory.js [base url]        (from lumevina/, with the site served, e.g. python3 -m http.server 8765)
//
// Needs Node and `playwright` with a Chromium. Nothing here touches a real server: the dashboard runs in its demo mode.
// What it proves: the shelf table has a field for each product's current supply, her cost, the retail price and the count she's
// alerted at, and a box to show or hide it on the website; typing one saves it (and it is still there after a reload); a cost can be
// cleared and stays cleared; a blank supply means "not counted"; the retail price can't be left blank; Status and Value follow what
// she types; her own alert point decides "Low"; Tab from one field to the next keeps her place; − / + still work; the cost never
// reaches the website (the shop's script never reads it, and the public shelf view doesn't list it).
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = (process.argv[2] || "http://localhost:8765/").replace(/\/?$/, "/");
const ROOT = path.join(__dirname, "..", "..");

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log((cond ? "PASS " : "FAIL ") + name + (extra && !cond ? "  " + String(extra).slice(0, 260) : "")); };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(BASE + "dashboard.html?preview=v3", { waitUntil: "load" }); await p.waitForTimeout(1800);

  // a product with a count, to work on
  const id = await p.evaluate(() => { const l = window.LumevinaInventory.all().filter((x) => !x.draft && x.kind !== "consult" && x.stock != null && x.stock > 4); return l[0] && l[0].id; });
  ok("there is a counted product to edit", !!id);
  const row = () => p.$(`#inv-table tr[data-id="${id}"]`);
  const val = (f) => p.$eval(`#inv-table tr[data-id="${id}"] .inv-in--${f}`, (e) => e.value);
  const model = () => p.evaluate((id) => { const x = window.LumevinaInventory.get(id); return { stock: x.stock, cost: x.cost, price: x.price, lowAt: x.lowAt, hidden: !!x.hidden }; }, id);
  const type = async (f, v) => { const el = await p.$(`#inv-table tr[data-id="${id}"] .inv-in--${f}`); await el.fill(String(v)); await el.press("Enter"); await p.waitForTimeout(250); };
  const status = () => p.$eval(`#inv-table tr[data-id="${id}"] .inv-status`, (e) => e.textContent.trim());

  console.log("== the table has a place for each thing ==");
  const head = await p.$$eval("#inv-table thead th", (a) => a.map((x) => x.textContent.trim()));
  ok("columns: Product, Supply, Cost, Retail, Value, Alert at, Status, Drop ship, On site", ["Product", "Supply", "Cost", "Retail", "Value", "Alert at", "Status", "Drop ship", "On site"].every((h) => head.indexOf(h) > -1), head.join("|"));
  ok("every product row has supply, cost, retail and alert fields and a show box", await p.$$eval("#inv-table tbody tr", (a) => a.length > 5 && a.every((r) => r.querySelector(".inv-in--stock") && r.querySelector(".inv-in--cost") && r.querySelector(".inv-in--price") && r.querySelector(".inv-in--low") && r.querySelector(".inv-show"))));
  ok("each field says what it is, for whom (screen readers)", await p.$$eval("#inv-table tbody tr:first-child .inv-in", (a) => a.every((i) => /, /.test(i.getAttribute("aria-label") || ""))));

  console.log("== typing the supply ==");
  await type("stock", 12);
  ok("a typed supply is the count", (await model()).stock === 12, JSON.stringify(await model()));
  ok("its Value follows (supply × retail)", /\$/.test(await p.$eval(`#inv-table tr[data-id="${id}"] .inv-val`, (e) => e.textContent)));
  ok("Saved shows", /Saved/.test(await p.$eval("#inv-msg", (e) => e.textContent)));
  await type("stock", 0);
  ok("0 reads Sold out", /Sold out/.test(await status()), await status());
  await type("stock", "");
  ok("a blank supply means not counted", (await model()).stock === null && /Not counted/.test(await status()), JSON.stringify(await model()) + await status());
  await type("stock", 7);

  console.log("== her cost ==");
  await type("cost", 12.5);
  ok("a typed cost is kept", (await model()).cost === 12.5, JSON.stringify(await model()));
  ok("the tiles add 'Value at your cost'", /Value at your cost/.test(await p.$eval("#inv-tiles", (e) => e.textContent)));
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  ok("the cost is still there after a reload", (await val("cost")) === "12.5", await val("cost"));
  await type("cost", "");
  ok("clearing the cost clears it", (await model()).cost === null, JSON.stringify(await model()));
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  ok("and it stays cleared after a reload (the guide's own number doesn't come back)", (await val("cost")) === "" && (await model()).cost === null, (await val("cost")) + JSON.stringify(await model()));
  await type("cost", 9);

  console.log("== the retail price and the alert point ==");
  const was = (await model()).price;
  await type("price", 48);
  ok("a typed retail price is the price", (await model()).price === 48, JSON.stringify(await model()));
  await type("price", "");
  ok("a blank price isn't accepted: it goes back", (await model()).price === 48 && (await val("price")) === "48", JSON.stringify(await model()) + (await val("price")));
  await type("price", was);
  await type("stock", 7); await type("low", 10);
  ok("her own alert point decides Low (7 left, alert at 10)", /Low/.test(await status()) && (await model()).lowAt === 10, (await status()) + JSON.stringify(await model()));
  await type("low", 3);
  ok("back to 3: OK again", /OK/.test(await status()), await status());

  console.log("== show or hide on the website ==");
  await p.uncheck(`#inv-table tr[data-id="${id}"] .inv-show`); await p.waitForTimeout(300);
  ok("unticking On site takes it off the site", (await model()).hidden === true && /Off the site/.test(await status()), JSON.stringify(await model()) + await status());
  await p.check(`#inv-table tr[data-id="${id}"] .inv-show`); await p.waitForTimeout(300);
  ok("ticking it brings it back", (await model()).hidden === false);

  console.log("== moving through the fields ==");
  {
    const el = await p.$(`#inv-table tr[data-id="${id}"] .inv-in--stock`);
    await el.fill("9"); await el.press("Tab"); await p.waitForTimeout(400);
    const where = await p.evaluate(() => { const a = document.activeElement; const tr = a && a.closest && a.closest("tr"); return tr ? tr.dataset.id + ":" + (a.dataset.f || String(a.className).split(" ")[0]) : "none"; });
    ok("Tab after typing a supply keeps her in that row (the save doesn't drop her place)", where.indexOf(id + ":") === 0, where);
    await p.keyboard.press("Tab"); await p.waitForTimeout(150);
    const next = await p.evaluate(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f || "" : ""; });
    ok("and the next Tab reaches the cost field", next === "cost", next);
    await p.keyboard.type("11"); await p.keyboard.press("Tab"); await p.waitForTimeout(400);
    ok("what she typed there is saved too, with the supply before it", (await model()).cost === 11 && (await model()).stock === 9, JSON.stringify(await model()));
    await p.click("#inv-tiles"); await p.waitForTimeout(300);
    ok("leaving the table redraws it with what she typed", (await val("stock")) === "9" && (await val("cost")) === "11", (await val("stock")) + "/" + (await val("cost")));
  }
  await p.click(`#inv-table tr[data-id="${id}"] .inv-btn[data-d="1"]`); await p.waitForTimeout(300);
  ok("the + button still adds one", (await model()).stock === 10, JSON.stringify(await model()));
  await p.click(`#inv-table tr[data-id="${id}"] .inv-btn[data-d="-1"]`); await p.waitForTimeout(300);
  ok("the − button still takes one off", (await model()).stock === 9, JSON.stringify(await model()));

  console.log("== the cost stays hers ==");
  const shop = fs.readFileSync(path.join(ROOT, "js", "shop.js"), "utf8");
  const cartJs = fs.readFileSync(path.join(ROOT, "js", "cart.js"), "utf8");
  ok("the shop's script never reads a product's cost", !/\.cost\b/.test(shop));
  ok("the cart's script doesn't show a cost to the client", !/\bcost\b[^\n]*(textContent|innerHTML)/.test(cartJs));
  const schema = fs.readFileSync(path.join(ROOT, "server", "schema.sql"), "utf8");
  ok("the public shelf view does not list cost_cents", !/create (or replace )?view shelf as select[^;]*cost_cents/i.test(schema));
  ok("cost_cents is a column on products", /alter table products add column if not exists cost_cents/.test(schema));
  const studio = fs.readFileSync(path.join(ROOT, "server", "functions", "studio", "index.ts"), "utf8");
  ok("shelf_set takes a cost and a low-stock point, shelf_private hands them back", /body\.cost !== undefined/.test(studio) && /body\.low_at !== undefined/.test(studio) && /case "shelf_private"/.test(studio));
  ok("no error on the page", errs.length === 0, errs.join(" | "));

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
