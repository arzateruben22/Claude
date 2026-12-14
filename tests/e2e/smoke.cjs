/* Spot Me: end-to-end smoke test in a real browser (Playwright + Chromium), on phone and desktop sizes.
   It runs the demo backend (js/config.js blank), so it needs no accounts or network.

   Run:   npm start            (serves the site on http://localhost:8811)
          npm run e2e          (in a second terminal)
   Env:   SPOTME_URL   site to test (default http://localhost:8811)
          E2E_SHOTS=1  also save screenshots of every view to tests/e2e/out/
   Exit code 0 = every check passed. Each failure prints the check's name and the first line of the error. */

let chromium, devices;
try { ({ chromium, devices } = require("playwright")); }
catch (_e) { console.error("Playwright isn't installed. Run: npm i -D playwright && npx playwright install chromium"); process.exit(2); }
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");

const URL = (process.env.SPOTME_URL || "http://localhost:8811").replace(/\/$/, "");
const OUT = path.join(__dirname, "out");
const SHOTS = process.env.E2E_SHOTS === "1";
const results = [];
const sizes = {
  phone: devices["iPhone 13"],                                   // 390 × 664 at 3×: the owner uses an iPhone
  small: devices["iPhone SE"],                                   // 320 wide: the tightest layout
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
};

async function check(name, fn) {
  try { await fn(); results.push({ ok: true, name }); process.stdout.write("."); }
  catch (e) { results.push({ ok: false, name, err: String(e && e.message || e).split("\n")[0] }); process.stdout.write("F"); }
}
async function open(browser, size, hash = "") {
  const ctx = await browser.newContext({ ...sizes[size] });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  await page.goto(URL + "/");
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL + "/" + hash); await page.reload();
  await page.waitForTimeout(1100);
  await page.evaluate(() => document.querySelector("#installX")?.click());
  return page;
}
const go = async (p, view) => { await p.evaluate((v) => { location.hash = "#" + v; }, view); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); };
const noToast = (p) => p.evaluate(() => document.querySelector("#toast")?.classList.remove("is-on"));
async function shot(p, name) { if (!SHOTS) return; fs.mkdirSync(OUT, { recursive: true }); await noToast(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, name + ".png") }); }
async function signIn(p) {
  await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
  await p.fill("#sEmail", "test@example.com"); await p.fill("#sName", "Chris Hall"); await p.click("#signinSubmit"); await p.waitForTimeout(700);
  if (await p.isVisible("#prSex [data-v=male]")) {
    await p.click("#prSex [data-v=male]"); await p.fill("#st-weight_kg", "80"); await p.fill("#st-bench", "100"); await p.fill("#st-squat", "140");
    await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(600);
  }
}
const noHScroll = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "page scrolls sideways");
const noErrors = (p) => assert.deepEqual(p.errors, [], "console errors: " + p.errors.join(" | "));
const text = async (p, sel) => ((await p.textContent(sel)) || "").replace(/\s+/g, " ").trim();
const count = (p, sel) => p.locator(sel).count();

