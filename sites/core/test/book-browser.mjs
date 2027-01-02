/* The booking block (kit/book.js) in Chromium, on a real page: node sites/core/test/book-browser.mjs [folder, cumulus unless told]

   Everything a visitor can do to it in the wrong order: Back from every step, a reload while paying, another wash halfway,
   a time somebody else just took, a form sent empty, the keyboard. Each test has its own browser context, so its own storage. */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SITE = process.argv[2] || "cumulus";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let file = normalize(join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (file.startsWith(ROOT) && existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/${SITE}/index.html?demoTime=2027-01-05T11:20`;
const browser = await chromium.launch({ args: ["--disable-3d-apis"] });

let passed = 0; const wrong = [];
const plain = (text) => String(text || "").replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ").trim();
function check(ok, what, got) { if (ok) passed += 1; else { wrong.push(what); console.log("WRONG " + what + (got === undefined ? "" : ": " + JSON.stringify(got))); } }

async function test(name, run) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const at = (step) => page.waitForSelector(`.k-book[data-step=${step}]`, { timeout: 8000 });
  const kit = {
    page, at,
    step: () => page.evaluate(() => document.querySelector(".k-book").dataset.step),
    text: async (query) => plain(await page.textContent(query)),
    async pick(i) { const one = page.locator(".k-book__slot").nth(i), words = plain(await one.textContent()); await one.click(); await at("who"); return words; },
    async fill(all = true) {
      const inputs = page.locator(".k-book__form input:not([type=checkbox])"), count = await inputs.count();
      await inputs.nth(0).fill("Pat Moreno"); await page.fill(".k-book__form input[type=email]", "pat@example.com");
      if (all && count > 3) await inputs.nth(count - 1).fill("Honda Civic");
    },
    send: () => page.click(".k-book__go"),
    pay: () => page.locator(".k-book .c-pay__button--main").click(),
    times: () => page.waitForSelector(".k-book__slot", { timeout: 8000 }),
    email: () => page.inputValue(".k-book__form input[type=email]")
  };
  try { await page.goto(url); await kit.times(); await run(kit); }
  catch (e) { check(false, name + " stopped: " + e.message.split("\n")[0]); }
  check(!errors.length, name + ": no errors", errors);
  await context.close();
}

await Promise.all([
  test("back", async (k) => {
    const time = await k.pick(1);
    check((await k.text(".k-book__recap")).includes(time), "the chosen time is over the form", await k.text(".k-book__recap"));
    await k.page.goBack(); await k.at("when"); await k.page.waitForSelector(".k-book__slot.is-chosen");
    await k.pick(1); await k.fill(); await k.send(); await k.at("pay");
    await k.page.goBack(); await k.at("who");
    check(await k.email() === "pat@example.com", "Back from paying keeps what was typed");
    await k.send(); await k.at("pay"); await k.pay(); await k.at("done"); await k.page.waitForTimeout(400);
    check(await k.step() === "done", "it stays at the end", await k.step());
    await k.page.locator(".k-book__links button").click(); await k.at("when"); await k.times();
  }),
  test("another wash halfway", async (k) => {
    await k.pick(0); await k.page.locator(".wash").nth(2).click(); await k.at("when");
    await k.page.waitForSelector(".k-book__slot, .k-book__later");
    if (!await k.page.locator(".k-book__slot").count()) { await k.page.click(".k-book__later"); await k.times(); }
    await k.pick(0); await k.fill(); await k.send(); await k.at("pay");
    const price = plain(await k.page.locator(".wash__price").nth(2).textContent());
    check((await k.text(".k-book__recap")).includes(price), "paying shows the new price", price);
    await k.page.locator(".wash").nth(0).click(); await k.at("when"); await k.page.waitForTimeout(600);
    check(await k.step() === "when", "another wash while paying lets the time go", await k.step());
  }),
  test("taken", async (k) => {
    await k.pick(0); await k.fill();
    const took = await k.page.evaluate(async () => {
      const core = window.Core.init(window.SHOP), lines = [{ id: core.shop.services[0].id, qty: 1, options: [], variants: { size: "coupe" } }];
      const start = (await core.next({ lines, count: 1, scan: 3 })).slots[0].start; let count = 0;
      for (const one of core.shop.resources) {
        const made = await core.book.start({ lines, slot: { start, resourceId: one.id }, client: { name: "X Y", email: one.id + "@example.com" }, vehicle: { make: "A", size: "coupe" }, agreed: true, quote: core.local.quote({ kind: "booking", lines }), idem: core.idem() });
        if (made.ok) count += 1;
      }
      return count;
    });
    check(took > 0, "others took the time");
    await k.send(); await k.at("when"); await k.times(); await k.page.waitForTimeout(300);
    check((await k.text(".k-book")).includes("just took"), "a taken time is said, with the rest of the day under it", await k.text(".k-book__day"));
    await k.pick(0); check(await k.email() === "pat@example.com", "and nothing has to be typed again");
  }),
  test("reload", async (k) => {
    await k.pick(0); await k.fill(); await k.page.locator(".k-book__keep").click(); await k.send(); await k.at("pay");
    await k.page.reload(); await k.times(); await k.pick(0);
    check(await k.email() === "pat@example.com", "someone who asked to be remembered is", await k.email());
  }),
  test("empty form", async (k) => {
    await k.pick(0); await k.send(); await k.page.waitForTimeout(300);
    check(await k.step() === "who", "an empty form stays");
    check(await k.page.evaluate(() => document.activeElement.matches(".k-book__form input")), "the keyboard goes to the first missing answer");
    await k.fill(false); await k.send(); await k.page.waitForTimeout(300);
    const missing = await k.page.locator(".k-book__form input:not([type=checkbox])").count() > 3;
    if (missing) check(await k.step() === "who", "a question of the shop's own counts too");
  }),
  test("keyboard", async (k) => {
    await k.page.locator(".k-book__slot").first().focus(); await k.page.keyboard.press("Enter"); await k.at("who"); await k.page.waitForTimeout(300);
    check(await k.page.evaluate(() => document.activeElement.classList.contains("k-book__title")), "the keyboard is at the new title");
    await k.page.keyboard.press("Tab");
    check(await k.page.evaluate(() => !!document.activeElement.closest(".k-book")), "and goes on from there");
  })
]);
await browser.close(); server.close();
console.log(`${passed} passed, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