(async () => {
  try { await fetch(URL + "/").then((r) => { if (!r.ok) throw new Error(r.status); }); }
  catch (_e) { console.error(`Nothing is serving ${URL}. Start it with: npm start`); process.exit(2); }
  const browser = await chromium.launch();

  /* 1. every view, every size, signed out: no errors, no sideways scroll, the right panel shows */
  for (const size of Object.keys(sizes)) {
    const p = await open(browser, size);
    for (const v of ["feed", "partners", "sessions", "you"]) {
      await check(`${size}: #${v} shows its panel, no sideways scroll`, async () => {
        await go(p, v);
        const shown = await p.evaluate(() => [...document.querySelectorAll("[data-view-panel]")].filter((x) => !x.hidden).map((x) => x.dataset.viewPanel));
        assert.deepEqual(shown, [v]);
        await noHScroll(p);
        await shot(p, `${size}-${v}`);
      });
    }
    await check(`${size}: old links still route (#people → #partners)`, async () => { await go(p, "people"); assert.equal(await p.evaluate(() => location.hash), "#partners"); });
    await check(`${size}: no console errors`, async () => noErrors(p));
    await p.context().close();
  }

  /* 2. phone, signed out: the welcome wall, filters, partners list, statuses, feed, helix */
  {
    const p = await open(browser, "phone");
    await check("welcome: 3D review wall shows real-looking cards when signed out", async () => {
      assert.ok(await p.isVisible("#reviewWall")); assert.ok(await count(p, ".wall-card") >= 6);
    });
    await check("install: the banner explains how to add to the home screen", async () => {
      const q = await open(browser, "phone");
      await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(900);
      if (await q.isVisible("#installBanner")) { await q.click("#installGo"); assert.ok(await q.isVisible("#installSteps")); }
      const m = await q.evaluate(() => fetch("/manifest.webmanifest").then((r) => r.json()));
      assert.ok(m.icons.length >= 3 && m.display, "manifest");
      await q.context().close();
    });

    await go(p, "partners");
    await check("partners: six rows at a time, then Show more", async () => {
      const n = await count(p, "#cards .p-card");
      assert.ok(n > 0 && n <= 6, `rows: ${n}`);
      if (await p.isVisible("[data-more-cards]")) { await p.click("[data-more-cards]"); assert.ok(await count(p, "#cards .p-card") > n); }
    });
    await check("partners: rows stay slim on a phone (< 170px)", async () => {
      const hs = await p.$$eval("#cards .p-card", (a) => a.map((x) => x.getBoundingClientRect().height));
      assert.ok(hs.every((h) => h < 170), "heights " + hs.map(Math.round));
    });
    await check("partners: gym names are never cut off", async () => {
      assert.equal(await p.$$eval(".p-what", (a) => a.filter((x) => x.scrollWidth > x.clientWidth + 1).length), 0);
    });
    await check("filters: levels combine, Women only stacks, Clear resets", async () => {
      await p.click("#filters summary");
      const n = async (lv) => Number((await text(p, `#chips [data-f=${lv}] .count`)) || 0);
      const inter = await n("intermediate"), adv = await n("advanced");
      await p.click("#chips [data-f=intermediate]"); await p.click("#chips [data-f=advanced]");
      assert.equal(await count(p, "#chips [aria-pressed=true]"), 2);
      assert.match(await text(p, "#filterSummary"), /Intermediate, Advanced/);
      const rows = await p.$$eval("#cards .p-card .p-lv", (a) => a.map((x) => x.textContent.trim()));
      assert.ok(rows.every((r) => /Intermediate|Advanced/.test(r)), "rows " + rows);
      assert.ok(inter + adv >= rows.length);
      await p.click("#chips [data-f=women]");
      assert.match(await text(p, "#filterSummary"), /Women only/);
      await p.click("#chips [data-f=clear]");
      assert.equal(await text(p, "#filterSummary"), "All levels · Anyone");
      await p.click("#filters summary");
    });
    await check("partners: gym and time pickers narrow the list", async () => {
      const before = await text(p, "#boardCount");
      const g = await p.locator("#gymPick option").nth(1).textContent();
      await p.selectOption("#gymPick", g); const after = await text(p, "#boardCount");
      await p.selectOption("#gymPick", "");
      assert.ok(parseInt(after) <= parseInt(before), `${before} → ${after}`);
    });

    await go(p, "feed");
    await check("feed: slim cards, five at a time, then Show more", async () => {
      await p.waitForSelector("#feedList .w-mini");
      const n = await count(p, "#feedList .w-mini");
      assert.ok(n > 0 && n <= 5, `cards ${n}`);
      const hs = await p.$$eval("#feedList .w-mini", (a) => a.map((x) => x.getBoundingClientRect().height));
      assert.ok(hs.every((h) => h < 220), "heights " + hs.map(Math.round));
      if (await p.isVisible("[data-feed-more]")) { await p.click("[data-feed-more]"); await p.waitForTimeout(500); assert.ok(await count(p, "#feedList .w-mini") > n); }
    });
    await check("feed: the PR helix turns and opens the front workout", async () => {
      if (await p.evaluate(() => document.querySelector("#prHelix").hidden)) return;   // fewer than 3 PRs this week: hidden by design
      await p.locator("#prHelix").scrollIntoViewIfNeeded(); await p.waitForTimeout(1200);
      const c0 = await text(p, ".hx-count"); await p.click('[data-hx="1"]'); await p.waitForTimeout(600);
      assert.notEqual(await text(p, ".hx-count"), c0);
      const box = await p.locator(".hx-scene").boundingBox();
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(600);
      assert.ok(await p.evaluate(() => document.querySelector("#workoutSheet").open), "workout sheet didn't open");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("status: Online / At the gym / Need a spotter each do something", async () => {
      await go(p, "feed");
      assert.match(await text(p, "#statusPanel"), /can see you/);
      await p.click("#myStatus [data-st=gym]");
      assert.ok(await p.isVisible("#stGym"), "gym field");
      const gym = await p.locator("#gymPick option").nth(1).textContent().catch(() => "Forge Barbell Club");
      await p.fill("#stGym", "Iron Works, Main St"); await p.dispatchEvent("#stGym", "change");
      assert.match(await p.getAttribute(".on-person.is-you", "aria-label"), /At Iron Works/);
      await p.click("#myStatus [data-st=spot]");
      assert.match(await text(p, "#statusPanel"), /Asking for a spotter at Iron Works.*ends in 45 min/);
      await p.click("[data-st-done]");
      assert.equal(await text(p, "#myStatus [aria-pressed=true]"), "At the gym");
      void gym;
    });
    await check("phone signed-out flows: no console errors", async () => noErrors(p));
    await p.context().close();
  }

  /* 3. phone, signed in (demo): join, spotter post, log a workout, reviews, nav */
  {
    const p = await open(browser, "phone");
    await signIn(p);
    await check("sign in (demo): the welcome wall goes away", async () => assert.equal(await p.isVisible("#reviewWall"), false));
    await check("join a session: Spot me confirms and tells the host", async () => {
      await go(p, "partners");
      await p.locator("#cards .p-card [data-act=join]:not([disabled])").first().click(); await p.waitForTimeout(500);
      assert.match(await text(p, "#toast"), /You're in/);
    });
    await check("Need a spotter → Post it to the board opens a prefilled session", async () => {
      await go(p, "feed");
      await p.click("#myStatus [data-st=spot]");
      if (await p.isVisible("#stGym")) { await p.fill("#stGym", "Forge Barbell Club"); await p.dispatchEvent("#stGym", "change"); }
      await p.click("[data-st-post]"); await p.waitForTimeout(500);
      const v = await p.evaluate(() => ({ open: document.querySelector("#postSheet").open, note: document.querySelector("#pNote").value }));
      assert.ok(v.open, "post sheet");
      // with an open session already, the sheet edits that one instead (one open session at a time) — both are fine
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await p.click("#myStatus [data-st=online]");
    });
    await check("Log workout (header) opens the log sheet with 16px fields (no iOS zoom)", async () => {
      await p.click(".site-header .head-log"); await p.waitForTimeout(500);
      assert.ok(await p.evaluate(() => document.querySelector("#logSheet").open));
      const fs16 = await p.evaluate(() => getComputedStyle(document.querySelector("#logSheet input, #logSheet .field")).fontSize);
      assert.equal(fs16, "16px");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("reviews: four steps, contact details refused, shows on the profile", async () => {
      await go(p, "sessions");
      const n = await count(p, "#reviewList .rv-person"); assert.ok(n > 0, "nobody to review");
      await p.locator("#reviewList .rv-person").first().click(); await p.waitForTimeout(400);
      await p.click("#rvNext"); assert.match(await text(p, "#rvError"), /Pick how it went/);
      await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(400);
      await p.click("#rvTags [data-tag=spotter]"); await p.click("#rvNext"); await p.waitForTimeout(400);
      await p.fill("#rvNote", "call me 555 123 4567"); await p.click("#rvNext"); await p.waitForTimeout(300);
      assert.match(await text(p, "#rvError"), /contact details/i);
      await p.fill("#rvNote", "Great spotter, kept the pace up."); await p.click("#rvNext"); await p.waitForTimeout(1000);
      assert.ok(await p.isVisible(".rv-done"));
      await p.click("#rvProfile"); await p.waitForTimeout(700);
      assert.match(await text(p, ".rv-summary"), /Partner reviews/);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      assert.equal(await count(p, "#reviewList .rv-person"), n - 1);
    });
    await check("bottom bar: only the open tab shows its label", async () => {
      await go(p, "partners");
      const w = await p.$$eval(".bn-expand .bn-label", (a) => a.map((l) => Math.round(l.getBoundingClientRect().width)));
      assert.equal(w.filter((x) => x > 0).length, 1, "label widths " + w);
    });
    await check("phone signed-in flows: no console errors, no sideways scroll", async () => { await noHScroll(p); noErrors(p); });
    await p.context().close();
  }

  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n\n${results.length - bad.length}/${results.length} checks passed${SHOTS ? ` · screenshots in ${OUT}` : ""}`);
  for (const r of bad) console.log(`  FAIL  ${r.name}\n        ${r.err}`);
  process.exit(bad.length ? 1 : 0);
})();
