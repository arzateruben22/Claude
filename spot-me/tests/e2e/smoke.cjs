/* Spot Me: end-to-end smoke test in a real browser (Playwright + Chromium), on phone and desktop sizes.
   It runs the demo backend (js/config.js blank), so it needs no accounts or network; openLive() boots live mode
   against a fake Supabase host answered inside the browser.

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
  catch (e) { results.push({ ok: false, name, err: String(e && e.message || e).split("\n")[0] }); process.stdout.write(process.env.E2E_VERBOSE ? `\nF ${name}: ${String(e && e.message || e).split("\n")[0]}\n` : "F"); }
}
/* opts.clock: install Playwright's clock (time runs, fastForward jumps it). opts.timezoneId: the viewer's time zone. opts.reducedMotion: "reduce" for the reduced-motion checks. opts.now: the page's clock stands still at this moment (timers still run). */
async function open(browser, size, hash = "", opts = {}) {
  const ctx = await browser.newContext({ ...sizes[size], ...(opts.timezoneId ? { timezoneId: opts.timezoneId } : {}), ...(opts.reducedMotion ? { reducedMotion: opts.reducedMotion } : {}) });
  const page = await ctx.newPage();
  if (opts.now) await page.clock.setFixedTime(new Date(opts.now));
  if (opts.clock) await page.clock.install();   // the page's timers on Playwright's clock: clock.fastForward moves both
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
/* opts.dev / opts.leo: keep the seeded Dev (+25 min, check-in open, SPEC 6.2 #1) / Leo (+115 min, #2) session. Without
   them both are taken out of the store, so a post or a Spot me soon after sign-in isn't refused as busy, whatever minute
   the run starts on, and the checks written before LK4 see the inbox they were written for (no open check-in, no now-bar). */
async function signIn(p, opts = {}) {
  await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
  await p.fill("#sEmail", "test@example.com"); await p.fill("#sName", "Chris Hall"); await p.click("#signinSubmit"); await p.waitForTimeout(700);
  // the first run (LK6): left open when a check asks to see it; else skipped, and the stats go in on the profile as before
  if (opts.firstRun) return;
  if (await p.evaluate(() => document.querySelector("#startSheet").open)) {
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    if (opts.stats !== false) { await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(400); }
  }
  if (await p.isVisible("#prSex [data-v=male]")) {
    await p.click("#prSex [data-v=male]"); await p.fill("#st-weight_kg", "80"); await p.fill("#st-bench", "100"); await p.fill("#st-squat", "140");
    await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(600);
  }
  // the checks written before LK6 read the list soonest first (Best matches has its own checks): flip it, kept on the phone
  await p.evaluate(() => { if (document.querySelector("#pSortLabel").textContent === "Best matches") document.querySelector("#pSort").click(); });
  // LK7: Sam's seeded ask (an auto that fires shortly after sign-in, then the ask) is kept only for the checks about it (opts.sam)
  // G7: Sam's seeded keep offer (a NEEDS YOUR ANSWER card) is kept only for the checks about it (opts.samKeep)
  if (!opts.dev || !opts.leo || !opts.sam || !opts.samKeep) { await dropSeeded(p, { dev: !opts.dev, leo: !opts.leo, sam: !opts.sam, samKeep: !opts.samKeep }); await p.reload(); await p.waitForTimeout(700); }
}
const dropSeeded = (p, which) => p.evaluate((which) => {
  const db = JSON.parse(localStorage.getItem("spotme_demo_v1") || "null"); if (!db || !db.sessions) return;
  const keys = ["dev", "leo"].filter((k) => which[k]);
  const re = new RegExp(`^lk-(${keys.join("|")})`), off = (id) => keys.length > 0 && re.test(id || "");
  db.sessions = db.sessions.filter((s) => !off(s.id)); db.partners = (db.partners || []).filter((r) => !off(r.session_id));
  db.late = (db.late || []).filter((r) => !off(r.session_id)); db.autos = (db.autos || []).filter((a) => !off(a.session_id));
  if (which.sam) { db.asks = (db.asks || []).filter((a) => !/^ak-sam/.test(a.id)); db.autos = db.autos.filter((a) => a.do !== "ask_in"); db.notices = (db.notices || []).filter((n) => !/^ak-sam/.test(n.ref || "")); }
  if (which.samKeep) db.links = (db.links || []).filter((l) => !(l.from === "h3" && l.to === "me" && l.session_id === "lk-sam-past"));
  localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
}, which);
/* Live mode with no backend: js/config.js is served filled in (a fake Supabase host), and every call to that host
   answers empty-but-valid JSON (LIVE_EMPTY's shape for the calls the page makes on its own, else {}), so the page
   boots as the live site would before anyone has posted anything.
   opts.reply(path, body) → an object (or a promise of one: a slow network) answers one call differently (e.g. path "/functions/v1/spotme", body.action "board").
   opts.init: a function run in the page before any script (e.g. to fake window.claude). Returns the page, still signed out. */
const FAKE_SUPABASE = "https://e2e-fake.supabase.co";
const MEMBER_EMPTY = { connections: { incoming: [], outgoing: [], connected: [] }, inbox: { threads: [], unread: 0 }, to_review: { items: [] },
  progress: { workouts: [] }, test_days: { testDays: [] }, to_confirm: { workouts: [], results: 0 } };   // what an empty server answers a signed-in member
const LIVE_EMPTY = { board: { sessions: [], me: null }, reviews_wall: { reviews: [] }, feed: { workouts: [], next: null },
  pulse: { now: new Date().toISOString(), code: "ok", me: null, people: [], counts: { online: 0, gym: 0, spot: 0 }, inbox: null } };   // what an empty server answers
async function openLive(browser, size, hash = "", opts = {}) {
  const ctx = await browser.newContext({ ...sizes[size], serviceWorkers: "block", ...(opts.ctx || {}) });   // opts.ctx: more context options (geolocation)
  if (opts.init) await ctx.addInitScript(opts.init);
  await ctx.route("**/js/config.js", (r) => r.fulfill({ contentType: "text/javascript", body: `window.SPOTME_CONFIG = { supabase: "${FAKE_SUPABASE}", key: "e2e-public-key" };` }));
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
  await ctx.route(FAKE_SUPABASE + "/**", async (r) => {
    const req = r.request();
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    let body = {}; try { body = req.postDataJSON() || {}; } catch (_e) { /* not JSON */ }
    const out = (opts.reply && await opts.reply(new globalThis.URL(req.url()).pathname, body)) || LIVE_EMPTY[body.action] || {};
    const status = out.__status || 200; delete out.__status;   // a reply can answer with an error status (e.g. a wrong code: 403)
    return r.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(out) });
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  await page.goto(URL + "/" + hash);
  await page.waitForTimeout(1100);
  await page.evaluate(() => document.querySelector("#installX")?.click());
  return page;
}
const noHScroll = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "page scrolls sideways");
const noErrors = (p) => assert.deepEqual(p.errors, [], "console errors: " + p.errors.join(" | "));
/* The gym picker (js/gympick.js): tap the opener, type (or not), tap the first row whose text has `has` (or the first row). */
async function pickGym(p, opener, q = "", has = "") {
  await p.click(opener); await p.waitForSelector("#gymSheet[open]");
  if (q) { await p.fill("#gpInput", q); }
  await p.waitForFunction(() => !!window.document.querySelector("#gpList [role=option]"));
  const rows = p.locator("#gpList [role=option]");
  await (has ? rows.filter({ hasText: has }).first() : rows.first()).click();
  await p.waitForTimeout(300);
}
/* Off the seeded Leo session (SPEC 6.2 #2, 115 minutes after sign-in): for checks whose own clock or sessions it would clash with */
const dropLeo = (p) => p.evaluate(() => {
  const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
  db.sessions = db.sessions.filter((s) => !/^lk-leo/.test(s.id)); db.partners = db.partners.filter((r) => !/^lk-leo/.test(r.session_id));
  localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
});
const text = async (p, sel) => ((await p.textContent(sel)) || "").replace(/\s+/g, " ").trim();
const count = (p, sel) => p.locator(sel).count();
/* Edit sessions in the demo store, as if someone had posted them from another time zone, then reload.
   edits: [[id, { tz, date, start_min, host: "me", partners: [] }]]. opts.old: make it a store from before seed version 2. */
async function editDemo(p, edits, opts = {}) {
  await p.evaluate(async ([edits, opts]) => {
    const { instantIn } = await import(new URL("js/levels.js", location.href).href);
    const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
    for (const [id, patch] of edits) {
      const s = db.sessions.find((x) => x.id === id);
      const { partners, ...rest } = patch;
      Object.assign(s, rest, patch.host === "me" ? { host: { ...db.me }, host_id: "me" } : {});
      if (partners && db.partners) db.partners = db.partners.filter((r) => r.session_id !== id);   // nobody in it (the v3 store keeps who's in as rows)
      s.starts_at = instantIn(s.date, s.start_min, s.tz).toISOString();
    }
    if (opts.old) delete db.seedV;
    localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
  }, [edits, opts]);
  await p.reload(); await p.waitForTimeout(1000);
}
/* Accessibility: axe-core (a devDependency) is injected into the page and runs its WCAG 2.0/2.1 A and AA rules. Any serious
   or critical violation fails the check with the rule id, the element and what's wrong. scope: a selector (a sheet) or the page.
   preload: false stops axe re-fetching the Google Fonts stylesheet (a console error through the service worker); it only feeds
   css-orientation-lock, and no stylesheet here has an orientation query. */
let AXE = null;
try { AXE = require.resolve("axe-core/axe.min.js"); }
catch (_e) { console.log("Accessibility checks skipped: axe-core isn't installed. Run: npm install"); }
async function axeClean(p, scope) {
  if (!(await p.evaluate(() => !!window.axe))) await p.addScriptTag({ path: AXE });
  // colours are judged at rest: let running transitions and one-shot animations finish first (a tapped .seg button is
  // mid-fade for .15s, and axe caught one at 3.7:1). Endless ones (the skeleton shimmer) are left alone; 2 s at most.
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => Promise.race([
    Promise.all(document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
    new Promise((t) => setTimeout(t, 2000))]).then(r))));
  const bad = await p.evaluate(async ([scope, tags]) => {
    const r = await window.axe.run(scope ? document.querySelector(scope) : document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"], preload: false });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
      .flatMap((v) => v.nodes.map((n) => `${v.id} @ ${n.target.join(" ")}: ${(n.failureSummary || "").split("\n").slice(1).join(" ").trim() || v.help}`));
  }, [scope || null, ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]]);
  assert.equal(bad.length, 0, `${bad.length} serious/critical: ${bad.slice(0, 6).join(" ; ")}`);
}
const clockMin = (label) => { const m = /(\d{1,2}):(\d{2}) (AM|PM)/.exec(label); return m ? (Number(m[1]) % 12 + (m[3] === "PM" ? 12 : 0)) * 60 + Number(m[2]) : NaN; };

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
    if (size !== "desktop") await check(`${size}: G3 a new visitor (no gym picked, no home gym): a small "Pick your gym" card above the list, bone, and the first lifter starts above the bottom bar`, async () => {
      await go(p, "partners");
      const m = await p.evaluate(() => ({ fold: document.querySelector(".bottom-nav").getBoundingClientRect().top, card: document.querySelector("#cards .bd-pick")?.getBoundingClientRect().bottom,
        cls: document.querySelector("[data-pick-gym]")?.className, first: document.querySelector("#cards .p-card")?.getBoundingClientRect().top }));
      assert.match(await text(p, "#cards .bd-pick"), /Pick your gym to see who's training there\. Pick your gym/);
      assert.ok(/btn-primary/.test(m.cls) && !/btn-brand/.test(m.cls), "bone, so a row's Spot me stays the coral");
      assert.ok(m.card <= m.fold && m.first + 16 <= m.fold, `card ends ${Math.round(m.card)}, first lifter starts ${Math.round(m.first)}, bar ${Math.round(m.fold)}`);
      if (size === "phone") await shot(p, "phone-partners-pick-card");
      // the rest of this size's checks are for a returning visitor (a gym view kept on the phone: here, Any gym)
      await p.evaluate(() => localStorage.setItem("spotme.viewGym", JSON.stringify({ any: true }))); await p.reload(); await p.waitForTimeout(1100);
      await p.evaluate(() => document.querySelector("#installX")?.click());
    });
    if (size !== "desktop") await check(`${size}: Partners keeps its head short, so ${size === "phone" ? "two lifters show" : "the first lifter shows and the second starts"} above the bottom bar`, async () => {
      await go(p, "partners");
      const m = await p.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; };
        const one = (s) => box(document.querySelector(s));
        const ink = document.createRange(); ink.selectNodeContents(document.querySelector("#view-board .h1-page"));   // the title's letters, not its full-width block
        return {
          fold: one(".bottom-nav").top, cards: [...document.querySelectorAll("#cards .p-card")].map(box),
          title: box(ink), plate: one("#view-board .ph-plate"), gym: one("#gymPick"), when: one("#whenPick"), filters: one("#filters > summary"), count: one(".open-head"), post: one("#postBtn"),
          fonts: ["#gymPickLabel", "#whenPick"].map((s) => getComputedStyle(document.querySelector(s)).fontSize), gymLabel: document.querySelector("#gymPick").textContent.replace(/\s+/g, " ").trim(),
        };
      });
      const [first, second] = m.cards, px = Math.round;
      if (size === "phone") assert.ok(second.bottom <= m.fold, `the second lifter ends at ${px(second.bottom)}, the bottom bar starts at ${px(m.fold)}`);
      else { assert.ok(first.bottom <= m.fold, `the first lifter ends at ${px(first.bottom)}, the bottom bar starts at ${px(m.fold)}`); assert.ok(second.top + 16 <= m.fold, `the second lifter starts at ${px(second.top)}, the bottom bar at ${px(m.fold)}`); }
      for (const k of ["gym", "when", "filters", "post"]) assert.ok(m[k].height >= 44, `${k} is ${px(m[k].height)}px tall`);
      assert.deepEqual(m.fonts, ["16px", "16px"], "picker text (anything smaller makes an iPhone zoom in)");
      assert.ok(m.title.right <= m.plate.left, "the title runs into the plate");
      assert.ok(Math.abs(m.gym.top - m.when.top) < 1 && m.gym.right <= m.when.left, "the gym and time pickers share one row");
      assert.ok(m.count.right <= m.post.left, "the lifter count runs into Post a session");
      const stack = [["title", m.title], ["pickers", m.gym], ["filters", m.filters], ["post", m.post], ["first lifter", first]];
      stack.slice(1).forEach(([name, b], i) => assert.ok(stack[i][1].bottom <= b.top + .5, `${stack[i][0]} overlaps ${name}`));
      assert.equal(m.gymLabel, "Gym: Any gym. Change", "the gym button names what it shows");
      await noHScroll(p);
    });
    await check(`${size}: the demo banner is one line that says demo and sample, and a tap gives the full sentence`, async () => {
      await go(p, "feed");
      const read = () => p.evaluate(() => {
        const bar = document.querySelector("#demoBar"), s = bar.querySelector("summary"), ink = document.createRange();
        ink.selectNodeContents(s);   // one box per line of text
        const r = s.getBoundingClientRect(), x = r.left + r.width / 2, hit = (y) => s.contains(document.elementFromPoint(x, y));
        return { text: s.textContent.trim(), lines: new Set([...ink.getClientRects()].map((b) => Math.round(b.top))).size, height: bar.getBoundingClientRect().height,
          open: bar.open, more: bar.querySelector("p")?.textContent.trim() || "", moreShown: !!bar.querySelector("p")?.checkVisibility(),
          target: [r.top - 8, r.top + r.height / 2, r.bottom + 8].every(hit), under: document.elementFromPoint(x, r.bottom + 12)?.closest("#demoBar") === null };
      });
      const m = await read();
      assert.equal(m.text, "Demo · sample data on this device");
      assert.equal(m.lines, 1, `the banner wraps to ${m.lines} lines`); assert.ok(m.height <= 36, `the banner is ${Math.round(m.height)}px tall`);
      assert.ok(!m.open && !m.moreShown, "the full sentence waits for a tap");
      if (size !== "desktop") assert.ok(m.target && m.under, "the tap target reaches 44px without covering what's under it");
      await p.click("#demoBar summary");
      const o = await read();
      assert.ok(o.open && o.moreShown, "a tap opens it"); assert.match(o.more, /samples?\b.*this browser only/i);
      await noHScroll(p);
      await shot(p, `${size}-demo-banner-open`);
      await p.click("#demoBar summary"); assert.equal((await read()).open, false, "a second tap closes it");
    });
    await check(`${size}: G1 the footer credits the gym list (Overture Maps Foundation) and fits without sideways scroll`, async () => {
      assert.match(await p.textContent(".site-footer"), /Gym places: Overture Maps Foundation/);
      assert.ok(!/official|affiliated with/i.test(await p.textContent(".site-footer")));
      await p.evaluate(() => document.querySelector(".site-footer").scrollIntoView()); await noHScroll(p);
      await shot(p, `${size}-footer`);
    });
    await check(`${size}: old links still route (#people → #sessions, scan #122)`, async () => { await go(p, "people"); assert.equal(await p.evaluate(() => location.hash), "#sessions"); });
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
      await pickGym(p, "#gymPick", "", "Sample Barbell Club");
      const gyms = await p.$$eval("#cards .p-card[data-sec=at] .p-what", (a) => [...new Set(a.map((x) => x.textContent.split(" · ").slice(1).join(" · ")))]);
      assert.deepEqual(gyms, ["Sample Barbell Club · Demo City"], "only that gym's sessions under its heading");
      const at = await count(p, "#cards .p-card[data-sec=at]");
      await pickGym(p, "#gymPick", "", "Any gym");
      assert.equal(await text(p, "#boardCount"), before);
      assert.ok(at < parseInt(before), `${before} → ${at} at the gym`);
      await p.selectOption("#whenPick", "tomorrow");
      const tmrw = await p.$$eval("#cards .p-when time", (a) => a.map((x) => x.textContent));
      assert.ok(tmrw.length && tmrw.every((t) => /^Tomorrow/.test(t)), "the time picker narrows: " + tmrw);
      await p.selectOption("#whenPick", "any");
    });
    await check("partners: Show more goes back to six rows when the gym, the time or the search changes", async () => {
      const rows = () => count(p, "#cards .p-card");
      const showAll = async () => { while (await p.isVisible("[data-more-cards]")) await p.click("[data-more-cards]"); assert.ok(await rows() > 6, "the samples should run past one page"); };
      await showAll(); await pickGym(p, "#gymPick", "", "Sample Fitness"); await pickGym(p, "#gymPick", "", "Any gym");
      assert.equal(await rows(), 6, "after the gym picker");
      await showAll(); await p.selectOption("#whenPick", "week"); await p.selectOption("#whenPick", "any");
      assert.equal(await rows(), 6, "after the time picker");
      await showAll(); await p.click("#filters summary"); await p.fill("#search", "zzz"); await p.fill("#search", "");
      assert.equal(await rows(), 6, "after the search box");
      await p.click("#filters summary");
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
    await check("LS e2e#17 (signed out) presence: the note gives the counts and claims nobody can see you; a status tap opens sign-in and picks nothing", async () => {
      await go(p, "feed");
      const note = await text(p, "#onlineNote");
      assert.match(note, /^3 sample members on · 1 at the gym · 1 needs a spotter\. Sign in to see who\.$/);
      assert.doesNotMatch(note + " " + await text(p, "#statusPanel"), /can see you/);
      assert.equal(await count(p, "#onlineList .on-person"), 0, "nobody is drawn for a visitor");
      await p.click("#myStatus [data-st=gym]"); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => document.querySelector("#signinSheet").open), "sign-in opens");
      assert.match(await text(p, "#signinIntro"), /^Sign in so members can see your status\./);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      assert.equal(await count(p, "#myStatus [aria-pressed=true]"), 0, "nothing is selected");
    });
    await check("LK1b review: the same phone hours later still sees sample people on (the samples are stamped again once their time is up)", async () => {
      await p.evaluate(() => {
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), back = (t) => (t ? new Date(Date.parse(t) - 3 * 36e5).toISOString() : t);
        for (const r of db.presence) Object.assign(r, { seen_at: back(r.seen_at), beats_from: back(r.beats_from), gym_until: back(r.gym_until), spot_until: back(r.spot_until) });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1100); await go(p, "feed");
      assert.match(await text(p, "#onlineNote"), /^3 sample members on · 1 at the gym · 1 needs a spotter\. Sign in to see who\.$/);
      // 3 minutes later (past Rhea's 150 s heartbeat window, inside the others' time) she is still on
      await p.evaluate(() => {
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), back = (t) => (t ? new Date(Date.parse(t) - 3 * 60000).toISOString() : t);
        for (const r of db.presence) Object.assign(r, { seen_at: back(r.seen_at), gym_until: back(r.gym_until), spot_until: back(r.spot_until) });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1100); await go(p, "feed");
      assert.match(await text(p, "#onlineNote"), /^3 sample members on/);
    });
    await check("phone signed-out flows: no console errors", async () => noErrors(p));
    await p.context().close();
  }

  /* 3. phone, signed in (demo): join, spotter post, log a workout, reviews, nav */
  {
    const p = await open(browser, "phone");
    await signIn(p);
    await check("sign in (demo): the welcome wall goes away", async () => assert.equal(await p.isVisible("#reviewWall"), false));
    // LK2c: request and lock in the demo. Sample people answer after 50 ms (spotme.demo.fast); the 1-second ticker redraws
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const row = (id) => `#cards .p-card[data-id="${id}"]`;
    const spotMe = async (id) => {
      await go(p, "partners");
      while (!(await p.$(row(id))) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      await p.click(`${row(id)} [data-act=join]`); await p.waitForTimeout(300);
      if (await p.isVisible("#confirmSheet[open]")) { await p.click("#confirmYes"); await p.waitForTimeout(300); }   // a different level asks first
    };
    const recent = () => p.evaluate(async () => (await (await import(new URL("js/api.js", location.href).href)).api.sessions()).recent.map((r) => r.line));
    const waitFor = async (sel, re, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(await text(p, sel).catch(() => ""))) return; await p.waitForTimeout(150); } assert.match(await text(p, sel), re); };
    await check("LS D29 the seeded board doesn't depend on the clock: Maya's session is at least 210 minutes out, one board session per sample host", async () => {
      const d = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); const open = db.sessions.filter((s) => s.sample && s.visibility === "board" && Date.parse(s.starts_at) > Date.now());
        return { maya: (Date.parse(db.sessions.find((s) => s.id === "s1").starts_at) - Date.now()) / 60000, hosts: open.map((s) => s.host_id) }; });
      assert.ok(d.maya >= 209, `Maya's session is ${d.maya} min away`);
      assert.equal(new Set(d.hosts).size, d.hosts.length, "a sample host with two open sessions (KNOWN #17)");
    });
    await check("LS e2e#4 Spot me on Maya's session sends a request (Requested, Waiting for, Withdraw); shortly after she locks you in", async () => {
      await spotMe("s1");
      assert.match(await text(p, "#toast"), /^Request sent\. Sample members answer after a moment\.$/);
      assert.doesNotMatch(await text(p, "#toast"), /email|has been told/, "the demo promises nothing it won't do (scan #66)");
      await waitFor(row("s1"), /Locked in/);
      assert.match(await text(p, `${row("s1")} .p-side`), /^Locked in/);
      assert.match(await text(p, `${row("s1")} .p-line`), /^(Today|Tomorrow) \d{1,2}:\d{2} (AM|PM) · in .* Open$/, "when, the countdown, and Open");
      assert.equal(await count(p, `${row("s1")} [data-act=join]`), 0);
      assert.ok((await recent()).some((l) => /^Maya L\. locked you in · Legs · /.test(l)), "Recently: Maya L. locked you in");
      const box = await p.evaluate(async () => (await (await import(new URL("js/api.js", location.href).href)).api.pulse({})).inbox);
      assert.ok(box && box.news >= 1, "the pulse brings back the Sessions count (the badge itself is LK2d)");
    });
    await check("LS e2e#4 the row says Requested and who it's waiting for while the host hasn't answered (Jonah never does)", async () => {
      await spotMe("s5");
      await p.waitForTimeout(1300);
      assert.match(await text(p, row("s5")), /Requested/);
      assert.match(await text(p, row("s5")), /Waiting for Jonah R\. · closes \d{1,2}:\d{2} (AM|PM)/);
    });
    await check("LS e2e#6 Withdraw puts the row back to Spot me; a request whose hour comes says Jonah didn't answer in time", async () => {
      await p.click(`${row("s5")} [data-act=withdraw]`); await p.waitForTimeout(500);
      assert.match(await text(p, "#toast"), /^Request withdrawn\.$/);
      assert.equal(await count(p, `${row("s5")} [data-act=join]:not([disabled])`), 1, "Spot me again");
      await spotMe("s5");
      // Demo: let it run out (LK2d's button): the session now starts in 59 minutes, so the request's hour has come
      await p.evaluate(async () => {
        const { ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), s = db.sessions.find((x) => x.id === "s5"), T = new Date(Date.now() + 59 * 60000);
        Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz), start_min: minutesIn(T, s.tz) });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1100); await go(p, "partners");
      assert.ok((await recent()).some((l) => /^Jonah R\. didn't answer in time for /.test(l)), "Recently: didn't answer in time");
      assert.match(await text(p, row("s5")), /Jonah R\. didn't answer last time/, "the row says why, and Spot me is back");
    });
    await check("LS e2e#5 Spot me on Rhea's: shortly after, Not this time with no button, and Recently says she went with someone else", async () => {
      await spotMe("s4");
      await waitFor(row("s4"), /Not this time/);
      assert.equal(await count(p, `${row("s4")} [data-act=join]`), 0, "no button");
      assert.ok((await recent()).some((l) => /^Rhea K\. went with someone else this time\./.test(l)));
    });
    await check("LS e2e#7 the Test Day still joins at once (toast You're in), and the row's Open goes to Sessions", async () => {
      await spotMe("s8");
      assert.match(await text(p, "#toast"), /^You're in\./);
      assert.doesNotMatch(await text(p, "#toast"), /has been told/, "scan #66");
      assert.match(await text(p, row("s8")), /Locked in/);
      await p.click(`${row("s8")} [data-act=open]`); await p.waitForTimeout(700);
      assert.equal(await p.evaluate(() => location.hash), "#sessions");
      assert.equal(await count(p, '#lockedList .lk-card[data-id="s8"]'), 1, "the Test Day is a Locked in card on Sessions");
    });
    await check("scan#121 a double tap on Spot me never opens the Report sheet: the row keeps its place and its height", async () => {
      await go(p, "partners");
      const id = await p.$eval("#cards .p-card:has([data-act=join]:not([disabled]))", (c) => c.dataset.id);
      const b = await p.locator(`${row(id)} [data-act=join]`).boundingBox();
      const report = await p.locator(`${row(id)} [data-act=report]`).boundingBox();
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(250);
      if (await p.isVisible("#confirmSheet[open]")) { await p.click("#confirmYes"); await p.waitForTimeout(250); }
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id).join()), "", "no sheet opened");
      const after = await p.locator(`${row(id)} [data-act=report]`).boundingBox();
      assert.ok(Math.abs(after.y - report.y) < 2, `Report moved ${after.y - report.y}px`);
    });
    await check("scan#109 a row's count never starts a line with a dot ('· 3 left' stays with the time)", async () => {
      const lefts = await p.$$eval("#cards .p-left", (xs) => xs.map((x) => x.textContent));
      assert.ok(lefts.length >= 3 && lefts.every((t) => /^(\d+ left|full)$/.test(t)), lefts.join(" | "));
      for (const w of [390, 320]) {
        await p.setViewportSize({ width: w, height: 700 }); await p.waitForTimeout(200);
        const bad = await p.$$eval("#cards .p-when", (ws) => ws.filter((el) => {
          const left = el.querySelector(".p-left"), dot = left && left.previousElementSibling;
          return !dot || dot.getBoundingClientRect().left - el.getBoundingClientRect().left < 4;
        }).length);
        assert.equal(bad, 0, `${w}: a dot starts a line`);
      }
      await p.setViewportSize({ width: 390, height: 664 });
    });
    await p.$eval(row("s1"), (el) => el.scrollIntoView({ block: "center" }));   // Maya's Locked in row and the rows around it
    await shot(p, "lk2c-390-partners-rows");
    await check("Need a spotter → (no gym yet: the picker) → Post it to the board opens a prefilled session", async () => {
      await go(p, "feed");
      await pickGym(p, "#myStatus [data-st=spot]", "", "Sample Barbell Club");
      assert.match(await text(p, "#statusPanel"), /Asking for a spotter at Sample Barbell Club · Demo City/);
      await p.click("[data-st-post]"); await p.waitForTimeout(500);
      const v = await p.evaluate(() => ({ open: document.querySelector("#postSheet").open, gym: document.querySelector("#pGymName").textContent }));
      assert.ok(v.open, "post sheet"); assert.equal(v.gym, "Sample Barbell Club · Demo City");
      // what the sheet holds, with and without an open session of your own, is checked in section 6
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(300);
    });
    await check("Log workout (header) opens the log sheet with 16px fields (no iOS zoom)", async () => {
      await p.click(".site-header .head-log"); await p.waitForTimeout(500);
      assert.ok(await p.evaluate(() => document.querySelector("#logSheet").open));
      const fs16 = await p.evaluate(() => getComputedStyle(document.querySelector("#logSheet input, #logSheet .field")).fontSize);
      assert.equal(fs16, "16px");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("feed: Show more adds five under the cards already there, from what's loaded, and fetches only the next page", async () => {
      await p.evaluate(async () => {   // count the feed calls from here on (same module the page uses)
        const { api } = await import(new URL("js/api.js", location.href).href);
        const real = api.feed; window.__feedCalls = [];
        api.feed = (...a) => { window.__feedCalls.push(JSON.parse(JSON.stringify(a))); return real.apply(api, a); };
      });
      await go(p, "partners"); await go(p, "feed");
      const calls = () => p.evaluate(() => window.__feedCalls.splice(0));
      const first = await calls();
      assert.equal(first.length, 1, "one fetch for the first page"); assert.equal(first[0][1].before, undefined);
      assert.equal(await count(p, "#feedList .w-mini"), 5);
      // spot one of the first five, so the count the user changed has to survive
      const spot = p.locator("#feedList .w-mini [data-wact=spot]:not([disabled])").first();
      const wid = await spot.evaluate((b) => b.closest("[data-wid]").dataset.wid);
      await spot.click(); await p.waitForTimeout(300);
      const spotted = await text(p, `#feedList [data-wid="${wid}"] [data-wact=spot]`);
      assert.match(spotted, /^Spotted\s*\d+$/);
      await p.evaluate(() => { window.__cards = [...document.querySelectorAll("#feedList .w-mini")]; });
      const more = async (n) => {
        await p.locator("[data-feed-more]").scrollIntoViewIfNeeded();
        const y = await p.evaluate(() => scrollY);
        await p.click("[data-feed-more]"); await p.waitForTimeout(250);
        assert.equal(await count(p, "#feedList .w-mini"), n);
        assert.equal(await p.evaluate(() => scrollY), y, "the page kept its place");
      };
      await more(10);
      assert.ok(await p.evaluate(() => window.__cards.every((c, i) => c.isConnected && document.querySelectorAll("#feedList .w-mini")[i] === c)), "the first five were drawn again");
      assert.equal(await text(p, `#feedList [data-wid="${wid}"] [data-wact=spot]`), spotted, "the spot is still there");
      await more(15); await more(20);
      assert.deepEqual(await calls(), [], "no fetch while the loaded page lasts");
      await more(25);
      const next = await calls();
      assert.equal(next.length, 1, "one fetch for the page after");
      assert.ok(next[0][1].before && next[0][1].before.at && next[0][1].before.id, "it asks for what comes after the last one loaded");
      assert.ok(await p.evaluate(() => window.__cards.every((c) => c.isConnected)), "the first cards are still the same");
      const ids = await p.$$eval("#feedList .w-mini", (a) => a.map((c) => c.dataset.wid));
      assert.equal(new Set(ids).size, ids.length, "a card shows twice");
      await noHScroll(p);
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
      await p.click("#rvAgain"); await p.waitForTimeout(700);   // G7 C22: "Train with {name} again?" opens their profile
      assert.match(await text(p, ".rv-summary"), /Partner reviews/);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      assert.equal(await count(p, "#reviewList .rv-person"), n - 1);
    });
    await check("bottom bar: only the open tab shows its label", async () => {
      await go(p, "partners");
      const w = await p.$$eval(".bn-expand .bn-label", (a) => a.map((l) => Math.round(l.getBoundingClientRect().width)));
      assert.equal(w.filter((x) => x > 0).length, 1, "label widths " + w);
    });
    await check("scan#55 feed link is created once; Replace asks first", async () => {
      await go(p, "sessions");
      assert.ok(await p.isVisible("#feedBox"), "the calendar feed box shows in the demo too");
      assert.equal(await text(p, "#feedBtn"), "Create my feed link");
      await p.locator("#feedBtn").scrollIntoViewIfNeeded(); await p.click("#feedBtn"); await p.waitForTimeout(300);
      assert.match(await text(p, "#feedNote"), /^Demo: no real link/);
      assert.equal(await text(p, "#feedBtn"), "Replace my feed link (the old one stops working)");
      assert.ok(await p.$eval("#feedBtn", (b) => b.scrollWidth <= b.clientWidth + 1), "the label fits inside its button (it wraps on small phones)");
      await shot(p, "phone-sessions-feed-link");
      await p.click("#feedBtn"); await p.waitForTimeout(300);
      assert.ok(await p.evaluate(() => document.querySelector("#confirmSheet").open), "Replace asks first");
      assert.match(await text(p, "#confirmBody"), /stops working/);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await p.reload(); await p.waitForTimeout(1100); await go(p, "sessions");
      assert.equal(await text(p, "#feedBtn"), "Replace my feed link (the old one stops working)", "after a reload it still knows there's a link");
      await noHScroll(p);
    });
    await check("scan#58 Test Days: no \"Anyone can report\" line", async () => {
      await go(p, "feed"); await p.click("#feedTabs [data-tab=boards]"); await p.waitForTimeout(400);
      assert.ok(!(await p.evaluate(() => document.body.textContent)).includes("Anyone can report"));
    });
    await check("scan#21 Women's/Men's boards: off until you choose, then you're listed", async () => {
      await p.click("#lbKind [data-kind=consistency]"); await p.waitForTimeout(300);
      await p.click("#lbFilter [data-sex=male]"); await p.waitForTimeout(400);
      assert.ok(!(await p.$$eval("#lbList .lb-row .who", (a) => a.map((b) => b.textContent))).includes("You"), "not listed before opting in");
      assert.match(await text(p, "#lbList .lb-note"), /Only members who chose to be on this board/);
      await shot(p, "phone-boards-men-note");
      await p.click("#lbList .lb-note [data-open-profile]"); await p.waitForTimeout(500);
      assert.equal(await p.isChecked("#prSexBoards"), false, "off by default");
      assert.equal(await text(p, "#prSexBoardsLabel"), "Show me on the Men's boards");
      await p.locator("#prSexBoards").scrollIntoViewIfNeeded();
      await shot(p, "phone-profile-sex-boards");
      await p.check("#prSexBoards"); await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(700);
      await go(p, "feed"); await p.click("#feedTabs [data-tab=boards]"); await p.waitForTimeout(300);
      await p.click("#lbKind [data-kind=consistency]"); await p.waitForTimeout(300);
      await p.click("#lbFilter [data-sex=male]"); await p.waitForTimeout(400);
      assert.ok((await p.$$eval("#lbList .lb-row .who", (a) => a.map((b) => b.textContent))).includes("You"), "listed once chosen");
      await p.click("#feedTabs [data-tab=feed]"); await p.waitForTimeout(300);
    });
    await check("scan#59 post: only the group that fits your profile, and the hint says what it shows", async () => {
      await go(p, "partners"); await p.click("#postBtn"); await p.waitForTimeout(500);
      const chips = await p.$$eval("#pOpenTo .chip", (a) => a.filter((c) => !c.hidden).map((c) => c.dataset.open));
      assert.deepEqual(chips, ["everyone", "men"], "a Men profile isn't offered Women only");
      await p.click("#pOpenTo [data-open=men]");
      assert.match(await text(p, "#pOpenToHint"), /Shows you're a man to everyone who sees the session/);
      await p.locator("#pOpenTo").scrollIntoViewIfNeeded();
      await shot(p, "phone-post-open-to");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("Slice 1b review: the demo keeps a moderator's hide, a started session, and the one-group rule", async () => {
      const out = await p.evaluate(async () => {
        const KEY = "spotme_demo_v1", before = localStorage.getItem(KEY);
        const { api } = await import(new URL("js/api.js", location.href).href);
        const err = async (f) => { try { await f(); return "ok"; } catch (e) { return e.reason || e.message; } };
        const db = () => JSON.parse(localStorage.getItem(KEY));
        const put = (f) => { const d = db(); f(d); localStorage.setItem(KEY, JSON.stringify(d)); };
        const r = {};
        // scan#75: hide by an actioned report, a re-report is refused, a stray report's Dismiss doesn't bring it back
        await api.demoModerator(true);
        const cid = db().comments[0].id, sid = db().sessions.find((x) => x.host.id !== "me").id;
        for (const [kind, id] of [["comment", cid], ["session", sid]]) {
          await api.report(kind, id, "Spam or fake", "");
          const rep = db().reports.find((x) => x.kind === kind && x.subject === id && x.status === "open");
          await api.modResolve(rep.id, { outcome: "actioned", hide: true });
          r[kind + "Again"] = await err(() => api.report(kind, id, "Spam or fake", ""));
          put((d) => d.reports.push({ id: "stray-" + kind, kind, subject: id, reason: "Spam or fake", text: "", at: new Date().toISOString(), reporter: "h2", count: 1, status: "open" }));
          await api.modResolve("stray-" + kind, { outcome: "dismissed" });
          r[kind + "Hidden"] = !!db()[kind === "comment" ? "comments" : "sessions"].find((x) => x.id === id).hidden;
        }
        // scan#7: a started session can't be deleted, and its results stay
        put((d) => { d.sessions.push({ id: "past-td", host: { ...d.me }, focus: "Test day", gym: "Forge", level: "intermediate", date: "2026-01-01", start_min: 600, tz: "UTC", starts_at: new Date(Date.now() - 864e5).toISOString(), partners_wanted: 4, partners: [] });
          d.results.push({ id: "past-res", session_id: "past-td", lifter_id: "me", event: "squat", value: 100, bodyweight_kg: 80, status: "confirmed" }); });
        r.removePast = await err(() => api.remove("past-td"));
        // LK2b review (scan#6 demo half): a started session can't be moved either, as live (lift_edit: started)
        r.editPast = await err(() => api.edit("past-td", { level: "intermediate", gym: "Forge", date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), start_min: 19 * 60, focus: "Test day", partners_wanted: 4, note: "" }));
        r.pastStill = db().sessions.find((x) => x.id === "past-td").date;
        r.resultKept = db().results.some((x) => x.id === "past-res");
        // scan#59: a Men-only host can't switch their profile away from Men
        put((d) => { d.sessions = d.sessions.filter((x) => x.id !== "past-td"); d.sessions.push({ id: "men-only", host: { ...d.me }, focus: "Legs", gym: "Forge", level: "intermediate", date: "2099-01-01", start_min: 600, tz: "UTC", open_to: "men", starts_at: new Date(Date.now() + 864e5).toISOString(), partners_wanted: 2, partners: [] }); });
        const me = (await api.board()).me;
        r.sexChange = await err(() => api.saveProfile({ stats: { ...(me.stats || {}), sex: "female" } }));
        r.sexKept = db().me.sex;
        localStorage.setItem(KEY, before);
        return r;
      });
      assert.equal(out.commentAgain, "That comment is gone."); assert.equal(out.sessionAgain, "That session is no longer on the board.");
      assert.equal(out.commentHidden, true, "Dismiss didn't undo the moderator's hide (comment)");
      assert.equal(out.sessionHidden, true, "Dismiss didn't undo the moderator's hide (session)");
      assert.equal(out.removePast, "It's already started. Say how it went in the review."); assert.equal(out.resultKept, true);
      assert.equal(out.editPast, "This session has already started, so it can't be changed."); assert.equal(out.pastStill, "2026-01-01");
      assert.equal(out.sexChange, "You're hosting a one-group session. Change it to Everyone first."); assert.equal(out.sexKept, "male");
    });
    await check("scan#55 the feed button is off while the link is being made (no second, dead link)", async () => {
      await go(p, "sessions");
      await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const real = api.calendarReset; window.__feedCalls = 0;
        api.calendarReset = (...a) => { window.__feedCalls++; return new Promise((res) => setTimeout(res, 500)).then(() => real.apply(api, a)); };
        window.__restoreFeed = () => { api.calendarReset = real; };
      });
      await p.locator("#feedBtn").scrollIntoViewIfNeeded(); await p.click("#feedBtn"); await p.waitForTimeout(300);
      await p.click("#confirmYes"); await p.waitForTimeout(100);
      assert.equal(await p.$eval("#feedBtn", (b) => b.disabled), true, "off during the call");
      await p.$eval("#feedBtn", (b) => b.click()); await p.waitForTimeout(800);
      assert.equal(await p.evaluate(() => window.__feedCalls), 1, "one call for two taps");
      assert.equal(await p.$eval("#feedBtn", (b) => b.disabled), false, "back on once it's done");
      await p.evaluate(() => window.__restoreFeed());
    });
    await check("phone signed-in flows: no console errors, no sideways scroll", async () => { await noHScroll(p); noErrors(p); });
    await p.context().close();
  }

  /* 4. time zones: a viewer in New York just after midnight (Tue 15 Dec 2026), a gym in Los Angeles where it's still Monday 9:20 PM */
  {
    const LA = "America/Los_Angeles";
    const p = await open(browser, "phone", "#partners", { timezoneId: "America/New_York", now: "2026-12-15T05:20:00Z" });
    // 40 minutes away (check-in, which takes Add to calendar's place, opens at 30): a last-minute post, so it's instant (a request session's last hour would leave it off the list)
    await editDemo(p, [["s1", { tz: LA, date: "2026-12-14", start_min: 22 * 60, instant: true }]]);
    const row = '#cards .p-card[data-id="s1"]';
    await check("time zones: a Partners row for a gym in another zone shows the gym's time and names the zone", async () => {
      assert.equal(await text(p, `${row} .p-when time`), "Today 10:00 PM PST");
      assert.equal(await p.getAttribute(`${row} .p-when time`, "datetime"), "2026-12-15T06:00:00.000Z");
      assert.equal(await text(p, '#cards .p-card[data-id="s3"] .p-when time'), "Tomorrow 5:30 PM", "a gym on the viewer's own clock gets no zone");
      await noHScroll(p);
      await shot(p, "phone-partners-other-zone");
    });
    await check("time zones: the time picker's Today is today at the gym, like the row says", async () => {
      await p.selectOption("#whenPick", "today"); assert.equal(await count(p, row), 1, "Today");
      await p.selectOption("#whenPick", "tonight"); assert.equal(await count(p, row), 1, "Tonight");
      await p.selectOption("#whenPick", "tomorrow"); assert.equal(await count(p, row), 0, "Tomorrow");
      await p.selectOption("#whenPick", "any");
    });
    await check("time zones: the open-today card leaves the hours out when the gyms' clocks disagree, names the zone when they agree", async () => {
      await go(p, "feed");
      assert.match(await text(p, "#tonightHead"), /2 lifters open today/);
      assert.doesNotMatch(await text(p, "#tonightSub"), /\d (AM|PM)/);
      await p.evaluate(() => { location.hash = "#partners"; }); await editDemo(p, [["s2", { tz: LA, date: "2026-12-14", start_min: 22 * 60 + 30, instant: true }]]); await go(p, "feed");
      assert.match(await text(p, "#tonightSub"), /10–10:30 PM PST$/);
    });
    await signIn(p); await dropLeo(p);
    await check("time zones: the joined session card and the calendar sheet say the gym's time; the calendar link is the real moment", async () => {
      await go(p, "partners");
      await p.locator(`${row} [data-act=join]`).click(); await p.waitForTimeout(500);
      await go(p, "sessions");
      assert.equal(await text(p, '#lockedList .lk-card[data-id="s1"] .lk-when'), "Today 10:00 PM PST");
      // LK4 review: in its soon phase the note's check-in time is on the gym's clock too, and names the zone (not 12:30 AM, the viewer's)
      assert.equal(await p.getAttribute('#lockedList .lk-card[data-id="s1"]', "data-phase"), "soon");
      assert.equal(await text(p, '#lockedList .lk-card[data-id="s1"] .lk-note'), "Check-in opens 9:30 PM PST");
      const early = await p.evaluate(async () => { const { api } = await import(new URL("js/api.js", location.href).href); try { await api.checkin("s1"); return ""; } catch (e) { return e.message; } });
      assert.equal(early, "Check-in opens at 9:30 PM.", "the same time as the server's own sentence");
      await p.locator('#lockedList .lk-card[data-id="s1"] [data-act=cal]').click(); await p.waitForTimeout(400);
      assert.match(await text(p, "#calWhat"), /· Today 10:00 PM PST ·/);
      assert.match(await p.getAttribute("#calGoogle", "href"), /dates=20261215T060000Z\/20261215T073000Z/);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("time zones: Test Days and partners to review carry the gym's zone too", async () => {
      await editDemo(p, [["td-went", { tz: LA }], ["s1", { host: "me", partners: [] }]]);
      await go(p, "sessions");
      assert.equal(await text(p, '#testDays [data-td="td-went"] .s-top .small'), "Sat, Dec 12 · 10:00 AM PST");
      assert.match(await text(p, '#reviewList [data-sid="td-went"] .rv-sess'), /Sat, Dec 12 · 10:00 AM PST · Sample Barbell Club · Demo City/);
    });
    await check("time zones: editing a session picks its day and time on the gym's clock", async () => {
      await p.locator('#mineCards .s-card[data-id="s1"] [data-act=edit]').click(); await p.waitForTimeout(400);
      assert.match(await text(p, "#postIntro"), /gym's clock \(PST\)/);
      const days = await p.$$eval("#pDays [data-day]", (a) => a.map((x) => [x.dataset.day, x.getAttribute("aria-checked"), x.textContent]));
      assert.deepEqual(days[0], ["2026-12-14", "true", "TodayDec 14"], "the strip starts on the gym's today");
      const times = await p.$$eval("#pTime option", (a) => a.map((x) => Number(x.value)));
      assert.equal(times[0], 21 * 60 + 45, "times that have passed at the gym are gone"); assert.equal(await p.inputValue("#pTime"), String(22 * 60));
      await p.selectOption("#pTime", String(22 * 60 + 15)); await p.click("#postSubmit"); await p.waitForTimeout(600);
      assert.equal(await text(p, '#mineCards .s-card[data-id="s1"] .s-when'), "Today 10:15 PM PST");
      assert.equal(await p.getAttribute('#mineCards .s-card[data-id="s1"] .s-when time', "datetime"), "2026-12-15T06:15:00.000Z");
    });
    await check("time zones: no console errors, no sideways scroll", async () => { await noHScroll(p); noErrors(p); });
    await p.context().close();
  }

  /* 5. the demo at night: opened at 00:30 (Fri 18 Dec 2026, Los Angeles), the samples still sit at gym hours */
  {
    const p = await open(browser, "phone", "#partners", { timezoneId: "America/Los_Angeles", now: "2026-12-18T08:30:00Z" });
    const rows = async () => { while (await p.isVisible("[data-more-cards]")) await p.click("[data-more-cards]"); return p.$$eval("#cards .p-when time", (a) => a.map((x) => x.textContent.replace(/\s+/g, " ").trim())); };
    await check("demo at 00:30: every sample session is at a gym hour, with something on today", async () => {
      const labels = await rows();
      assert.equal(labels.length, 7, "one board session per sample host (KNOWN #17)");
      for (const l of labels) assert.ok(clockMin(l) >= 5 * 60 + 30 && clockMin(l) <= 21 * 60 + 30, "odd hour: " + l);
      assert.deepEqual(labels.slice(0, 3), ["Today 7:00 AM", "Today 6:00 PM", "Tomorrow 5:30 PM"]);
      assert.ok(labels.includes("Sun, Dec 20 · 9:30 AM") && labels.includes("Sat, Dec 26 · 10:00 AM"), "weekend mornings are late mornings: " + labels);
      await p.evaluate(() => scrollTo(0, 0)); await shot(p, "phone-partners-at-night");
      await go(p, "feed"); assert.match(await text(p, "#tonightHead"), /2 lifters open today/); assert.match(await text(p, "#tonightSub"), /7 AM–6 PM$/);
    });
    await check("demo at 00:30: a store from the older version keeps its data and loses the 2 AM sample", async () => {
      await p.evaluate(() => { location.hash = "#partners"; });
      await editDemo(p, [["s1", { date: "2026-12-18", start_min: 120 }], ["s5", { date: "2026-12-21", start_min: 12 * 60 + 15 }]], { old: true });
      const labels = await rows();
      assert.equal(labels.length, 7, "nothing wiped"); assert.ok(!labels.some((l) => /2:00 AM/.test(l)), "still 2 AM: " + labels);
      assert.ok(labels.includes("Today 6:00 PM") && labels.includes("Mon, Dec 21 · 12:15 PM"), "only the odd hour moves: " + labels);
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).seedV), 2);
    });
    await check("demo at 00:30: the Test Days you've been to started at gym hours and can be reviewed", async () => {
      await signIn(p); await go(p, "sessions");
      const tds = await p.$$eval("#testDays .s-top .small", (a) => a.map((x) => x.textContent.trim()));
      assert.deepEqual(tds, ["Wed, Dec 16 · 6:00 PM", "Tue, Dec 15 · 6:00 PM"], "weekday evenings");
      assert.ok(await count(p, "#reviewList .rv-person") >= 4, "people to review");
      assert.ok(await count(p, "#testDays [data-tdform]") === 1, "the one you hosted takes results");
    });
    await check("demo at 00:30: no console errors", async () => noErrors(p));
    await p.context().close();
  }

  /* 6. Need a spotter → "Post it to the board" (Mon 14 Dec 2026, 12:07 PM in Los Angeles): a new session when you have none;
        with one open already, the sheet says so and offers to turn it into the ask. Nothing changes until you tap, then save. */
  {
    const p = await open(browser, "phone", "", { timezoneId: "America/Los_Angeles", now: "2026-12-14T20:07:00Z" });
    await signIn(p);
    const GYM = "Sample Barbell Club · Demo City", NOTE = "Need a spotter now.", SOON = String(12 * 60 + 30);   // the first quarter hour at least 10 minutes away
    const postIt = async () => {
      await go(p, "feed"); await p.click("#myStatus [data-st=spot]"); await p.waitForTimeout(400);
      if (await p.evaluate(() => document.querySelector("#gymSheet").open)) { await p.locator("#gpList [role=option]", { hasText: "Sample Barbell Club" }).first().click(); await p.waitForTimeout(400); }
      await p.click("[data-st-post]"); await p.waitForTimeout(500);
    };
    const form = () => p.evaluate(() => ({
      open: document.querySelector("#postSheet").open, title: document.querySelector("#postTitle").textContent, gym: document.querySelector("#pGymName").textContent,
      day: document.querySelector("#pDays [aria-checked=true]")?.dataset.day, time: document.querySelector("#pTime").value, note: document.querySelector("#pNote").value,
    }));
    const mine = async () => { await go(p, "sessions"); return p.$$eval("#mineCards .s-card.is-mine", (a) => a.map((c) => [".s-when", ".s-gym", ".s-note"].map((s) => c.querySelector(s)?.textContent.trim() || "").join(" | "))); };
    await check("spotter, no open session: Post it to the board opens a new session for now at your gym, and posts it", async () => {
      await postIt();
      assert.deepEqual(await form(), { open: true, title: "Post a session", gym: GYM, day: "2026-12-14", time: SOON, note: NOTE });
      assert.equal(await p.isVisible("#postAsk"), false, "nothing to offer without an open session");
      await p.click('#pFocus [data-focus="Push"]'); await p.click("#postSubmit"); await p.waitForTimeout(600);
      assert.deepEqual(await mine(), [`Today 12:30 PM | ${GYM} | ${NOTE}`]);
    });
    await check("spotter, open session: the sheet says you have one (when, where) and changes nothing by itself; Keep it as it is leaves it", async () => {
      const id = await p.evaluate((note) => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); return db.sessions.find((s) => s.host.id === db.me.id && s.note === note).id; }, NOTE);
      await editDemo(p, [[id, { date: "2026-12-15", start_min: 17 * 60 + 30, gym: "Forge Barbell Club", note: "Heavy singles" }]]);
      await postIt();
      const was = { open: true, title: "Edit your session", gym: "Forge Barbell Club", day: "2026-12-15", time: String(17 * 60 + 30), note: "Heavy singles" };
      assert.deepEqual(await form(), was, "the open session, untouched");
      assert.match(await text(p, "#postAsk"), /You already have an open session.*Tomorrow 5:30 PM · Forge Barbell Club/);
      const h = await p.$$eval("#postAsk button", (a) => a.map((b) => Math.round(b.getBoundingClientRect().height)));
      assert.ok(h.length === 2 && h.every((x) => x >= 44), "two choices, 44px each: " + h);
      await shot(p, "phone-spotter-open-session");
      await p.click("#postAsk [data-ask=keep]"); await p.waitForTimeout(400);
      assert.equal((await form()).open, false, "the sheet closes");
      assert.deepEqual(await mine(), ["Tomorrow 5:30 PM | Forge Barbell Club | Heavy singles"]);
    });
    await check("spotter, open session: Make it my spotter ask lists the changes, Undo takes them back, and only Save changes the session", async () => {
      await postIt(); await p.click("#postAsk [data-ask=swap]"); await p.waitForTimeout(200);
      assert.deepEqual(await form(), { open: true, title: "Edit your session", gym: GYM, day: "2026-12-14", time: SOON, note: NOTE });
      const box = await text(p, "#postAsk");
      assert.match(box, /not saved/i); assert.match(box, /Today 12:30 PM.*Tomorrow 5:30 PM/); assert.match(box, /Sample Barbell Club · Demo City.*Forge Barbell Club/); assert.match(box, /Need a spotter now\..*Heavy singles/);
      await shot(p, "phone-spotter-ask-changes");
      await p.click("#postAsk [data-ask=undo]");
      assert.deepEqual(await form(), { open: true, title: "Edit your session", gym: "Forge Barbell Club", day: "2026-12-15", time: String(17 * 60 + 30), note: "Heavy singles" });
      await p.click("#postAsk [data-ask=swap]");
      assert.equal(await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); return db.sessions.filter((s) => s.host.id === db.me.id && s.note === "Heavy singles").length; }), 1, "nothing is saved before Save changes");
      await p.click("#postSubmit"); await p.waitForTimeout(600);
      assert.deepEqual(await mine(), [`Today 12:30 PM | ${GYM} | ${NOTE}`], "one session, now the ask");
    });
    await check("spotter flows: no console errors, no sideways scroll", async () => { await noHScroll(p); noErrors(p); });
    await p.context().close();
  }

  /* 7. slow data: skeleton rows shaped like what's coming, then the real ones; still under reduced motion; none when data is instant.
     api.js is served with every method behind a delay (sessionStorage e2eSlow, ms), so the demo backend acts like a slow network. */
  {
    const ctx = await browser.newContext({ ...sizes.small, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      self.__slow = Number(sessionStorage.getItem("e2eSlow")) || 0; self.__sawSkel = false;
      new MutationObserver(() => { if (document.querySelector(".skel")) self.__sawSkel = true; }).observe(document, { childList: true, subtree: true });
    });
    await ctx.route("**/js/api.js", async (route) => {
      const r = await route.fetch();
      await route.fulfill({ response: r, body: (await r.text()) + "\n;for (const k of Object.keys(api)) { const f = api[k]; if (typeof f === \"function\") api[k] = async (...a) => { self.__pending = (self.__pending || 0) + 1; try { if (self.__slow) await new Promise((ok) => setTimeout(ok, self.__slow)); return await f.apply(api, a); } finally { self.__pending--; } }; }\n" });
    });
    const p = await ctx.newPage();
    p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.goto(URL + "/#feed"); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
    const slow = async (ms, hash) => { await p.evaluate((ms) => sessionStorage.setItem("e2eSlow", String(ms)), ms); await p.goto(URL + "/" + hash); await p.reload(); };
    const state = (list) => p.evaluate((list) => {
      const el = document.querySelector(list), sk = el.querySelectorAll(":scope > .skel");
      return { busy: el.getAttribute("aria-busy"), skel: sk.length, h: sk[0] ? Math.round(sk[0].getBoundingClientRect().height) : 0, sr: el.querySelector(":scope > .sr-only")?.textContent || "",
        anim: sk[0] ? getComputedStyle(sk[0].querySelector(".skel-bar"), "::after").animationName : "" };
    }, list);
    await check("skeletons: instant (demo) data never shows one", async () => {
      await slow(0, "#feed"); await p.waitForSelector("#feedList .w-mini"); await go(p, "partners"); await p.waitForSelector("#cards .p-card");
      assert.equal(await p.evaluate(() => self.__sawSkel), false);
    });
    for (const [what, hash, list, row, shape] of [["feed", "#feed", "#feedList", ".w-mini", "feed"], ["partners", "#partners", "#cards", ".p-card", "partner"]]) {
      await check(`skeletons: a slow ${what} shows rows shaped like its cards (busy, "Loading" for screen readers), then the cards in their place`, async () => {
        await slow(1500, hash); await p.waitForTimeout(900);
        const s = await state(list);
        assert.ok(s.skel >= 2, `skeleton rows: ${s.skel}`); assert.equal(s.busy, "true"); assert.equal(s.sr, "Loading");
        assert.equal(await p.locator(`${list} > .skel-${shape}`).count(), s.skel);
        assert.equal(s.anim, "skel-sweep", "the shimmer runs");
        const settled = () => p.waitForFunction(([list, row]) => !self.__pending && document.querySelector(`${list} ${row}`), [list, row], { timeout: 8000 });
        await settled(); await p.waitForTimeout(400); await settled();   // every call answered (the board's own refresh of the feed too)
        const after = await state(list), h = await p.$eval(`${list} ${row}`, (c) => Math.round(c.getBoundingClientRect().height));
        assert.deepEqual([after.skel, after.busy, after.sr], [0, null, ""], "the skeleton is gone " + JSON.stringify(after));
        assert.ok(Math.abs(h - s.h) <= h * 0.35, `a ${s.h}px skeleton row became a ${h}px card`);
        await noHScroll(p);
      });
    }
    await check("skeletons: with reduced motion the shimmer is off", async () => {
      await p.emulateMedia({ reducedMotion: "reduce" });
      await slow(1500, "#feed"); await p.waitForTimeout(900);
      const s = await state("#feedList");
      assert.ok(s.skel >= 2); assert.equal(s.anim, "none");
      await p.waitForSelector("#feedList .w-mini", { timeout: 4000 });
      await p.evaluate(() => sessionStorage.removeItem("e2eSlow"));
    });
    await check("skeletons: no console errors", async () => noErrors(p));
    await ctx.close();
  }

  /* 7c. live feed paging: the server can send back an empty page with a cursor (every row it scanned was private or a banned
     member's). The page carries on from that cursor a few times at most, then settles: cards or an honest empty state.
     answer(depth): the reply to a call that carries cur(depth) (the first page: depth 0). The page draws the feed twice
     while it boots, so the checks look at the calls of the last load (from its last first-page call). */
  {
    const mk = (i) => ({ id: `w-${i}`, author: { id: "u-a", name: "Avery K.", level: "intermediate" }, title: `Workout ${i}`, done_on: "2026-12-01",
      created_at: "2026-12-01T10:00:00Z", prs: [], lifts: [], cardio: [], spots: 0, comments: 0, mine: false, spotted: false, visibility: "everyone" });
    const cur = (n) => ({ at: `2026-11-${String(28 - n).padStart(2, "0")}T00:00:00Z`, id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` });
    const run = (name, answer, then) => check(`live feed: ${name}`, async () => {
      const calls = [];
      const reply = (path, body) => (path.endsWith("/spotme-train") && body.action === "feed"
        ? (calls.push(body.before || null), answer(body.before ? Number(body.before.id.slice(-12)) : 0)) : null);
      const p = await openLive(browser, "phone", "#feed", { reply });
      await p.waitForTimeout(800);
      assert.ok(calls.length <= 10, `${calls.length} feed calls`);
      assert.equal(await p.getAttribute("#feedList", "aria-busy"), null, "the skeleton is gone");
      assert.equal(await count(p, "#feedList .skel-feed"), 0);
      await then(p, calls, () => calls.slice(calls.lastIndexOf(null))); noErrors(p); await p.context().close();
    });
    await run("an empty first page with a cursor asks for the next page from that cursor, then shows it",
      (d) => (d === 0 ? { workouts: [], next: cur(1) } : { workouts: [1, 2, 3].map(mk), next: null }),
      async (p, _all, last) => {
        assert.deepEqual(last(), [null, cur(1)], "the second call carries the cursor");
        assert.equal(await count(p, "#feedList .w-mini"), 3);
      });
    await run("pages that keep coming back empty stop after four, with a way to look further back",
      (d) => ({ workouts: [], next: cur(d + 1) }),
      async (p, calls, last) => {
        assert.deepEqual(last(), [null, cur(1), cur(2), cur(3)], "each call moves on from the last cursor, four at most");
        assert.equal(await count(p, "#feedList .w-mini"), 0);
        assert.equal(await count(p, "#feedList .empty [data-feed-more]"), 1);
        const before = calls.length;
        await p.click("#feedList [data-feed-more]"); await p.waitForTimeout(400);
        assert.deepEqual(calls.slice(before), [cur(4)], "one more call per tap, from where it stopped");
        assert.equal(await count(p, "#feedList .empty [data-feed-more]"), 1, "still nothing: the empty state stays, with the button");
      });
    await run("a cursor that doesn't move stops at once",
      () => ({ workouts: [], next: cur(1) }),
      async (_p, _all, last) => assert.deepEqual(last(), [null, cur(1)]));
    await run("a tap on Look further back that finds workouts shows them in place of the empty state",
      (d) => (d < 4 ? { workouts: [], next: cur(d + 1) } : { workouts: [1, 2].map(mk), next: null }),
      async (p) => {
        await p.click("#feedList [data-feed-more]"); await p.waitForTimeout(400);
        assert.equal(await count(p, "#feedList .w-mini"), 2); assert.equal(await count(p, "#feedList .empty"), 0);
        assert.equal(await count(p, "#feedList [data-feed-more]"), 0);
      });
  }

  /* 8. presence (LK1b): who's online comes from the server's pulse, never from the page. Signed out you see counts only;
     signed in you show nothing until you pick a status; a place shows only to people who share it (SPEC 5.1, 5.2). */
  {
    const CLAIM = /can see you|sees it|others? here now/i;
    const pulseOf = (people, me) => ({ now: new Date().toISOString(), code: "ok", me, people, counts: { online: people.length, gym: people.filter((x) => x.status === "gym").length, spot: people.filter((x) => x.status === "spot").length }, inbox: null });
    for (const size of ["phone", "desktop"]) {
      const reply = (path, body) => (body.action === "pulse" ? { ...pulseOf([], null), counts: { online: 2, gym: 0, spot: 1 } } : null);
      const p = await openLive(browser, size, "#feed", { reply });
      await check(`${size}, live signed out: the note gives the server's counts, nobody is listed, and a status tap asks to sign in`, async () => {
        assert.equal(await text(p, "#onlineNote"), "3 online · 1 needs a spotter. Sign in to see who.");
        assert.equal(await count(p, "#onlineList .on-person"), 0);
        await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(300);
        assert.ok(await p.evaluate(() => document.querySelector("#signinSheet").open), "sign-in opens");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        const all = await p.evaluate(() => document.body.innerText);
        assert.doesNotMatch(all, CLAIM);
        await noHScroll(p);
      });
      await check(`${size}, live signed out: no console errors`, async () => noErrors(p));
      await p.context().close();
    }
    {
      // live, signed in: what the server answers is what shows; a real person carries no Sample label
      const pulses = [];
      let mine = { status: "hidden", gym: "", gym_id: null, until: null, hidden: true, picked: false };
      const kai = { id: "u-kai", name: "Kai T.", level: "advanced", status: "online", gym: "", until: null };
      const me = { id: "m1", name: "Jane D.", level: "intermediate", stats: {} };
      const reply = (path, body) => path.endsWith("/auth/v1/otp") ? {}
        : path.endsWith("/auth/v1/verify") ? { access_token: "a", refresh_token: "r", expires_in: 3600 }
        : body.action === "board" ? { sessions: [], me: pulses.signed ? me : null }
        : body.action === "pulse" ? (pulses.push(body), body.set === "online" && (mine = { ...mine, status: "online", hidden: false, picked: true }), pulseOf(pulses.signed ? [kai] : [], pulses.signed ? mine : null))
        : pulses.signed ? MEMBER_EMPTY[body.action] || null : null;
      const p = await openLive(browser, "phone", "#feed", { reply });
      await check("live signed in: a real person shows without a Sample label, the first pulse carries the time zone, Online says members can see you", async () => {
        await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
        await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        pulses.signed = true;
        await p.fill("#sCode", "123456"); await p.click("#signinSubmit"); await p.waitForTimeout(1200);
        await p.evaluate(() => document.querySelector("#signinSheet").open && document.querySelector("#signinSheet").close());
        await go(p, "feed"); await p.waitForTimeout(400);
        const person = p.locator("#onlineList .on-person", { hasText: "Kai T." });
        assert.equal(await person.count(), 1, "Kai shows");
        assert.equal(await person.locator(".on-sample").count(), 0, "a real person isn't labelled Sample");
        assert.ok(pulses.some((b) => typeof b.tz === "string" && b.tz), "a pulse carried tz");
        assert.match(await text(p, "#onlineNote"), /You're hidden until you pick a status below\./);
        await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(400);
        assert.equal(pulses.at(-1).set, "online");
        assert.match(await text(p, "#statusPanel"), /Members who are signed in can see you're online\./);
        assert.equal(await text(p, "#myStatus [aria-pressed=true]"), "Online");
      });
      await check("live signed in presence: no console errors", async () => noErrors(p));
      await p.context().close();
    }
    {
      // LK2b, live: Spot me on a request session sends the start time the page showed (seen), and the toast says it's a
      // request the host locks in, not "You're in"
      const joins = [];
      const t = new Date(Date.now() + 2 * 864e5), date = t.toISOString().slice(0, 10);
      const s0 = { id: "s-req", host: { id: "h-rae", name: "Rae T.", level: "intermediate", shows_up: false }, level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "tx:iron works",
        date, start_min: 18 * 60, tz: "UTC", starts_at: new Date(date + "T18:00:00Z").toISOString(), focus: "Legs", partners_wanted: 1, partners: [], note: "", open_to: "everyone",
        mine: false, joined: false, instant: false, private: false, spots_left: 1, closes_at: new Date(date + "T17:00:00Z").toISOString(), my: null, my_why: null, can_again: true, requests: 0, match: null };
      let signed = false;
      const me = { id: "m1", name: "Jane D.", level: "intermediate", stats: {} };
      const reply = (path, body) => path.endsWith("/auth/v1/otp") ? {}
        : path.endsWith("/auth/v1/verify") ? (signed = true, { access_token: "a", refresh_token: "r", expires_in: 3600 })
        : body.action === "board" ? { sessions: [joins.length ? { ...s0, my: "requested" } : s0], me: signed ? me : null, typed: [] }
        : body.action === "join" ? (joins.push(body), { session: { ...s0, my: "requested" }, status: "requested" })
        : signed ? MEMBER_EMPTY[body.action] || null : null;
      const p = await openLive(browser, "phone", "#partners", { reply });
      await check("LK2b live: Spot me on a request session sends seen and says the host has until an hour before to lock you in", async () => {
        await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
        await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        await p.fill("#sCode", "123456"); await p.click("#signinSubmit"); await p.waitForTimeout(1200);
        await p.evaluate(() => document.querySelector("#signinSheet").open && document.querySelector("#signinSheet").close());
        await go(p, "partners"); await p.waitForTimeout(500);
        await p.click("#cards [data-id=s-req] [data-act=join]"); await p.waitForTimeout(600);
        assert.equal(joins.length, 1, "one join sent");
        assert.equal(joins[0].seen, s0.starts_at, "the start time the row showed");
        assert.equal(await text(p, "#toast"), "Request sent. Rae T. has until 5:00 PM to lock you in.");
        await shot(p, "phone-partners-request-sent");
        await noHScroll(p); noErrors(p);
      });
      await p.context().close();
    }
    {
      // LK2d, live: Sessions reads the server's inbox (action sessions), the badge follows the pulse's counts, Lock in sends
      // lock { id, lifter }, and Recently is read (seen) two seconds after the view is on screen
      const calls = [];
      const t = new Date(Date.now() + 2 * 864e5), date = t.toISOString().slice(0, 10);
      const mine = { id: "s-mine", host: { id: "m1", name: "Jane D.", level: "intermediate" }, level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "tx:iron works",
        date, start_min: 18 * 60, tz: "UTC", starts_at: new Date(date + "T18:00:00Z").toISOString(), focus: "Legs", partners_wanted: 1, partners: [], note: "", open_to: "everyone",
        mine: true, joined: false, instant: false, private: false, spots_left: 1, closes_at: new Date(date + "T17:00:00Z").toISOString(), my: null, requests: 1 };
      let signed = false, locked = false, seen = false;
      const me = { id: "m1", name: "Jane D.", level: "intermediate", stats: {} };
      const from = { id: "m2", name: "Kai <b>R.</b>", level: "beginner", shows_up: false };
      const inbox = () => ({ now: new Date().toISOString(), todo: locked ? 0 : 1, news: seen ? 0 : 1,
        answer: locked ? [] : [{ type: "request", session: mine, from, requested_at: new Date().toISOString(), closes_at: mine.closes_at, rivals: 0 }],
        locked: locked ? [{ session: { ...mine, partners: [from] }, role: "host", people: [{ ...from, here: false, late: null }], me_here: false, me_late: null, late_left: 3, opens_at: mine.starts_at, closes_at: mine.starts_at }] : [],
        waiting: [], hosting: locked ? null : mine, recent: [{ id: "n1", kind: "joined", at: new Date(Date.now() - 12 * 60000).toISOString(), read: seen, session_id: "s-mine", actor: from, line: "Kai R. joined your Legs session." }], last: null });
      const reply = (path, body) => {
        if (path.endsWith("/auth/v1/otp")) return {};
        if (path.endsWith("/auth/v1/verify")) return (signed = true, { access_token: "a", refresh_token: "r", expires_in: 3600 });
        if (body.action) calls.push(body);
        if (body.action === "board") return { sessions: signed ? [mine] : [], me: signed ? me : null, typed: [] };
        if (body.action === "pulse") return { ...LIVE_EMPTY.pulse, now: new Date().toISOString(), inbox: signed ? { todo: locked ? 0 : 1, news: seen ? 0 : 1 } : null };
        if (body.action === "sessions") return inbox();
        if (body.action === "lock") return (locked = true, { session: { ...mine, partners: [from] }, closed: 0 });
        if (body.action === "seen") return (seen = true, { ok: true });
        return signed ? MEMBER_EMPTY[body.action] || null : null;
      };
      const p = await openLive(browser, "phone", "#feed", { reply });
      await check("LK2d live: the tab shows the pulse's count; Sessions draws the server's inbox (escaped); Lock in sends lock {id, lifter}; seen after 2 s", async () => {
        await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
        await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        await p.fill("#sCode", "123456"); await p.click("#signinSubmit"); await p.waitForTimeout(1200);
        await p.evaluate(() => document.querySelector("#signinSheet").open && document.querySelector("#signinSheet").close());
        await go(p, "feed"); await p.waitForTimeout(600);
        assert.equal(await text(p, ".bottom-nav [data-todo-count]"), "1");
        await go(p, "sessions"); await p.waitForTimeout(300);
        assert.ok(calls.some((c) => c.action === "sessions"), "the inbox was read");
        assert.equal(await text(p, "#answerList .rq-who .who"), "Kai <b>R.</b>", "a member's name is text, never markup");
        assert.equal(await text(p, "#recentList .nw-line"), "Kai R. joined your Legs session. (new)");
        assert.match(await text(p, "#recentList .nw-at"), /^1[12] min ago$/, await text(p, "#recentList"));
        await p.waitForTimeout(2300);
        assert.ok(calls.some((c) => c.action === "seen"), "seen sent two seconds after Sessions opened");
        await p.click("#answerList [data-act=lock]"); await p.waitForTimeout(800);
        const lk = calls.find((c) => c.action === "lock");
        assert.deepEqual({ id: lk.id, lifter: lk.lifter }, { id: "s-mine", lifter: "m2" });
        assert.equal(await count(p, '#lockedList .lk-card[data-id="s-mine"][data-role=host]'), 1);
        assert.equal(await p.isVisible(".bottom-nav [data-todo-count]"), false, "nothing left to answer, nothing unread");
        await noHScroll(p); noErrors(p);
      });
      await p.context().close();
    }
    {
      // live: answers land out of order. A heartbeat leaves, the network holds its answer 2 s, the member taps Online and
      // gets the answer at once; the late heartbeat answer (computed before the tap) must not draw them hidden again
      let mine = { status: "hidden", gym: "", gym_id: null, until: null, hidden: true, picked: false }, signed = false, hold = false;
      const me = { id: "m1", name: "Jane D.", level: "intermediate", stats: {} };
      const reply = async (path, body) => {
        if (path.endsWith("/auth/v1/otp")) return {};
        if (path.endsWith("/auth/v1/verify")) return { access_token: "a", refresh_token: "r", expires_in: 3600 };
        if (body.action === "board") return { sessions: [], me: signed ? me : null };
        if (body.action === "pulse") {
          if (body.set === "online") mine = { ...mine, status: "online", hidden: false, picked: true };
          if (body.set === "hidden") mine = { ...mine, status: "hidden", hidden: true, picked: true };
          const snap = pulseOf([], signed ? { ...mine } : null);   // the server answers now...
          if (!body.set && hold) { hold = false; await new Promise((r) => setTimeout(r, 2000)); }   // ...the network is slow
          return snap;
        }
        return signed ? MEMBER_EMPTY[body.action] || null : null;
      };
      const p = await openLive(browser, "phone", "#feed", { reply });
      await check("LK1b review: a late heartbeat answer never overwrites the status the member just tapped (Online, then Hide me)", async () => {
        await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
        await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        signed = true;
        await p.fill("#sCode", "123456"); await p.click("#signinSubmit"); await p.waitForTimeout(1200);
        await p.evaluate(() => document.querySelector("#signinSheet").open && document.querySelector("#signinSheet").close());
        await go(p, "feed"); await p.waitForTimeout(400);
        assert.match(await text(p, "#onlineNote"), /You're hidden until you pick a status below\./);
        hold = true;
        await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));   // the page comes back: a heartbeat
        await p.waitForTimeout(150);
        await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(500);
        assert.match(await text(p, "#statusPanel"), /Members who are signed in can see you're online\./);
        await p.waitForTimeout(2200);   // the held answer lands
        // (read at once: a waiting locator would sit until the next 30 s poll put it right)
        assert.equal(await p.evaluate(() => document.querySelector("#myStatus [aria-pressed=true]")?.textContent || ""), "Online", "still Online after the late answer");
        assert.match(await text(p, "#statusPanel"), /Members who are signed in can see you're online\./);
        assert.doesNotMatch(await text(p, "#onlineNote"), /hidden until you pick/);
        // the other way round: a heartbeat computed while Online lands after Hide me
        hold = true;
        await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        await p.waitForTimeout(150);
        await p.click("[data-st-hide]"); await p.waitForTimeout(500);
        assert.match(await text(p, "#statusPanel"), /You're hidden\. Nobody can see you\./);
        await p.waitForTimeout(2200);
        assert.match(await text(p, "#statusPanel"), /You're hidden\. Nobody can see you\./, "still hidden after the late answer");
        assert.equal(await count(p, "#myStatus [aria-pressed=true]"), 0);
      });
      await check("live out-of-order answers: no console errors", async () => noErrors(p));
      await p.context().close();
    }
    {
      const p = await open(browser, "phone", "#feed");
      await signIn(p); await go(p, "feed");
      await check("LS e2e#26: signed in, you're hidden until you pick; Online then lists you first", async () => {
        assert.equal(await count(p, "#onlineList .is-you"), 0, "not listed yet");
        assert.equal(await count(p, "#myStatus [aria-pressed=true]"), 0, "nothing picked");
        assert.match(await text(p, "#onlineNote"), /You're hidden until you pick a status below\./);
        await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(400);
        assert.equal(await count(p, "#onlineList li:first-child .is-you"), 1, "you're first");
        assert.match(await text(p, "#statusPanel"), /only you can see it/);
      });
      await check("LS e2e#17 (signed in): every status changes the panel; Need a spotter counts down; Hide me hides you; every sample chip says Sample", async () => {
        const people = await p.$$eval("#onlineList .on-person:not(.is-you)", (els) => els.map((e) => e.querySelector(".on-sample")?.textContent.trim() || ""));
        assert.ok(people.length >= 1, "sample people show");
        assert.deepEqual(people, people.map(() => "Sample"));
        await pickGym(p, "#myStatus [data-st=gym]", "", "Sample Fitness");
        assert.match(await text(p, "#statusPanel"), /At Sample Fitness · Demo City · shows for 90 min, then turns off\./);
        await shot(p, "phone-demo-status-gym");
        await p.click("#myStatus [data-st=spot]"); await p.waitForTimeout(400);
        assert.match(await text(p, "#statusPanel"), /Asking for a spotter at Sample Fitness · Demo City 45 min left/);
        const dev = p.locator("#onlineList .on-person", { hasText: "Dev" }).locator(".on-line");
        assert.match(await dev.innerText(), /^Spotter · \d+m$/); assert.ok(await dev.isVisible(), "the countdown shows on a phone");
        await shot(p, "phone-demo-status-spot");
        await p.click("[data-st-hide]"); await p.waitForTimeout(400);
        assert.match(await text(p, "#statusPanel"), /You're hidden\. Nobody can see you\./);
        assert.equal(await count(p, "#myStatus [aria-pressed=true]"), 0);
        assert.equal(await count(p, "#onlineList .is-you"), 0);
        await p.click("[data-st-show]"); await p.waitForTimeout(400);
        assert.equal(await text(p, "#myStatus [aria-pressed=true]"), "Online");
      });
      await check("LS e2e#28: a sample at a gym shows as just Online until you're at that gym", async () => {
        const maya = p.locator("#onlineList .on-person", { hasText: "Maya" }), line = maya.locator(".on-line");
        assert.equal(await line.innerText(), "Online"); assert.ok(await line.isVisible(), "the status line shows on a phone");
        await p.click("#myStatus [data-st=gym]"); await p.waitForTimeout(400);   // the gym I picked before
        assert.equal(await line.innerText(), "At Sample Fitness"); assert.ok(await line.isVisible());   // the phone form drops the city
        assert.equal(await line.getAttribute("title"), "At Sample Fitness · Demo City", "the title is the whole line");
        await shot(p, "phone-demo-online-strip");
      });
      await check("status buttons are at least 44px tall, and the panel doesn't scroll sideways", async () => {
        const hs = await p.$$eval("#myStatus [data-st]", (els) => els.map((e) => e.getBoundingClientRect().height));
        for (const h of hs) assert.ok(h >= 44, `status button ${h}px`);
        await noHScroll(p);
      });
      await check("demo presence: no console errors", async () => noErrors(p));
      await p.context().close();
    }
    {
      const p = await open(browser, "phone", "#feed");
      await signIn(p);
      await check("GC-E9: with a home gym, At the gym is one tap; Change gym opens the picker; a second new gym inside 10 min waits", async () => {
        await go(p, "partners");
        await pickGym(p, "#gymPick", "", "Sample Fitness");
        await p.click("[data-make-home]"); await p.waitForTimeout(500);
        await go(p, "feed");
        await p.click("#myStatus [data-st=gym]"); await p.waitForTimeout(500);
        assert.equal(await p.evaluate(() => !!document.querySelector("#gymSheet[open]")), false, "no picker");
        assert.match(await text(p, "#statusPanel"), /At Sample Fitness · Demo City/);
        await pickGym(p, "[data-st-change]", "", "Sample Rec Center");
        assert.match(await text(p, "#statusPanel .form-error"), /\S/, "the wait shows in the panel");
        assert.match(await text(p, "#statusPanel"), /At Sample Fitness · Demo City/, "still at the home gym");
        await shot(p, "phone-demo-status-place-wait");
      });
      await check("LK1b review: At the gym during a spotter ask at another gym stays at that gym (never jumps back home)", async () => {
        await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); db.me.place_at = new Date(Date.now() - 11 * 60000).toISOString(); localStorage.setItem("spotme_demo_v1", JSON.stringify(db)); });
        await p.evaluate(() => document.querySelector("#statusPanel .form-error")?.remove());
        await pickGym(p, "[data-st-change]", "", "Sample Rec Center");
        assert.match(await text(p, "#statusPanel"), /At Sample Rec Center/);
        await p.click("#myStatus [data-st=spot]"); await p.waitForTimeout(500);
        assert.match(await text(p, "#statusPanel"), /Asking for a spotter at Sample Rec Center/);
        await p.click("#myStatus [data-st=gym]"); await p.waitForTimeout(500);
        assert.equal(await p.evaluate(() => !!document.querySelector("#gymSheet[open]")), false, "no picker");
        assert.match(await text(p, "#statusPanel"), /At Sample Rec Center/);
        await p.click("#myStatus [data-st=gym]"); await p.waitForTimeout(500);
        assert.match(await text(p, "#statusPanel"), /At Sample Rec Center/, "a second tap keeps it too");
      });
      await check("GC-E9: no console errors", async () => noErrors(p));
      await p.context().close();
    }
    {
      const ctx = await browser.newContext({ ...sizes.phone });
      const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
      await p.clock.install();
      await p.goto(URL + "/#feed"); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.clock.runFor(2000);
      await p.evaluate(() => document.querySelector("#installX")?.click());
      await signIn(p); await go(p, "feed");
      const hide = (h) => p.evaluate((h) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); }, h);
      await check("spotter ask clock: the minutes count down in place; an ask that ran out while hidden says so on return", async () => {
        await pickGym(p, "#myStatus [data-st=spot]", "", "Sample Barbell Club");
        await p.clock.runFor(10 * 60000);
        assert.match(await text(p, "#statusPanel"), /35 min left/, "the countdown ticks while shown");
        await hide(true); await p.clock.runFor(40 * 60000);
        await hide(false); await p.clock.runFor(1000); await p.waitForTimeout(300);
        assert.equal(await text(p, "#myStatus [aria-pressed=true]"), "At the gym");
        assert.match(await text(p, "#statusPanel"), /Your spotter ask ended\./);
        await shot(p, "phone-demo-status-ended");
      });
      await check("spotter ask clock: no console errors", async () => noErrors(p));
      await ctx.close();
    }
    {
      // LK2b review (scan#6 page half): once a session starts, the minute timer takes it off Sessions, so no Edit or Delete is offered
      const ctx = await browser.newContext({ ...sizes.small });
      const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
      await p.clock.install();
      await p.goto(URL + "/#sessions"); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.clock.runFor(2000);
      await p.evaluate(() => document.querySelector("#installX")?.click());
      await signIn(p); await dropLeo(p);
      const wait = await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const at = new Date(Math.ceil((Date.now() + 20 * 60000) / 9e5) * 9e5);
        const ymd = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
        await api.post({ level: "intermediate", gym: "Iron Works", date: ymd, start_min: at.getHours() * 60 + at.getMinutes(), focus: "Legs", partners_wanted: 1, note: "" });
        return at.getTime() - Date.now();
      });
      await p.reload(); await p.clock.runFor(2000); await go(p, "sessions");
      await check("scan#6 a started session leaves Sessions within a minute: no Edit, Delete or Leave on it", async () => {
        const acts = () => p.$$eval("#mineCards [data-act]", (xs) => xs.map((x) => x.dataset.act));
        assert.ok((await acts()).includes("edit"), "Edit before the start");
        await p.clock.runFor(wait + 5 * 60000); await p.waitForTimeout(300);
        assert.deepEqual((await acts()).filter((a) => ["edit", "delete", "leave"].includes(a)), []);
        assert.match(await text(p, "#mineCards"), /Nothing booked yet/);
      });
      await check("scan#6 started session: no console errors", async () => noErrors(p));
      await ctx.close();
    }
    {
      const p = await open(browser, "desktop", "#feed");
      await signIn(p); await go(p, "feed");
      await check("desktop: a long status line in the Online strip wraps instead of being cut off, and its title holds the whole line", async () => {
        const long = "Iron Works Strength & Conditioning";
        await pickGym(p, "#myStatus [data-st=gym]", long, "Use");
        // w: the widest line box of the text (scrollWidth can count a clamped line's trailing space: 2 px over, nothing hidden)
        const lines = await p.$$eval("#onlineList .on-line", (els) => els.map((e) => { const r = document.createRange(); r.selectNodeContents(e);
          return { t: e.innerText, title: e.title, w: Math.max(0, ...[...r.getClientRects()].map((x) => Math.ceil(x.width))), cw: e.clientWidth, ch: e.clientHeight, lh: parseFloat(getComputedStyle(e).lineHeight) }; }));
        for (const l of lines) {
          assert.ok(l.w <= l.cw, `"${l.t}" is cut off sideways (${l.w} > ${l.cw})`);
          assert.equal(l.title, l.t, "the title is the full line");
        }
        const you = lines[0];
        assert.ok(you.t === `At ${long}` && you.ch > you.lh * 1.5, `the long line wraps to two lines: ${JSON.stringify(you)}`);
        await shot(p, "desktop-online-long-gym");
      });
      await check("desktop online strip: no console errors", async () => noErrors(p));
      await p.context().close();
    }
    {
      const p = await open(browser, "small", "#feed");
      await signIn(p); await go(p, "feed");
      await check("320: the spotter panel fits without sideways scroll", async () => {
        await pickGym(p, "#myStatus [data-st=spot]", "", "Sample Barbell Club");
        const o = await p.$eval("#statusPanel", (e) => e.scrollWidth - e.clientWidth);
        assert.ok(o <= 1, `panel overflows by ${o}px`);
        await noHScroll(p);
        await shot(p, "small-demo-status-spot");
      });
      await check("320: every status line in the strip shows on one line (the short form), the countdown included", async () => {
        const lines = await p.$$eval("#onlineList .on-line", (els) => els.map((e) => ({ t: e.innerText, h: e.offsetHeight, lh: parseFloat(getComputedStyle(e).lineHeight), title: e.title, cut: e.scrollWidth > e.clientWidth + 1 })));
        assert.ok(lines.length >= 3, "people show");
        for (const l of lines) assert.ok(l.h > 0 && l.h < l.lh * 1.5 && l.t, `"${l.title}" shows on one line: ${JSON.stringify(l)}`);
        assert.ok(lines.some((l) => /^Spotter · \d+m$/.test(l.t)), "a countdown shows: " + lines.map((l) => l.t));
        for (const l of lines.filter((x) => /^Spotter/.test(x.t))) assert.ok(!l.cut, `"${l.t}" is cut off`);
        await noHScroll(p);
      });
      await check("320 presence: no console errors", async () => noErrors(p));
      await p.context().close();
    }
  }

  /* 8b. names: nobody's email becomes their name, and nobody reaches anyone as "Member" (scan #0, GC-E13) */
  {
    const NAME_FIRST = "Add your name first. Members see your first name and last initial.";
    for (const size of ["phone", "small"]) {
      const otp = [], verify = [];
      let me = null;
      const reply = (path, body) => path.endsWith("/auth/v1/otp") ? (otp.push(body), {})
        : path.endsWith("/auth/v1/verify") ? (verify.push(body), body.token === "123456" ? (me = { id: "m9", name: "Jane D.", level: null, stats: {} }, { access_token: "code-access", refresh_token: "code-refresh", expires_in: 3600 }) : { __status: 403, msg: "Token has expired or is invalid" })
        : body.action === "board" ? { sessions: [], me } : body.action === "profile_save" ? { me } : me ? MEMBER_EMPTY[body.action] || null : null;
      const p = await openLive(browser, size, "#feed", { reply });
      await check(`${size}: scan#0 first sign-in requires a name`, async () => {
        await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
        assert.equal(await p.evaluate(() => document.querySelector("#sName").required), true, "required on a first live sign-in");
        assert.equal(await text(p, "#sNameHint"), "Your first name and last initial. Never your email. Already a member? Your saved name is kept.");
        await p.fill("#sEmail", "jane.doe1987@gmail.com"); await p.fill("#sName", "  "); await p.click("#signinSubmit"); await p.waitForTimeout(300);
        assert.equal(await text(p, "#signinError"), NAME_FIRST);
        assert.equal(await p.getAttribute("#sName", "aria-invalid"), "true");
        assert.equal(await p.evaluate(() => document.activeElement.id), "sName", "the name field has focus");
        assert.equal(otp.length, 0, "no link was sent");
        await shot(p, `${size}-signin-name-required`);
        await p.fill("#sName", "Jane 714 555 0134"); await p.click("#signinSubmit"); await p.waitForTimeout(300);
        assert.equal(await text(p, "#signinError"), 'Take out "714 555 0134". Your name is shown to other members.');
        assert.equal(otp.length, 0);
        await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        assert.equal(otp.length, 1); assert.equal(otp[0].data.name, "Jane D.");
        assert.match(await text(p, "#signinError"), /We sent a code to jane\.doe1987@gmail\.com/);
        await noHScroll(p); noErrors(p);
      });
      await check(`${size}: scan#1 live sign-in shows the code field (auth stubbed with page.route)`, async () => {
        assert.equal(await p.isVisible("#sCode"), true, "the code field shows after the email is sent");
        assert.equal(await p.isVisible("#sEmail"), false, "one thing to do: the code");
        assert.equal(await text(p, "#signinSubmit"), "Sign in");
        assert.equal(await p.getAttribute("#sCode", "autocomplete"), "one-time-code");
        assert.equal(await p.getAttribute("#sCode", "inputmode"), "numeric");
        assert.ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#sCode")).fontSize) >= 16), "16px: no iOS zoom");
        await shot(p, `${size}-signin-code`);
        if (AXE) await axeClean(p, "#signinSheet");
        await p.fill("#sCode", "12"); await p.click("#signinSubmit"); await p.waitForTimeout(300);
        assert.equal(await text(p, "#signinError"), "Type the 6-digit code from the email.");
        assert.equal(verify.length, 0, "nothing sent for a short code");
        await p.fill("#sCode", "999 999"); await p.click("#signinSubmit"); await p.waitForTimeout(500);
        assert.match(await text(p, "#signinError"), /That code didn't work/);
        await p.fill("#sCode", "123 456"); await p.click("#signinSubmit"); await p.waitForTimeout(900);
        assert.deepEqual(verify.at(-1), { type: "email", email: "jane.doe1987@gmail.com", token: "123456" });
        assert.equal(await p.evaluate(() => document.querySelector("#signinSheet").open), false, "the sheet closes");
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_auth")).access), "code-access");
        assert.equal(await text(p, "#acctBtn"), "Jane D.", "signed in inside this app");
        p.errors = p.errors.filter((e) => !/status of 403/.test(e));   // the wrong code's 403, which the browser logs itself
        await noHScroll(p); noErrors(p);
      });
      await p.context().close();
    }
    // a returning member on a new device (or the home-screen app) types a name to get the link; it never replaces theirs
    for (const [had, saves] of [["Maya Lopez", false], ["Member", true]]) {
      const saved = [];
      const signedIn = { connections: { incoming: [], outgoing: [], connected: [] }, inbox: { threads: [], unread: 0 }, to_review: { items: [] },
        progress: { workouts: [] }, test_days: { testDays: [] }, to_confirm: { workouts: [], results: 0 } };   // empty answers for a member
      const reply = (path, body) => path.endsWith("/functions/v1/spotme") && body.action === "board" ? { sessions: [], me: { id: "m1", name: had, level: "intermediate", stats: {} } }
        : body.action === "profile_save" ? (saved.push(body), { me: { id: "m1", name: body.name, level: "intermediate", stats: {} } }) : signedIn[body.action] || null;
      // the sign-in was started on this device a minute ago (a link nobody asked for here asks first: scan#67)
      const init = () => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("spotme_auth_name", JSON.stringify("Maya L.")); localStorage.setItem("spotme_signin_at", JSON.stringify(Date.now() - 60000)); } };
      const lp = await openLive(browser, "phone", "#access_token=tok-e2e&refresh_token=r-e2e&expires_in=3600", { reply, init });
      await check(`live sign-in on a new device, account named "${had}": ${saves ? "the typed name is saved" : "the saved name is kept"}`, async () => {
        await lp.waitForTimeout(400);
        assert.deepEqual(saved.map((b) => b.name), saves ? ["Maya L."] : [], "profile_save only for an account with no name");
        assert.equal(await lp.evaluate(() => localStorage.getItem("spotme_auth_name")), null, "the typed name isn't kept around");
        noErrors(lp);
      });
      await lp.context().close();
    }
    const p = await open(browser, "phone");
    await check("GC-E13 (name half) blank name: the name field shows first", async () => {
      await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
      await p.fill("#sEmail", "jane.doe1987@gmail.com"); await p.click("#signinSubmit"); await p.waitForTimeout(700);
      if (await p.evaluate(() => document.querySelector("#profileSheet").open)) {
        assert.equal(await p.inputValue("#prName"), "", "Member shows as an empty field with a placeholder, never the email");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      }
      assert.ok(!(await p.evaluate(() => document.body.innerText)).includes("jane.doe1987"), "the email's local part is nowhere");
      await go(p, "partners");
      await p.locator("#cards .p-card [data-act=join]:not([disabled])").first().click(); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), true, "the profile opens on the name");
      assert.equal(await text(p, "#prNameHint"), NAME_FIRST);
      assert.equal(await p.evaluate(() => document.activeElement.id), "prName");
      assert.doesNotMatch(await text(p, "#toast"), /You're in/);
      await shot(p, "phone-name-first");
      await noHScroll(p);
      await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(400);
      assert.equal(await text(p, "#profileError"), "Add your name.", "asked for a name, a blank one isn't saved");
      await p.fill("#prName", "Jane Doe"); await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(700);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), false);
      await p.locator("#cards .p-card [data-act=join]:not([disabled])").first().click(); await p.waitForTimeout(500);
      assert.match(await text(p, "#toast"), /You're in|Request sent/);
      noErrors(p);
    });
    await p.context().close();
  }

  /* 8c. Slice 1c: Back closes sheets, sign-out redraws, Spot me after sign-in, storage blocked, long gym names, tap targets,
     the Edit sheet keeps the time, a failed Spot me reloads the row, the toast inside a sheet */
  const NO_SAVE = "This browser isn't letting Spot Me save. Check private browsing or storage settings.";
  {
    const p = await open(browser, "phone");
    await signIn(p);
    await check("scan#115 Back closes the sheet and keeps the view", async () => {
      await go(p, "sessions");
      const before = await p.evaluate(() => history.length);
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), true);
      await p.evaluate(() => history.back()); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), false, "Back closed the sheet");
      assert.equal(await p.evaluate(() => location.hash), "#sessions", "the view behind it stayed");
      assert.equal(await p.isVisible("#view-mine"), true, "Sessions still shows");
      // closed by its ✕, the sheet's history entry goes too: the next Back is a real Back
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      await p.click("#profileSheet [data-close]"); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => history.state), null, "no sheet entry left behind");
      assert.equal(await p.evaluate(() => history.length), before + 1, "one entry was pushed and is now behind us");
      // a sheet swapped for another (profile → confirm) still closes one Back at a time
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      await p.click("#deleteAcct"); await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => document.querySelector("#confirmSheet").open), true);
      await p.evaluate(() => history.back()); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#confirmSheet").open), false, "Back closed the confirm");
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), true, "the profile under it stays");
      await p.evaluate(() => history.back()); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), false);
      assert.equal(await p.evaluate(() => location.hash), "#sessions");
      noErrors(p);
    });
    await check("GC-D26 a toast said with a sheet open shows inside the sheet", async () => {
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      await p.click("label:has(#setEmail)"); await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => document.querySelector("#toast").closest("dialog")?.id), "profileSheet");
      assert.equal(await p.isVisible("#toast"), true);
      await p.click("label:has(#setEmail)"); await p.waitForTimeout(200);
      await p.click("#profileSheet [data-close]"); await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => document.querySelector("#toast").parentElement === document.body), true, "back on the page once the sheet closes");
    });
    await check("scan#29 the Edit sheet keeps the session's time inside the last 10 minutes, and saving a note doesn't move it", async () => {
      await go(p, "partners");
      await p.click("#postBtn"); await p.waitForTimeout(300);
      await pickGym(p, "#pGym", "", "Sample Barbell Club"); await p.click("#pFocus .chip >> nth=0");
      await p.click("#postSubmit"); await p.waitForTimeout(600);
      const mine = await p.evaluate(async () => {
        const { ymdIn, minutesIn, instantIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), s = db.sessions.find((x) => x.host.id === "me" && !x.sample);
        const tz = s.tz, now = new Date();
        s.date = ymdIn(now, tz); s.start_min = minutesIn(now, tz) - (minutesIn(now, tz) % 5) + 5;   // 1-5 minutes away, on the 5-minute grid the server takes s.starts_at = instantIn(s.date, s.start_min, tz).toISOString();
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db)); return { min: s.start_min, id: s.id };
      });
      const { min: at, id } = mine;
      if (at >= 24 * 60) return;   // too close to midnight to test today
      await p.reload(); await p.waitForTimeout(1000); await go(p, "sessions");
      await p.click(`#mineCards [data-id="${id}"] [data-act=edit]`); await p.waitForTimeout(300);
      assert.equal(Number(await p.inputValue("#pTime")), at, "the session's own time is offered and picked");
      await p.fill("#pNote", "Bring chalk"); await p.click("#postSubmit"); await p.waitForTimeout(600);
      const after = await p.evaluate((id) => JSON.parse(localStorage.getItem("spotme_demo_v1")).sessions.find((x) => x.id === id), id);
      assert.equal(after.start_min, at, "saving the note kept the time"); assert.equal(after.note, "Bring chalk");
      await p.click(`#mineCards [data-id="${id}"] [data-act=delete]`); await p.waitForTimeout(300); await p.click("#confirmYes"); await p.waitForTimeout(500);
    });
    await check("scan#4 a Spot me the server refuses reloads the board, so the row shows it's full", async () => {
      await go(p, "partners");
      const id = await p.evaluate(() => document.querySelector("#cards .p-card [data-act=join]:not([disabled])").closest("[data-id]").dataset.id);
      await p.evaluate((id) => {   // someone else filled it after the page loaded
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), s = db.sessions.find((x) => x.id === id);
        const inIt = () => db.partners.filter((r) => r.session_id === id && r.status === "locked").map((r) => r.lifter_id);
        for (const m of Object.keys(db.members)) if (inIt().length < s.partners_wanted && m !== s.host_id && !inIt().includes(m))
          db.partners.push({ session_id: id, lifter_id: m, joined_at: s.created_at, status: "locked", requested_at: s.created_at, locked_at: s.created_at, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      }, id);
      await p.click(`#cards [data-id="${id}"] [data-act=join]`); await p.waitForTimeout(400);
      if (await p.evaluate(() => document.querySelector("#confirmSheet").open)) { await p.click("#confirmYes"); await p.waitForTimeout(400); }
      assert.match(await text(p, "#toast"), /full/i);
      assert.equal(await text(p, `#cards [data-id="${id}"] [data-act=join]`), "Full", "the row was reloaded");
    });
    await check("scan#100 tap targets ≥ 44 px on Partners/Feed at 390", async () => {
      const small = async (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent)
        .map((e) => [e.textContent.trim().slice(0, 20) || e.getAttribute("aria-label"), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44), sel);
      await go(p, "partners");
      assert.deepEqual(await small("#cards .p-join, #cards .p-report, #postBtn"), []);
      await go(p, "feed"); await p.waitForTimeout(400);
      assert.deepEqual(await small("#feedList .wm-actions button"), []);
      await p.click("#feedTabs [data-tab=boards]"); await p.waitForTimeout(500);
      assert.deepEqual(await small(".chip-row-sm .chip"), []);
      await p.click("#feedTabs [data-tab=feed]"); await p.waitForTimeout(300);
    });
    await check("scan#5 sign-out redraws the current view", async () => {
      await go(p, "you"); await p.waitForTimeout(400);
      assert.equal(await p.isVisible("#youIn"), true);
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      await p.click("#signoutBtn"); await p.waitForTimeout(800);
      assert.equal(await p.isVisible("#youIn"), false, "the signed-in panel is gone");
      assert.equal(await p.isVisible("#youSignedOut"), true);
      assert.equal(await text(p, "#acctBtn"), "Sign in");
      await go(p, "sessions");
      assert.equal(await p.isVisible("#mineSignedOut"), true);
      noErrors(p);
    });
    await p.context().close();
  }
  /* ── LK8: alerts and quiet hours (SPEC 5.6 step 1, 5.8; GC Δ L18) ── */
  {
    const p = await open(browser, "phone", "#partners");
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const stepNow = () => p.evaluate(() => [...document.querySelectorAll("#startSheet [data-fr]")].findIndex((s) => !s.hidden));
    await check("LK8 first run step 1: \"Tell me when someone posts here\" under the gym, off by default; on with a sample gym, it saves and Kai's sample post arrives in Sessions as New at …", async () => {
      await signIn(p, { firstRun: true });
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true);
      assert.equal(await p.isVisible("#frAlerts"), true);
      assert.equal(await p.isChecked("#frAlerts"), false, "off by default");
      assert.equal(await text(p, "#frAlertsHint"), "At most one a day. Shows in your Sessions tab.");
      const box = await p.locator("#frAlerts").boundingBox(); assert.ok(box.height >= 28 && box.width >= 44, "a switch you can hit");
      await shot(p, "lk8-first-run-390");
      await p.check("#frAlerts");
      await pickGym(p, "#frGym", "Sample Fitness", "Sample Fitness");
      assert.equal(await stepNow(), 1, "the pick moved on by itself");
      await p.click("#frSkip"); await p.waitForTimeout(150); await p.click("#frSkip"); await p.waitForTimeout(700);
      const me = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me);
      assert.deepEqual([me.alerts_on, me.home_gym_id], [true, "s0002"]);
      await p.waitForTimeout(1500);
      await go(p, "sessions"); await p.waitForTimeout(400);
      const lines = await p.locator("#recentList li").allTextContents();
      assert.ok(lines.some((l) => /New at Sample Fitness · Demo City: Kai M\. · Upper · Tomorrow 6:00 PM/.test(l)), lines.join(" | "));
      await p.locator("#recentWrap").scrollIntoViewIfNeeded(); await shot(p, "lk8-sessions-alert-390");
      await noHScroll(p);
      noErrors(p);
    });
    await check("LK8 You (390): the alert switch is on and saves on change with Saved.; quiet hours stay hidden in the demo (no email); without a home gym the switch waits for one", async () => {
      await go(p, "you"); await p.click("[data-open-profile-btn]"); await p.waitForTimeout(400);
      assert.equal(await p.isChecked("#prAlerts"), true);
      assert.equal(await p.isDisabled("#prAlerts"), false);
      assert.equal(await text(p, "#prAlertsHint"), "At most one a day per gym. Shows in your Sessions tab.", "no email word while there is no email");
      assert.equal(await p.isVisible("#prQuietRow"), false, "nothing to quieten in the demo");
      await p.locator("#prAlertsRow").scrollIntoViewIfNeeded(); await shot(p, "lk8-you-alerts-390");
      await p.click("#prAlerts"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#prAlertsSaved"), "Saved.");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.alerts_on), false);
      await p.click("#prGymRemove"); await p.waitForTimeout(300);
      assert.equal(await p.isDisabled("#prAlerts"), true, "no home gym: nothing to match");
      assert.equal(await text(p, "#prAlertsHint"), "Pick your home gym above to turn these on.");
      await noHScroll(p);
      noErrors(p);
    });
    await p.context().close();
  }
  for (const size of ["phone", "small"]) {
    const p = await open(browser, size, "#you");
    await check(`LK8 ${size} quiet hours: shown once the server can email (two pickers on the half hour, 16px, 44px), saved on change; a real home gym says samples only post at sample gyms; axe clean`, async () => {
      await signIn(p);
      await p.evaluate(() => localStorage.setItem("spotme.demo.mail", "1"));   // stands in for a server with a mail key (me.mail)
      await p.reload(); await p.waitForTimeout(800);
      await go(p, "you"); await p.click("[data-open-profile-btn]"); await p.waitForTimeout(400);
      await pickGym(p, "#prGym", "EoS Santa Ana", "Santa Ana");
      assert.match(await text(p, "#prAlertsHint"), /Shows in your Sessions tab and by email\.$/);
      await p.click("#prAlerts"); await p.waitForTimeout(400);
      assert.equal(await text(p, "#prAlertsHint"), "Sample members only post at sample gyms in the demo.");
      assert.equal(await p.isVisible("#prQuietRow"), true);
      assert.equal(await p.inputValue("#prQuietFrom"), "1320"); assert.equal(await p.inputValue("#prQuietTo"), "420");
      assert.equal(await p.locator("#prQuietFrom option").count(), 48);
      for (const sel of ["#prQuietFrom", "#prQuietTo"]) {
        const st = await p.$eval(sel, (e) => ({ f: parseFloat(getComputedStyle(e).fontSize), h: e.getBoundingClientRect().height }));
        assert.ok(st.f >= 16 && st.h >= 44, `${sel} ${JSON.stringify(st)}`);
      }
      await p.selectOption("#prQuietFrom", "1380"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#prQuietSaved"), "Saved.");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.quiet_start), 1380);
      await p.locator("#prQuietRow").scrollIntoViewIfNeeded();
      await shot(p, `lk8-quiet-${size === "small" ? 320 : 390}`);
      await noHScroll(p);
      if (AXE) await axeClean(p, "#profileSheet");
      noErrors(p);
    });
    await p.context().close();
  }
  /* ── LK6: the first run and Best matches (SPEC 5.2, 5.6, 7.5 #1-3, #21; GC-E10, GC-E23) ── */
  {
    const p = await open(browser, "phone", "#partners");
    const stepNow = () => p.evaluate(() => [...document.querySelectorAll("#startSheet [data-fr]")].findIndex((s) => !s.hidden));
    await check("LK6 signed out: no sort row and no reasons (nothing to match on); soonest first", async () => {
      assert.equal(await p.isVisible("#pTools"), false);
      assert.equal(await count(p, "#cards .p-why"), 0);
      const t = await p.evaluate(() => [...document.querySelectorAll("#cards > [data-id]")].map((x) => Date.parse(x.querySelector("time").getAttribute("datetime"))));
      assert.deepEqual(t, [...t].sort((a, b) => a - b));
      noErrors(p);
    });
    await check("GC-E23 a gym picked on the card before sign-in prefills step 1 and is never saved by itself; picking another moves on; You shows the pick", async () => {
      await pickGym(p, "#gymPick", "EoS Anaheim", "Anaheim");
      assert.match(await text(p, "#gymPickLabel"), /EoS Fitness/);
      await signIn(p, { firstRun: true });
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true, "the first run opens after sign-in");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.home_gym || ""), "", "the card pick is not saved by itself");
      assert.match(await text(p, "#frGymName"), /EoS Fitness · Anaheim/, "step 1 prefilled with the card pick");
      // GC-E10: a pick moves to step 2 with no Next
      await pickGym(p, "#frGym", "EoS Santa Ana", "Santa Ana");
      assert.equal(await stepNow(), 1, "the pick moved on by itself");
      assert.equal(await text(p, "#frError"), "");
      await p.click("#frTimes [data-time=evenings]");
      assert.equal(await p.getAttribute("#frTimes [data-time=evenings]", "aria-pressed"), "true");
      await p.click("#frNext"); await p.waitForTimeout(200);
      assert.equal(await stepNow(), 2);
      assert.equal(await text(p, "#frNext"), "Find partners");
      assert.equal(await p.evaluate(() => document.querySelectorAll("#startSheet .btn-brand").length), 1, "one coral");
      await shot(p, "phone-first-run-level");
      await p.locator("#frLevels .level-opt").nth(1).click();
      await p.click("#frNext"); await p.waitForTimeout(1200);
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), false);
      assert.match(await p.evaluate(() => location.hash), /^#partners/);
      assert.equal(await text(p, "#toast"), "Sorted for you: your gym, your times, your level.");
      const me = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me);
      assert.match(me.home_gym, /EoS Fitness · Santa Ana/); assert.deepEqual(me.usual_times, ["evenings"]); assert.equal(me.level, "intermediate"); assert.ok(me.onboarded_at);
      assert.match(await text(p, "#gymPickLabel"), /Santa Ana/, "Partners opens on the gym just set");
      await go(p, "you");
      assert.match(await text(p, "#youGym"), /EoS Fitness · Santa Ana/);
      noErrors(p);
    });
    await check("LS e2e#3 the sort toggle flips its own label and the order of the cards in place; a row's reason is from my settings", async () => {
      await go(p, "partners");
      await p.evaluate(() => { location.hash = "#partners"; }); await p.waitForTimeout(300);
      await pickGym(p, "#gymPick", "", "Any gym");
      assert.equal(await text(p, "#pSortLabel"), "Best matches");
      assert.ok(await count(p, "#cards .p-why") > 0, "reasons under the rows");
      assert.ok((await p.locator("#cards .p-why").allTextContents()).every((t) => /^(Your gym|Your usual time|Your level|One level (up|down)|You're partners)( · (your gym|your usual time|your level|one level (up|down)|you're partners)){0,2}$/.test(t.trim())), "only my own settings");
      const ids = () => p.evaluate(() => [...document.querySelectorAll("#cards > [data-id]")].map((x) => x.dataset.id));
      const best = await ids();
      await p.click("#pSort"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#pSortLabel"), "Soonest");
      const soon = await ids();
      assert.notDeepEqual(best, soon, "the order changed");
      assert.equal(best.length, soon.length, "as many rows (the first page of each order)");
      assert.equal(await p.evaluate(() => localStorage.getItem("spotme.sort")), "soon");
      await p.click("#pSort"); await p.waitForTimeout(300);
      assert.deepEqual(await ids(), best);
      noErrors(p);
    });
    await check("LK6 You: usual times and who can ask me save on change with Saved.; Remove clears the home gym; the setup line comes back and opens step 1", async () => {
      await go(p, "you"); await p.click("[data-open-profile-btn]"); await p.waitForTimeout(400);
      assert.match(await text(p, "#prGymName"), /Santa Ana/);
      await p.click("#prTimes [data-time=mornings]"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#prTimesSaved"), "Saved.");
      assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.usual_times), ["mornings", "evenings"]);
      await p.click("#prAsks [data-asks=connections]"); await p.waitForTimeout(300);
      assert.equal(await p.getAttribute("#prAsks [data-asks=connections]", "aria-checked"), "true");
      assert.equal(await text(p, "#prAsks [data-asks=connections]"), "Partners");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.asks_from), "connections");
      await p.click("#prGymRemove"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#prGymName"), "Pick your gym");
      for (const t of ["mornings", "evenings"]) { await p.click(`#prTimes [data-time=${t}]`); await p.waitForTimeout(300); }
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      await go(p, "partners");
      assert.equal(await text(p, "#pSetup"), "Set your gym and times for better matches", "neither set: the line is back");
      await p.click("#pSetup"); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true);
      assert.equal(await stepNow(), 0);
      await p.click("#frSkip"); await p.waitForTimeout(150);
      assert.equal(await stepNow(), 1, "Skip moves on");
      assert.ok(await p.evaluate(() => document.querySelector("#frSteps .st").classList.contains("is-skip")), "step 1 shows as skipped");
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      noErrors(p);
    });
    await p.context().close();
  }
  const stepOf = (p) => p.evaluate(() => [...document.querySelectorAll("#startSheet [data-fr]")].findIndex((s) => !s.hidden));
  for (const size of ["phone", "small", "desktop"]) {
    const p = await open(browser, size, "#partners");
    await check(`LS e2e#1 ${size}: first sign-in opens the first run; Skip x3 lands on Partners with Best matches; not again after a reload`, async () => {
      await signIn(p, { firstRun: true });
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true);
      if (size === "small") {
        // LS e2e#21: 16px inputs, 44px targets, no sideways scroll at 320 on every step
        for (let i = 0; i < 3; i++) {
          if (i === 2) await p.click("#frEstBtn");
          const bad = await p.evaluate(() => {
            const d = document.querySelector("#startSheet"), out = [];
            for (const el of d.querySelectorAll("input:not([type=radio]), button, .level-opt")) {
              const r = el.getBoundingClientRect(); if (!r.width || el.closest("[hidden]")) continue;
              if (el.matches("input") && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(el.id + " font");
              if (!el.matches("input") && r.height < 44 && !el.matches(".st-dot")) out.push((el.id || el.className) + " " + Math.round(r.height));
            }
            if (d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1) out.push("sideways");
            return out;
          });
          assert.deepEqual(bad, [], `step ${i + 1}`);
          if (i < 2) { await p.click("#frSkip"); await p.waitForTimeout(150); }
        }
        await p.click("#frBack"); await p.click("#frBack"); await p.waitForTimeout(150);
      }
      if (size === "phone") await shot(p, "phone-first-run");
      await p.click("#frSkip"); await p.waitForTimeout(200);
      assert.equal(await stepOf(p), 1, "Skip moves on");
      for (const t of ["mornings", "midday", "evenings", "weekends"]) await p.click(`#frTimes [data-time=${t}]`);
      await p.click("#frNext"); await p.waitForTimeout(200);
      assert.equal(await stepOf(p), 2);
      await p.click("#frSkip"); await p.waitForTimeout(1000);
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), false);
      assert.match(await p.evaluate(() => location.hash), /^#partners/);
      assert.equal(await text(p, "#pSortLabel"), "Best matches");
      assert.ok(await count(p, "#cards .p-why") > 0, "at least one reason line");
      assert.match(await text(p, "#cards .p-why"), /^Your usual time/);
      assert.equal(await text(p, "#toast"), "Sorted for you: your times.");
      assert.equal(await text(p, "#pSetup"), "Pick your gym", "times are set: the line asks only for a gym");
      assert.equal(await count(p, "#cards .bd-pick"), 0, "no card above the rows when signed in");
      await p.reload(); await p.waitForTimeout(1000);
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), false, "not again after a reload");
      noErrors(p);
    });
    await check(`LS e2e#2 ${size}: the first Partners row is above the fold; no sideways scroll`, async () => {
      await go(p, "partners");
      const top = await p.evaluate(() => document.querySelector("#cards .p-card").getBoundingClientRect().top);
      if (size === "phone") assert.ok(top < 420, `first row at ${Math.round(top)}px`);
      if (size === "small") assert.ok(top < 400, `first row at ${Math.round(top)}px`);
      await noHScroll(p);
      if (size === "phone") await shot(p, "phone-partners-best");
    });
    await p.context().close();
  }
  {
    const p = await open(browser, "phone");
    await check("GC-E13 Spot me while signed out → confirm after sign-in; 31 min old → nothing sent", async () => {
      await go(p, "partners");
      const id = await p.evaluate(() => document.querySelector("#cards .p-card [data-act=join]:not([disabled])").closest("[data-id]").dataset.id);
      await p.click(`#cards [data-id="${id}"] [data-act=join]`); await p.waitForTimeout(400);
      assert.match(await text(p, "#signinIntro"), /^Sign in to join this session\./);
      await p.fill("#sEmail", "test@example.com"); await p.fill("#sName", "Chris Hall"); await p.click("#signinSubmit"); await p.waitForTimeout(900);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), false, "no profile prompt over the offer");
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true, "the first run opens over the offered row");
      await p.keyboard.press("Escape"); await p.waitForTimeout(500);   // closing the first run (GC-E13)
      const joined = () => p.evaluate((id) => JSON.parse(localStorage.getItem("spotme_demo_v1")).partners.some((r) => r.session_id === id && r.lifter_id === "me" && ["requested", "locked"].includes(r.status)), id);
      assert.equal(await joined(), false, "nothing sent by itself");
      assert.equal(await p.evaluate(() => document.querySelectorAll("#cards .p-offer").length), 1);
      assert.match(await text(p, `#cards [data-id="${id}"] .p-offer p`), /^Join .+ for .+ · .+\?$/);
      await shot(p, "phone-spotme-offer");
      if (AXE) await axeClean(p, "#view-board");
      await noHScroll(p);
      await dropSeeded(p, { dev: true, leo: true });   // the seeded Dev (+25 min) and Leo (+115 min) lock-ins clash with a sample row at some hours of the day
      await p.click(`#cards [data-id="${id}"] [data-act=offer-send]`); await p.waitForTimeout(600);
      if (await p.evaluate(() => document.querySelector("#confirmSheet").open)) { await p.click("#confirmYes"); await p.waitForTimeout(500); }
      assert.match(await text(p, "#toast"), /You're in|Request sent/);
      assert.equal(await joined(), true);
      // signed out again, Spot me again, but the sign-in finishes 31 minutes after the tap: nothing is offered or sent
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300); await p.click("#signoutBtn"); await p.waitForTimeout(700);
      await go(p, "partners");
      const id2 = await p.evaluate((id) => [...document.querySelectorAll("#cards .p-card [data-act=join]:not([disabled])")].map((b) => b.closest("[data-id]").dataset.id).find((x) => x !== id), id);
      await p.click(`#cards [data-id="${id2}"] [data-act=join]`); await p.waitForTimeout(400);
      await p.evaluate(() => { const t = JSON.parse(localStorage.getItem("spotme_then")); t.at -= 31 * 60e3; localStorage.setItem("spotme_then", JSON.stringify(t)); });
      await p.fill("#sEmail", "test@example.com"); await p.click("#signinSubmit"); await p.waitForTimeout(900);
      assert.equal(await p.evaluate(() => document.querySelectorAll("#cards .p-offer").length), 0, "no offer after 30 minutes");
      assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem("spotme_demo_v1")).partners.some((r) => r.session_id === id && r.lifter_id === "me"), id2), false, "nothing sent");
      noErrors(p);
    });
    await check("scan#114 Log, while signed out, opens the log sheet once you're in", async () => {
      await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(300);
      if (await p.evaluate(() => document.querySelector("#profileSheet").open)) { await p.click("#signoutBtn"); await p.waitForTimeout(700); }
      await p.evaluate(() => document.querySelector("[data-log]")?.click()); await p.waitForTimeout(400);
      assert.match(await text(p, "#signinIntro"), /^Sign in to log a workout\./);
      await p.fill("#sEmail", "test@example.com"); await p.click("#signinSubmit"); await p.waitForTimeout(900);
      assert.equal(await p.evaluate(() => document.querySelector("#logSheet").open), true, "the log sheet reopened");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      noErrors(p);
    });
    await p.context().close();
  }
  {
    const ctx = await browser.newContext({ ...sizes.phone });
    await ctx.addInitScript(() => { Storage.prototype.setItem = function () { throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); }; });
    const p = await ctx.newPage(); p.errors = [];
    p.on("pageerror", (e) => p.errors.push(e.message));
    await p.goto(URL + "/#partners"); await p.waitForTimeout(1100);
    await check("scan#116 storage blocked: sign-in says the browser isn't saving", async () => {
      assert.ok(await count(p, "#cards .p-card") > 0, "the samples still show");
      await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400);
      await p.fill("#sEmail", "test@example.com"); await p.fill("#sName", "Chris Hall"); await p.click("#signinSubmit"); await p.waitForTimeout(700);
      assert.equal(await text(p, "#signinError"), NO_SAVE);
      assert.equal(await p.evaluate(() => document.querySelector("#signinSheet").open), true, "the sheet stays, with the reason");
      assert.equal(await text(p, "#acctBtn"), "Sign in");
      assert.doesNotMatch(await text(p, "#toast"), /Signed in/);
      await shot(p, "phone-signin-storage-blocked");
      assert.deepEqual(p.errors, []);
    });
    await ctx.close();
  }
  /* scan #116: storage fills up after sign-in. What the page keeps for itself (the demo's auto-accepted request) must win
     over the older copy the browser still holds. */
  {
    const p = await open(browser, "phone");
    await signIn(p);
    await check("scan#116 storage full: a change kept in the page shows, not the older stored copy", async () => {
      const r = await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        await api.keep("h1");   // G7: Maya keeps back after 2.5 s
        const real = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { if (k === "spotme_demo_v1") { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; } return real.call(this, k, v); };
        await new Promise((ok) => setTimeout(ok, 3000));   // the demo says yes after 2.5 s
        const c = await api.connections();
        Storage.prototype.setItem = real;
        return { connected: c.connected.map((m) => m.id), outgoing: c.outgoing.map((m) => m.id) };
      });
      assert.ok(r.connected.includes("h1"), "accepted: " + JSON.stringify(r));
      assert.ok(!r.outgoing.includes("h1"));
      noErrors(p);
    });
    await p.context().close();
  }
  {
    const p = await open(browser, "small");
    await signIn(p);
    const LONG = "PowerhouseGymAndFitnessCenterOfGreaterSouthernCaliforniaXYZ".slice(0, 60);
    await check("scan#96 a 60-character gym name: no sideways scroll at 320", async () => {
      await go(p, "partners");
      await p.click("#postBtn"); await p.waitForTimeout(300);
      await pickGym(p, "#pGym", LONG, "Use"); await p.click("#pFocus .chip >> nth=0");
      await p.click("#postSubmit"); await p.waitForTimeout(600);
      assert.equal(await text(p, "#postError"), "");
      await p.evaluate((LONG) => {   // a sample session and a sample member's workout at the same long-named gym
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        db.sessions.find((x) => x.host.id !== "me").gym = LONG;
        db.workouts.filter((w) => w.author === "h2").forEach((w) => { w.gym = LONG; });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      }, LONG);
      await p.reload(); await p.waitForTimeout(1000);
      for (const v of ["feed", "partners", "sessions", "you"]) { await go(p, v); await p.waitForTimeout(300); await noHScroll(p); }
      await go(p, "sessions"); await shot(p, "small-long-gym-sessions");
      await go(p, "partners"); await shot(p, "small-long-gym-partners");
      await p.evaluate(() => document.querySelector('#cards [data-member="h2"], [data-member="h2"]')?.click()); await p.waitForTimeout(900);
      assert.equal(await p.evaluate(() => document.querySelector("#memberSheet").open), true);
      assert.ok(await p.evaluate(() => { const d = document.querySelector("#memberSheet"); return d.scrollWidth <= d.clientWidth + 1; }), "the member sheet scrolls sideways");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("scan#97 leaderboard rows at 320: the name column isn't squashed", async () => {
      await go(p, "feed"); await p.click("#feedTabs [data-tab=boards]"); await p.waitForTimeout(700);
      const w = await p.evaluate(() => Math.min(...[...document.querySelectorAll("#lbList .lb-row:not(.lb-note) .lb-name")].map((e) => e.getBoundingClientRect().width)));
      assert.ok(w >= 150, `name column ${w}px`);
      await noHScroll(p);
      await shot(p, "small-leaderboard");
      await p.click("#feedTabs [data-tab=feed]"); await p.waitForTimeout(300);
    });
    await check("scan#98 the comment box and Post sit fully inside the workout sheet", async () => {
      await go(p, "feed"); await p.waitForTimeout(400);
      await p.evaluate(() => document.querySelector("#feedList [data-wact=open]")?.click()); await p.waitForTimeout(800);
      const r = await p.evaluate(() => { const d = document.querySelector("#workoutSheet").getBoundingClientRect(), b = document.querySelector("#wcSend").getBoundingClientRect(), f = document.querySelector("#wcText").getBoundingClientRect(); return { d: d.bottom, b: b.bottom, f: f.bottom }; });
      assert.ok(r.b <= r.d + 0.5 && r.f <= r.d + 0.5, `cut off: sheet ends ${r.d}, Post ${r.b}, field ${r.f}`);
      await shot(p, "small-workout-comment");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      noErrors(p);
    });
    await p.context().close();
  }
  {
    const n = {};
    const reply = (_path, body) => { n[body.action] = (n[body.action] || 0) + 1; return null; };
    const p = await openLive(browser, "phone", "#feed", { reply });
    await check("scan#23 live: one page load asks for the board and the review wall once each", async () => {
      assert.equal(n.board, 1, `board ×${n.board}`);
      assert.equal(n.reviews_wall, 1, `reviews_wall ×${n.reviews_wall}`);
    });
    await check("scan#4 live: back after 30 s, or into Partners after 30 s, reloads the board; a quick return doesn't", async () => {
      const show = () => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      const b0 = n.board;
      await show(); await p.waitForTimeout(300);
      assert.equal(n.board, b0, "a return within 30 s uses what's on screen");
      await p.clock.setFixedTime(new Date(Date.now() + 31000));
      await show(); await p.waitForTimeout(500);
      assert.equal(n.board, b0 + 1, "reloaded on return");
      await p.clock.setFixedTime(new Date(Date.now() + 62000));
      await go(p, "partners"); await p.waitForTimeout(400);
      assert.equal(n.board, b0 + 2, "reloaded on entering Partners");
      noErrors(p);
    });
    await p.context().close();
  }
  /* scan #23: an open message thread polls the thread every 5 s and nothing else (the counts only when the thread changes) */
  {
    const n = {}; let counting = false;
    const pal = { id: "u2", name: "Sam R.", level: "intermediate", connection: "connected" };
    const reply = (_path, body) => {
      if (counting) n[body.action] = (n[body.action] || 0) + 1;
      return body.action === "board" ? { sessions: [], me: { id: "m1", name: "Jane D.", level: "intermediate", stats: {} } }
        : body.action === "connections" ? { incoming: [], outgoing: [], connected: [pal] }
        : body.action === "sessions" ? { answer: [], locked: [], waiting: [], chats: [], recent: [], partners: [{ person: pal, offered: false, unread: 0, last: null, since: null, at: null }] }
        : body.action === "thread" ? { member: pal, connected: true, messages: [] } : MEMBER_EMPTY[body.action] || null;
    };
    const init = () => { localStorage.setItem("spotme_auth", JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 3600e3 })); localStorage.setItem("spotme_known", "1"); };
    const p = await openLive(browser, "phone", "#sessions", { reply, init });
    await check("scan#23 live: an open thread polls only the thread", async () => {
      await p.waitForSelector("#ptList [data-msg]", { timeout: 5000 });
      counting = true;
      await p.evaluate(() => document.querySelector("#ptList [data-msg]")?.click());
      await p.waitForTimeout(11000);
      assert.equal(await p.evaluate(() => document.querySelector("#msgSheet").open), true, "the thread is open");
      assert.ok((n.thread || 0) >= 3, `thread ×${n.thread}`);
      assert.ok((n.connections || 0) <= 1, `connections ×${n.connections}`);
      assert.ok((n.inbox || 0) <= 1, `inbox ×${n.inbox}`);
      noErrors(p);
    });
    await p.context().close();
  }
  /* scan #1: the Home Screen app is often closed while the member reads the email. Reopened, sign-in asks for the code
     (sent from here in the last hour); and a second send that the auth server refuses (429: one just went) asks for it too. */
  for (const size of ["small", "phone"]) {
    const verify = []; let me = null, otpStatus = 200;
    const reply = (path, body) => path.endsWith("/auth/v1/otp") ? (otpStatus === 200 ? {} : { __status: otpStatus, msg: "rate limited" })
      : path.endsWith("/auth/v1/verify") ? (verify.push(body), me = { id: "m9", name: "Jane D.", level: "intermediate", stats: {} }, { access_token: "code-access", refresh_token: "code-refresh", expires_in: 3600 })
      : body.action === "board" ? { sessions: [], me } : me ? MEMBER_EMPTY[body.action] || null : null;
    const p = await openLive(browser, size, "#feed", { reply });
    const openIt = async () => { await p.evaluate(() => document.querySelector("[data-open-signin]")?.click()); await p.waitForTimeout(400); };
    await check(`${size}: scan#1 a reload keeps the code field`, async () => {
      await openIt();
      await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
      assert.equal(await p.isVisible("#sCode"), true);
      await p.reload(); await p.waitForTimeout(1100);
      await openIt();
      assert.equal(await p.isVisible("#sCode"), true, "the code field after a reload");
      assert.equal(await p.isVisible("#sEmail"), false);
      assert.equal(await text(p, "#signinError"), "Type the code we sent to jane@example.com. Or send a new one.");
      await shot(p, `${size}-signin-code-after-reload`);
      await p.fill("#sCode", "123456"); await p.click("#signinSubmit"); await p.waitForTimeout(900);
      assert.deepEqual(verify.at(-1), { type: "email", email: "jane@example.com", token: "123456" });
      assert.equal(await p.evaluate(() => document.querySelector("#signinSheet").open), false, "signed in");
      assert.equal(await p.evaluate(() => localStorage.getItem("spotme_signin_email")), null, "the email isn't kept after sign-in");
      await noHScroll(p); noErrors(p);
    });
    await check(`${size}: scan#1 a send refused with 429 asks for the code that already went`, async () => {
      await p.evaluate(() => { localStorage.clear(); });
      me = null; otpStatus = 429;
      await p.reload(); await p.waitForTimeout(1100);
      await openIt();
      assert.equal(await p.isVisible("#sEmail"), true, "nothing pending: the email field");
      await p.fill("#sEmail", "jane@example.com"); await p.fill("#sName", "Jane D."); await p.click("#signinSubmit"); await p.waitForTimeout(500);
      assert.equal(await p.isVisible("#sCode"), true, "the code field");
      assert.equal(await text(p, "#signinError"), "An email was just sent to jane@example.com. Type its code here.");
      assert.equal(await p.getAttribute("#signinError", "class"), "form-ok");
      p.errors = p.errors.filter((e) => !/status of 429/.test(e));
      await noHScroll(p); noErrors(p);
    });
    await check(`${size}: scan#1 a send that fails (not 429) leaves no code to wait for`, async () => {
      otpStatus = 500;
      await p.evaluate(() => document.querySelector("#signinAgain")?.click());
      await p.fill("#sEmail", "other@example.com"); await p.click("#signinSubmit"); await p.waitForTimeout(500);
      assert.equal(await text(p, "#signinError"), "Couldn't send the email just now. Try again in a minute.");
      assert.equal(await p.evaluate(() => localStorage.getItem("spotme_signin_email")), null);
      p.errors = p.errors.filter((e) => !/status of 500/.test(e));
      noErrors(p);
    });
    await p.context().close();
  }
  /* 8d. Slice G2: the gym picker (GYMS_CONNECT_SPEC 3) on Partners and Post, sample gyms, the demo store upgrade */
  {
    const p = await open(browser, "phone");
    const reqs = []; p.on("request", (r) => reqs.push(r.url() + " " + (r.postData() || "")));
    const rows = () => p.$$eval("#gpList [role=option]", (a) => a.map((o) => o.querySelector(".gp-name").textContent.replace(/\s+/g, " ").trim()));
    await check("GC-E1 (picker half) signed out, Partners: the gym button opens the picker with the field focused; a pick closes it, the button shows the gym, the list redraws, no sign-in", async () => {
      await go(p, "partners");
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      assert.equal(await p.evaluate(() => document.activeElement.id), "gpInput", "the field has focus");
      const short = await p.$$eval("#gpList [role=option]", (a) => a.length);
      assert.ok(short <= 13, `the short list is short: ${short} rows`);
      await shot(p, "phone-gym-picker-short");
      await p.fill("#gpInput", "eos ana"); await p.waitForTimeout(450);
      assert.match((await rows())[0], /^EoS Fitness Anaheim/);
      assert.match(await text(p, "#gpStatus"), /^\d+ gyms?$/);
      await shot(p, "phone-gym-picker-typing");
      await p.locator("#gpList [role=option]").first().click(); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => document.querySelector("#gymSheet").open), false);
      assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Anaheim");
      assert.equal(await p.evaluate(() => document.activeElement.id), "gymPick", "focus returns to the button");
      assert.equal(await p.evaluate(() => document.querySelector("#signinSheet").open), false, "no sign-in asked");
      assert.equal(await count(p, "#cards .p-card[data-sec=at]"), 0, "no sample session sits at a real gym");
      assert.match(await text(p, "#cards .bd-empty"), /Nobody's posted at EoS Fitness · Anaheim yet\./);
      await shot(p, "phone-partners-real-gym");
    });
    await check("GC-E3 keyboard: Down, Down, Enter picks the second row; Escape clears; a second Escape closes and focus returns", async () => {
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "eos ana"); await p.waitForTimeout(200);
      const two = await rows();
      await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown");
      assert.equal(await p.getAttribute("#gpInput", "aria-activedescendant"), "gpo-1");
      await p.keyboard.press("Enter"); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => document.querySelector("#gymSheet").open), false);
      assert.match(two[1], /^EoS Fitness Santa Ana/); assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Santa Ana");
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.focus("#gpInput"); await p.keyboard.type("zzz");
      await p.keyboard.press("Escape"); await p.waitForTimeout(200);
      assert.equal(await p.inputValue("#gpInput"), ""); assert.equal(await p.evaluate(() => document.querySelector("#gymSheet").open), true, "the first Escape only clears");
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => document.querySelector("#gymSheet").open), false);
      assert.equal(await p.evaluate(() => document.activeElement.id), "gymPick");
      assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Santa Ana", "a cancel changes nothing");
    });
    await check("GC-E7 (partners) no Use row on Partners; a typo is forgiven as Closest matches; an unknown zip says so", async () => {
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "barbell annex"); await p.waitForTimeout(500);
      assert.equal(await count(p, ".gp-use"), 0);
      assert.match(await text(p, "#gpStatus"), /No gym in our list matches “barbell annex”/);
      await p.fill("#gpInput", "anahiem"); await p.waitForTimeout(500);
      assert.equal(await text(p, "#gpStatus"), "Closest matches");
      await p.fill("#gpInput", "99999"); await p.waitForTimeout(500);
      assert.match(await text(p, "#gpMsg"), /We don't know that zip/);
      await p.fill("#gpInput", "92806"); await p.waitForTimeout(500);
      assert.match(await text(p, ".gp-sec-h"), /Near 92806/i);
      await p.click("#gpCancel"); await p.waitForTimeout(300);
    });
    await check("GC-E1 a sample gym shows its sample sessions, each row labelled Sample", async () => {
      await pickGym(p, "#gymPick", "", "Sample Barbell Club");
      const r = await p.$$eval("#cards .p-card[data-sec=at]", (a) => a.map((c) => c.textContent));
      assert.ok(r.length > 0 && r.every((t) => /Sample Barbell Club · Demo City/.test(t) && /Sample/.test(t)));
    });
    await check("GC-E4 privacy: nothing about where you are was stored or sent", async () => {
      assert.ok(!reqs.some((r) => /33\.8|117\.8/.test(r)), "no coordinate in any request");
      noErrors(p);
    });
    await check("GC-E8 Post with a gym viewed: prefilled; Change opens the picker; Use “…” for an unlisted gym; a chain is never typed text; posting puts the label on my card", async () => {
      await signIn(p);
      await go(p, "partners"); await pickGym(p, "#gymPick", "", "Sample Rec Center");
      await p.click("#postBtn"); await p.waitForTimeout(400);
      assert.equal(await text(p, "#pGymName"), "Sample Rec Center · Demo Town", "prefilled with the gym on Partners");
      await shot(p, "phone-post-gym-prefilled");
      await p.click("#pGym"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "24 Hour Fitness"); await p.waitForTimeout(500);
      assert.equal(await text(p, "#gpMsg .gp-alert"), "Which 24 Hour Fitness? Pick yours from the list.");
      assert.equal(await count(p, ".gp-use"), 0, "no Use row for a chain's name");
      await p.fill("#gpInput", "barbell annex"); await p.waitForTimeout(500);
      assert.equal(await text(p, ".gp-use .gp-name"), "Use “barbell annex”");
      await shot(p, "phone-gym-picker-use");
      await p.click(".gp-use"); await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => document.querySelector("#postSheet").open), true, "the post sheet stays open under it");
      assert.equal(await text(p, "#pGymName"), "barbell annex"); assert.equal(await text(p, "#pGymSub"), "Not in our list · saved as typed");
      await pickGym(p, "#pGym", "eos santa ana");
      assert.equal(await text(p, "#pGymName"), "EoS Fitness · Santa Ana"); assert.equal(await text(p, "#pGymSub"), "Santa Ana · 1501 N Tustin Ave");
      await shot(p, "phone-post-gym-picked");
      await p.click('#pFocus [data-focus="Legs"]'); await p.click("#postSubmit"); await p.waitForTimeout(700);
      assert.equal(await text(p, "#postError"), "");
      const mine = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); return db.sessions.filter((s) => s.host.id === db.me.id && !s.sample).map((s) => [s.gym, s.gym_id, s.gym_key]); });
      assert.deepEqual(mine.at(-1), ["EoS Fitness · Santa Ana", "g00py", "id:g00py"]);
      await go(p, "sessions");
      assert.match(await text(p, "#mineCards .s-card.is-mine .s-gym"), /EoS Fitness · Santa Ana/);
      await p.click("#postBtn").catch(() => {});
      noErrors(p);
    });
    await p.context().close();
  }
  {
    const p = await open(browser, "small");
    await check("GC-E2 the picker at 320 x 568: no sideways scroll, every row at least 44 px, nothing clipped", async () => {
      await go(p, "partners");
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      for (const q of ["", "fitness", "24 hour fitness irvine"]) {
        await p.fill("#gpInput", q); await p.waitForTimeout(450);
        const m = await p.evaluate(() => {
          const d = document.querySelector("#gymSheet"), rs = [...d.querySelectorAll(".gp-row")];
          return { n: rs.length, low: rs.map((r) => r.getBoundingClientRect().height).filter((h) => h < 44), wide: rs.filter((r) => r.scrollWidth > r.clientWidth + 1).length,
            sheet: d.scrollWidth <= d.clientWidth + 1, list: document.querySelector(".gp-scroll").scrollWidth <= document.querySelector(".gp-scroll").clientWidth + 1 };
        });
        assert.ok(m.n > 0, `rows for "${q}"`); assert.deepEqual(m.low, [], `rows under 44px for "${q}"`); assert.equal(m.wide, 0, `rows clipped for "${q}"`);
        assert.ok(m.sheet && m.list, `sideways scroll for "${q}"`);
      }
      await shot(p, "small-gym-picker");
      await noHScroll(p); noErrors(p);
    });
    await p.context().close();
  }
  for (const [name, grant] of [["GC-E4 Near me allowed: NEAREST TO YOU with rising miles; no coordinate stored or sent", true], ["GC-E5 Near me denied: the sentence is inside the sheet, search still works, no toast", false]]) {
    const ctx = await browser.newContext({ ...sizes.phone, serviceWorkers: "block", geolocation: { latitude: 33.8366, longitude: -117.8877 }, ...(grant ? { permissions: ["geolocation"] } : {}) });
    if (!grant) await ctx.clearPermissions();
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    const sent = []; p.on("request", (r) => sent.push(r.url() + " " + (r.postData() || "")));
    if (!grant) await p.addInitScript(() => { navigator.geolocation.getCurrentPosition = (_ok, fail) => setTimeout(() => fail({ code: 1, message: "denied" }), 50); });
    await p.goto(URL + "/#partners"); await p.waitForTimeout(1300);
    await check(name, async () => {
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.click("#gpNear"); await p.waitForTimeout(800);
      if (grant) {
        const sec = await p.$$eval(".gp-sec", (a) => a.map((s) => [s.getAttribute("aria-label"), [...s.querySelectorAll(".gp-dist")].map((d) => parseFloat(d.textContent))]));
        const near = sec.find(([h]) => h === "Nearest to you");
        assert.ok(near && near[1].length >= 3, "a NEAREST TO YOU section");
        assert.deepEqual(near[1], [...near[1]].sort((a, b) => a - b), "rising miles");
        assert.ok(near[1][0] < 2, `the nearest is ${near[1][0]} mi`);
        assert.equal(await text(p, "#gpStatus"), "Sorted by distance. Your location stays on this phone.");
        await shot(p, "phone-gym-picker-near-me");
        const stored = await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
        assert.ok(!/33\.8|117\.8/.test(stored), "no coordinate in storage");
        await p.locator("#gpList [role=option]").filter({ hasText: "mi" }).first().click(); await p.waitForTimeout(300);
        assert.ok(!sent.some((r) => /33\.8|117\.8/.test(r)), "no coordinate in any request");
      } else {
        assert.match(await text(p, "#gpMsg"), /Location is off for Spot Me/);
        await p.fill("#gpInput", "eos"); await p.waitForTimeout(450);
        assert.ok(await count(p, "#gpList [role=option]") > 3, "search still works");
        assert.equal(await p.evaluate(() => document.querySelector("#toast").classList.contains("is-on")), false, "the toast isn't used");
      }
      assert.deepEqual(p.errors, []);
    });
    await ctx.close();
  }
  {   /* LK2c: my post at a sample gym: the instant hint, the toast, two sample people ask to join, my card says so */
    const p = await open(browser, "phone");
    await signIn(p);
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    await check("LS D33 the post sheet says when a post will be instant (under 2 hours away), and not otherwise", async () => {
      await go(p, "partners"); await p.click("#postBtn"); await p.waitForTimeout(400);
      if (!(await p.$("#pDays [data-day]"))) throw new Error("no day strip");
      await p.click("#pDays [data-day]:nth-child(1)");
      // only times under 2 hours away (the list starts at 4 AM, so just after midnight there are none)
      const soon = await p.$$eval("#pTime option", (a) => { const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
        return a.map((o) => o.value).filter((v) => v && Number(v) - now > 0 && Number(v) - now < 120); });
      if (soon.length) {
        await p.selectOption("#pTime", soon[0]); await p.dispatchEvent("#pTime", "change");
        await p.click('#pFocus [data-focus="Legs"]');
        assert.equal(await p.isVisible("#pInstantHint"), true, "the first time today is under 2 hours away");
        assert.equal(await text(p, "#pInstantHint"), "Starts within 2 hours: the first person to tap Spot me gets the spot.");
        await shot(p, "lk2c-390-post-instant-hint");
      }
      await p.click("#pDays [data-day]:nth-child(3)"); await p.selectOption("#pTime", String(18 * 60)); await p.dispatchEvent("#pTime", "change");
      await p.click('#pFocus [data-focus="Legs"]');
      assert.equal(await p.isVisible("#pInstantHint"), false, "two days out takes requests");
    });
    await check("LK2c my post at a sample gym: the toast promises no email, two sample members ask, my card says 2 people want in", async () => {
      if ((await p.textContent("#pGymName")).trim() !== "Sample Barbell Club · Demo City") await pickGym(p, "#pGym", "", "Sample Barbell Club");
      await p.click("#postSubmit"); await p.waitForTimeout(500);
      assert.match(await text(p, "#toast"), /^Posted\. Two sample members will ask to join in a moment\.$/);
      await p.waitForTimeout(1600); await go(p, "partners");
      assert.match(await text(p, "#cards .s-card.is-mine"), /2 people want in/);
      await p.$eval("#cards .s-card.is-mine", (el) => el.scrollIntoView({ block: "center" }));
      await shot(p, "lk2c-390-own-card-requests");
      const box = await p.evaluate(async () => (await (await import(new URL("js/api.js", location.href).href)).api.sessions()).answer.map((a) => a.from.name));
      assert.deepEqual(box.sort(), ["Rhea K.", "Sam O."]);
      await noHScroll(p); noErrors(p);
    });
    await check("scan#66 the demo's report toast promises no moderator", async () => {
      await go(p, "partners");
      await p.locator("#cards .p-card [data-act=report]").first().click(); await p.waitForTimeout(400);
      await p.locator("#rReason [role=radio]").first().click();
      await p.click("#reportSheet button[type=submit]"); await p.waitForTimeout(500);
      assert.equal(await text(p, "#toast"), "Thanks. In the demo, reports stay on this phone.");
    });
    await p.context().close();
  }
  {   /* LK2d: Sessions is the inbox. Requests arrive as cards, Lock in makes a Locked in card, one coral at every step */
    const p = await open(browser, "phone");
    await signIn(p);
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const corals = () => p.$$eval("#view-mine .btn-brand", (a) => a.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    const oneCoral = async (what) => { const c = await corals(); assert.equal(c.length, 1, `${what}: corals ${JSON.stringify(c)}`); return c[0]; };
    const tab = async () => p.$eval(".bottom-nav [data-todo-count]", (el) => ({ shown: !el.hidden && el.getClientRects().length > 0, text: el.textContent, dot: el.classList.contains("is-dot"), label: el.closest("a").getAttribute("aria-label") || "" }));
    const waitTab = async (ok, ms = 5000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await tab(); if (ok(v)) return v; await p.waitForTimeout(200); } return v; };
    const row = (id) => `#cards .p-card[data-id="${id}"]`;
    const spotMe = async (id) => {
      await go(p, "partners");
      while (!(await p.$(row(id))) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      await p.click(`${row(id)} [data-act=join]`); await p.waitForTimeout(300);
      if (await p.isVisible("#confirmSheet[open]")) { await p.click("#confirmYes"); await p.waitForTimeout(300); }
    };
    await check("LS e2e#20 the Sessions tab shows a dot when there is only news (Maya locked me in), and nothing two seconds after Sessions opens", async () => {
      await spotMe("s1");
      const t = Date.now(); while (Date.now() - t < 4000 && !/Locked in/.test(await text(p, row("s1")))) await p.waitForTimeout(150);
      const v = await waitTab((x) => x.shown && x.dot);
      assert.ok(v.shown && v.dot && v.text === "", `a dot, no number: ${JSON.stringify(v)}`);
      assert.equal(v.label, "Sessions, New in Sessions");
      await go(p, "sessions");
      assert.ok(await count(p, "#recentList .nw-dot.is-new") >= 1, "Recently marks the unread line");
      assert.match(await text(p, "#recentList"), /Maya L\. locked you in · Legs · .* ago|Maya L\. locked you in · Legs · .*just now/);
      await shot(p, "lk2d-390-recently-unread");
      await p.waitForTimeout(2600);
      assert.equal((await tab()).shown, false, "the dot goes once the news has been seen");
      assert.equal(await count(p, "#recentList .nw-dot.is-new"), 0);
    });
    await check("LK2d Sessions: a Locked in card (title, countdown, Add to calendar as bone, Can't make it asked in place); Keep my spot puts it back", async () => {
      const c = '#lockedList .lk-card[data-id="s1"]';
      assert.match(await text(p, `${c} .lk-title`), /^Legs with Maya L\.(, Ana T\.)? Sample$/, "everyone locked in, and Sample");
      assert.match(await text(p, `${c} .gate-count`), /^(\d+ h \d{2}|\d+ d \d+ h)$/, "the countdown in the gate's plate");
      assert.equal(await text(p, `${c} .gate-unit`), "to go");
      assert.match(await p.getAttribute(`${c} [data-act=cal]`, "class"), /btn-primary/);
      await p.click(`${c} [data-act=out]`); await p.waitForTimeout(200);
      assert.match(await text(p, `${c} .lk-out`), /^Can't make it\? Your spot opens up again\. Tell Maya L\. why \(optional\) Not feeling well Work came up Can't get there Tweaked something Plans changed Something else Yes, I can't make it Keep my spot$/);
      await shot(p, "lk2d-390-cant-make-it");
      await p.click(`${c} [data-act=out-no]`); await p.waitForTimeout(200);
      assert.equal(await count(p, `${c} .lk-out`), 0); assert.equal(await count(p, `${c} [data-act=out]`), 1);
    });
    await check("LK2d Waiting: a request I sent is a row with Withdraw (it leaves, the board row is back to Spot me); Demo: let it run out tells me Jonah didn't answer", async () => {
      await spotMe("s5"); await go(p, "sessions");
      const w = '#waitingList .wt-row[data-id="s5"]';
      assert.match(await text(p, w), /^Asked to join Jonah R\.'s \S.* · closes \d{1,2}:\d{2} (AM|PM) Sample Withdraw Demo: let it run out$/);
      assert.match(await text(p, "#waitingHead"), /^Waiting · 1$/);
      await shot(p, "lk2d-390-waiting");
      await p.click(`${w} [data-act=withdraw]`); await p.waitForTimeout(900);
      assert.match(await text(p, "#toast"), /^Request withdrawn\.$/);
      assert.equal(await count(p, w), 0); assert.equal(await p.isVisible("#waitingWrap"), false);
      await spotMe("s5"); await go(p, "sessions");
      await p.click(`${w} [data-act=runout]`); await p.waitForTimeout(900);
      assert.equal(await count(p, w), 0, "the request ran out");
      assert.match(await text(p, "#recentList"), /Jonah R\. didn't answer in time for /);
    });
    await check("LS e2e#8 + #9 + #20 my post: two sample requests arrive (Sample pills, the asked-for-1-spot line, a number on the tab); Lock in on the first → the other leaves and a Locked in card appears; one coral at every step", async () => {
      await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const { clashes, ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const mine = db.sessions.filter((s) => s.status === "open" && (s.host_id === "me" || db.partners.some((r) => r.session_id === s.id && r.lifter_id === "me" && (r.status === "locked" || r.status === "requested"))));
        let at = new Date(Math.ceil((Date.now() + 24 * 3600e3) / 3600e3) * 3600e3);
        while (mine.some((s) => clashes(s.starts_at, at))) at = new Date(at.getTime() + 3600e3);
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;   // the demo posts on the phone's clock
        await api.post({ level: "intermediate", gym: "Sample Barbell Club · Demo City", gym_id: "s0001", date: ymdIn(at, tz), start_min: minutesIn(at, tz), focus: "Legs", partners_wanted: 1, note: "" });
      });
      await p.reload(); await p.waitForTimeout(1200); await go(p, "partners");
      const v = await waitTab((x) => x.text === "2");
      assert.equal(v.text, "2", `the tab counts the requests: ${JSON.stringify(v)}`);
      assert.equal(v.label, "Sessions, 2 things need your answer");
      await go(p, "sessions");
      assert.equal(await count(p, "#answerList .rq-card"), 2);
      assert.equal(await count(p, "#answerList .rq-card .pill"), 2, "each card says Sample");
      assert.match(await text(p, "#answerList .rq-rivals"), /^2 people asked for 1 spot\. Locking one in closes the others\.$/);
      assert.match(await text(p, "#answerList .rq-card .rq-what"), /^wants to join Legs · /);
      assert.match(await text(p, "#answerList .rq-card .rq-when"), /^Closes in /);
      assert.equal(await oneCoral("requests waiting"), "Lock in");
      assert.equal(await p.$eval("#answerList .rq-card [data-act=lock]", (b) => b.classList.contains("btn-brand")), true, "the first card's Lock in is the coral");
      assert.equal(await count(p, "#mineCards .s-card.is-mine"), 1, "Your post, while nobody is locked in");
      assert.ok((await p.$eval("#answerList .rq-av", (b) => b.getBoundingClientRect().height)) >= 44, "the avatar is a 44px target");
      await shot(p, "lk2d-390-requests");
      const first = await p.$eval("#answerList .rq-card", (c) => c.dataset.who), name = await text(p, "#answerList .rq-card .rq-who .who");
      await p.click("#answerList .rq-card [data-act=lock]"); await p.waitForTimeout(900);
      assert.match(await text(p, "#toast"), new RegExp(`^Locked in with ${name.replace(/\./g, "\\.")}$`));
      assert.equal(await p.isVisible("#answerWrap"), false, "the other card left with it");
      const lk = p.locator("#lockedList .lk-card[data-role=host]");
      assert.equal(await lk.count(), 1);
      assert.match(await lk.locator(".lk-title").innerText(), new RegExp(`^Legs with ${name.replace(/\./g, "\\.")}`));
      assert.match(await lk.locator(".lk-links").innerText(), /Edit note or spots\s+Call it off/);
      assert.equal(await count(p, "#mineCards .s-card.is-mine"), 0, "Your post is gone: the Locked in card carries the session now (D45)");
      assert.ok(first);
      await oneCoral("after the lock");
      const after = await waitTab((x) => x.text !== "2" && x.text !== "1");
      assert.ok(!after.text, `the number dropped: ${JSON.stringify(after)}`);
      await shot(p, "lk2d-390-locked-host");
      await noHScroll(p);
      await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200); await noHScroll(p);
      await p.setViewportSize({ width: 390, height: 664 });
      noErrors(p);
    });
    await check("LK2d review: the names in a Locked in title are 44px targets; the demo's Call it off reads in whole sentences", async () => {
      const small = await p.$$eval("#view-mine .lk-title .who", (xs) => xs.map((x) => [x.textContent, Math.round(x.getBoundingClientRect().height)]).filter((a) => a[1] < 44));
      assert.deepEqual(small, []);
      const lk = "#lockedList .lk-card[data-role=host]", nm = await text(p, `${lk} .lk-title .who`);
      await p.click(`${lk} [data-act=calloff]`); await p.waitForTimeout(300);
      assert.equal(await text(p, "#confirmBody"), `${nm} is locked in. The session comes off for everyone.`);
      await p.click("#confirmSheet button[value=no]"); await p.waitForTimeout(300);
      assert.equal(await p.locator(lk).count(), 1, "Keep it keeps it");
    });
    // move a session on the demo's clock: starts `mins` from now, and my lock on it is an hour old (past the grace)
    const moveDemo = (sid, mins) => p.evaluate(async ([sid, mins]) => {
      const { ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
      const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
      const s = db.sessions.find((x) => x.id === sid), T = new Date(Date.now() + mins * 60000);
      Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz), start_min: minutesIn(T, s.tz) });
      for (const r of db.partners) if (r.session_id === sid && r.status === "locked") r.locked_at = new Date(Date.now() - 3600e3).toISOString();
      localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
    }, [sid, mins]);
    await check("LK2d review LK3: Can't make it inside 2 hours says it's late as soon as it opens; one yes then lets the spot go, as a late cancel", async () => {
      await moveDemo("s1", 60);
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      const c = '#lockedList .lk-card[data-id="s1"]';
      await p.click(`${c} [data-act=out]`); await p.waitForTimeout(200);
      assert.match(await text(p, `${c} .lk-out p`), /^It's less than 2 hours away\. Your spot opens up again\. Late cancellations count against your Shows up badge\.$/, "LK5: the badge clause");
      const row = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).partners.find((r) => r.session_id === "s1" && r.lifter_id === "me"));
      assert.equal(row.status, "locked", "opening the panel writes nothing");
      await shot(p, "lk2d-390-late-out");
      await p.click(`${c} [data-act=out-yes]`); await p.waitForTimeout(900);
      assert.match(await text(p, "#toast"), /^You're out\. Your spot is open again\.$/);
      assert.equal(await count(p, c), 0);
      const after = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).partners.find((r) => r.session_id === "s1" && r.lifter_id === "me"));
      assert.equal(after.late_cancel, true);
    });
    await check("LK4: a locked session inside its check-in window: I'm here is the one coral on Sessions, and the open check-in is a number on the tab (LS3.3)", async () => {
      const sid = await p.getAttribute("#lockedList .lk-card[data-role=host]", "data-id");
      await moveDemo(sid, 20);
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      assert.equal(await count(p, `#lockedList .lk-card[data-id="${sid}"]`), 1);
      await oneCoral("in the check-in window");
      assert.equal(await count(p, `#lockedList .lk-card[data-id="${sid}"] [data-act=here].btn-brand`), 1, "I'm here is the coral");
      const v = await tab();
      assert.equal(v.text, "1", `the open check-in counts: ${JSON.stringify(v)}`);
      await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200);
      await oneCoral("at 320"); await noHScroll(p);
      await p.setViewportSize({ width: 390, height: 664 });
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* GC-E14 + GC-E19 (G6): message the person you're locked in with (quick replies first), and Block from the chat header */
    const p = await open(browser, "phone");
    await signIn(p);
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const row = (id) => `#cards .p-card[data-id="${id}"]`, card = '#lockedList .lk-card[data-id="s1"]';
    const waitFor = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await p.waitForTimeout(150); } return false; };
    const bubbles = () => p.$$eval("#msgList .bubble", (a) => a.map((b) => ({ mine: b.classList.contains("mine"), text: b.textContent.replace(/\s+/g, " ").trim() })));
    await check("GC-E14 after Maya locks me in, the Locked in card has Message Maya L.; the thread opens with six quick replies in one row and no text field", async () => {
      await go(p, "partners");
      while (!(await p.$(row("s1"))) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      await p.click(`${row("s1")} [data-act=join]`); await p.waitForTimeout(300);
      if (await p.isVisible("#confirmSheet[open]")) { await p.click("#confirmYes"); await p.waitForTimeout(300); }
      assert.ok(await waitFor(async () => /Locked in/.test(await text(p, row("s1")))), "Maya locked me in");
      await go(p, "sessions");
      const link = p.locator(`${card} [data-act=msg-session][data-msg=h1]`);
      assert.match(await link.first().textContent(), /^\s*Message Maya L\./);
      await shot(p, "g6-390-locked-in-message");
      await link.first().click(); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#msgSheet").open), true);
      assert.match(await text(p, "#msgName"), /^Maya L\./);
      assert.match(await text(p, "#msgSub"), /^Legs · /);
      assert.equal(await count(p, "#msgQuick .qr-chip"), 6);
      const tops = await p.$$eval("#msgQuick .qr-chip", (a) => a.map((b) => Math.round(b.getBoundingClientRect().top)));
      assert.equal(new Set(tops).size, 1, "one row of chips");
      const h = await p.$$eval("#msgQuick .qr-chip", (a) => Math.min(...a.map((b) => b.getBoundingClientRect().height)));
      assert.ok(h >= 44, `chips are ${h}px tall`);
      assert.equal(await p.isVisible("#msgForm"), false, "no text field before Maya answers");
      assert.match(await text(p, "#msgHint"), /^Quick replies until Maya L\. answers\.$/);
      assert.match(await text(p, "#msgBlockBtn"), /^Block or report$/);
      await shot(p, "g6-390-chat-quick");
    });
    await check("GC-E14 tap a quick reply: Maya's reply arrives, then the field appears; a phone number shows the partners-you-keep sentence and nothing is sent", async () => {
      await p.click("#msgQuick [data-quick=on_way]");
      assert.ok(await waitFor(async () => (await bubbles()).some((b) => !b.mine)), "Maya answered");
      const b = await bubbles();
      assert.match(b[0].text, /On my way\./); assert.ok(b[0].mine);
      assert.match(b[b.length - 1].text, /Sounds good\. See you there\./);
      assert.ok(await waitFor(() => p.isVisible("#msgForm")), "the field appears once she's answered");
      await shot(p, "g6-390-chat-field");
      const n = (await bubbles()).length;
      await p.fill("#msgForm textarea", "text me on 949 555 0134");
      await p.click("#msgForm button[type=submit]"); await p.waitForTimeout(500);
      assert.match(await text(p, "#msgError"), /^Take out "949 555 0134"\. Contact details are for partners you keep\.$/);
      assert.equal(await p.isVisible("#msgError"), true, "the sentence is inside the sheet");
      assert.equal((await bubbles()).length, n, "nothing sent");
      await shot(p, "g6-390-chat-contact");
      await p.fill("#msgForm textarea", "");
      noErrors(p);
    });
    await check("GC-E14 at 320 wide with a 260px keyboard stand-in and the field focused: chips one line, the latest bubble fully visible, no sideways scroll", async () => {
      await p.setViewportSize({ width: 320, height: 568 - 260 }); await p.waitForTimeout(300);
      await p.focus("#msgForm textarea"); await p.waitForTimeout(300);
      const tops = await p.$$eval("#msgQuick .qr-chip", (a) => a.map((b) => Math.round(b.getBoundingClientRect().top)));
      assert.equal(new Set(tops).size, 1, "one row of chips");
      const v = await p.evaluate(() => {
        const list = document.querySelector("#msgList"), last = [...list.querySelectorAll(".bubble")].pop();
        const r = last.getBoundingClientRect(), l = list.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, lt: Math.max(0, l.top), lb: Math.min(innerHeight, l.bottom), sw: document.documentElement.scrollWidth, iw: innerWidth };
      });
      assert.ok(v.top >= v.lt - 1 && v.bottom <= v.lb + 1, `latest bubble ${v.top}-${v.bottom} in ${v.lt}-${v.lb}`);
      assert.ok(v.sw <= v.iw, `no sideways scroll (${v.sw} > ${v.iw})`);
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(300);
    });
    await check("G6 review: at T+31 (the Locked in card is gone) Sessions still has Message Maya L. under Session chat; it opens the session chat and Thanks for the session. goes; 320 wide, no sideways scroll", async () => {
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await go(p, "sessions");
      await p.click(`${card} [data-act=jump-end]`); await p.waitForTimeout(600);   // the demo's start moves to 31 minutes ago
      assert.equal(await count(p, card), 0, "the Locked in card has left Sessions");
      assert.equal(await p.isVisible("#chatAfterWrap"), true);
      const link = p.locator("#chatAfterList [data-msg=h1]");
      assert.match(await link.textContent(), /^\s*Message Maya L\./);
      assert.match(await text(p, "#chatAfterList"), /^Legs with Maya L\. Sample · open until \d{1,2}:\d\d [AP]M/);
      const h = await link.evaluate((b) => b.getBoundingClientRect().height);
      assert.ok(h >= 44, `the link is ${h}px tall`);
      await shot(p, "g6r-390-session-chat-after");
      await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(200);
      await noHScroll(p); await shot(p, "g6r-320-session-chat-after");
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(200);
      await link.click(); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => document.querySelector("#msgSheet").open), true);
      assert.match(await text(p, "#msgSub"), /^Legs · /);
      assert.equal(await p.isVisible("#msgClosed"), false, "still open");
      const n = (await bubbles()).length;
      await p.click("#msgQuick [data-quick=thanks]");
      assert.ok(await waitFor(async () => (await bubbles()).length === n + 1), "sent");
      assert.match((await bubbles()).at(-1).text, /Thanks for the session\./);
      noErrors(p);
    });
    await check("GC-E19 Block from the chat header: confirm, Maya leaves the board and Sessions; You > Privacy lists her with Open chat (closed, readable) and Unblock; Unblock lists her no more", async () => {
      await p.click("#msgBlockBtn"); await p.waitForTimeout(300);
      assert.equal(await p.isVisible("#msgBlock"), true);
      assert.match(await text(p, "#msgBlockAsk"), /Maya L\./);
      await shot(p, "g6-390-block-confirm");
      await p.click("#msgBlockYes"); await p.waitForTimeout(800);
      assert.match(await text(p, "#toast"), /^Maya L\. is blocked\.$/);
      if (await p.evaluate(() => document.querySelector("#msgSheet").open)) { await p.keyboard.press("Escape"); await p.waitForTimeout(300); }
      await go(p, "partners");
      while (await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      assert.equal(await count(p, row("s1")), 0, "Maya's session left the board");
      assert.doesNotMatch(await text(p, "#cards"), /Maya L\./, "board");
      await go(p, "sessions");
      assert.equal(await count(p, card), 0, "no Locked in card with Maya");
      for (const sel of ["#answerList", "#lockedList", "#waitingList", "#chatAfterList", "#recentList"]) assert.doesNotMatch(await text(p, sel), /Maya L\./, sel);   // past Test Day results and reviews stay: they happened
      assert.doesNotMatch(await text(p, "#ptList"), /Maya L\./, "not under PARTNERS");
      await go(p, "you");
      await p.click("[data-open-profile-btn]"); await p.waitForTimeout(600);
      await waitFor(async () => (await text(p, "#blockList")) !== "");
      assert.match(await text(p, "#blockList"), /^Maya L\. Sample ?Open chat ?Unblock$/);
      await p.evaluate(() => document.querySelector("#privacyBox").scrollIntoView({ block: "center" })); await shot(p, "g6-390-privacy-blocked");
      for (const b of await p.$$("#blockList button")) { const r = await b.boundingBox(); assert.ok(r.height >= 44, `${await b.textContent()} is ${r.height}px tall`); }
      await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(200);
      await noHScroll(p); await shot(p, "g6r-320-privacy-blocked");
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(200);
      await p.click("#blockList [data-msg=h1]"); await p.waitForTimeout(600);
      assert.equal(await p.evaluate(() => document.querySelector("#msgSheet").open), true, "the blocker's thread opens");
      assert.ok((await bubbles()).length >= 3, "its messages are there");
      assert.equal(await p.isVisible("#msgClosed"), true, "read as closed");
      assert.match(await text(p, "#msgClosed"), /^You blocked Maya L\. Unblock in /, "one full stop after the initial");
      assert.equal(await p.isVisible("#msgForm"), false); assert.equal(await p.isVisible("#msgQuick"), false);
      assert.ok(await count(p, "#msgList .bubble:not(.mine) [data-report-msg]") > 0, "Report on her bubbles");
      await shot(p, "g6r-390-blocker-thread");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => document.querySelector("#profileSheet").open), true, "back on Privacy");
      await p.click("#blockList [data-unblock]"); await p.waitForTimeout(600);
      assert.match(await text(p, "#toast"), /^Maya L\. is unblocked\.$/);
      await waitFor(async () => (await text(p, "#blockList")) === "Nobody.");
      assert.equal(await text(p, "#blockList"), "Nobody.");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LK4: the seeded Dev session: running late, I'm here, Both here, the end of the session and its review; the now-bar */
    const p = await open(browser, "phone");
    await signIn(p, { dev: true, leo: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const card = '#lockedList .lk-card[data-id="lk-dev"]';
    const tabN = async () => Number((await p.$eval(".bottom-nav [data-todo-count]", (el) => (!el.hidden && el.getClientRects().length && !el.classList.contains("is-dot") ? el.textContent : ""))) || 0);
    const brands = (sel) => p.$$eval(sel, (a) => a.filter((b) => b.getClientRects().length).length);
    await check("LK4 seeded offsets: Dev starts 25 to 30 minutes after sign-in, Leo 115 to 120, at least 90 minutes apart", async () => {
      const at = await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); const f = (id) => Date.parse(db.sessions.find((s) => s.id === id).starts_at); return { dev: f("lk-dev"), leo: f("lk-leo"), now: Date.now() }; });
      const dev = (at.dev - at.now) / 60000, leo = (at.leo - at.now) / 60000;
      assert.ok(dev > 20 && dev <= 30, `Dev in ${dev} min`); assert.ok(leo > 110 && leo <= 120, `Leo in ${leo} min`);
      assert.ok(leo - dev >= 90, "90 minutes apart");
    });
    await check("LS e2e#25 the now-bar: one line with I'm here on Feed, Partners and You; none on Sessions; it adds no coral; no sideways scroll at 320 and 1280", async () => {
      for (const v of ["feed", "partners", "you"]) {
        await go(p, v); await p.waitForTimeout(300);
        assert.equal(await count(p, ".now-bar:not([hidden])"), 1, `#${v}: one now-bar`);
        assert.match(await text(p, "#nbLine"), /^Bench with Dev P\. · starts in \d+ min$/, `#${v}`);
        assert.equal(await text(p, "#nbBtn"), "I'm here");
        assert.equal(await p.getAttribute("#nbLine", "role"), null, "the countdown line is not a live region (re-read every 30 s)");
        const mins = (t) => t.replace(/\d+ min/, "N min");   // the line ticks each minute; the announcement was made once, maybe a minute ago
        assert.equal(mins(await text(p, "#nbLive")), mins(await text(p, "#nbLine")), "the bar is announced once, through its own status line");
        assert.equal(await brands(".now-bar .btn-brand"), 0, `#${v}: the now-bar adds no coral to the view's own`);
      }
      await p.evaluate(() => { window.__nbWrites = 0; new MutationObserver((m) => { window.__nbWrites += m.length; }).observe(document.querySelector("#nbLine"), { childList: true, characterData: true, subtree: true }); });
      await go(p, "feed"); await go(p, "partners"); await p.waitForTimeout(300);
      if (/starts in \d+ min$/.test(await text(p, "#nbLine"))) assert.ok(await p.evaluate(() => window.__nbWrites) <= 1, "a redraw with the same words leaves the line alone (at most one write, if the minute turned)");
      await go(p, "sessions");
      assert.equal(await count(p, ".now-bar:not([hidden])"), 0, "no now-bar on Sessions");
      await go(p, "feed");
      for (const w of [320, 1280]) { await p.setViewportSize({ width: w, height: 700 }); await p.waitForTimeout(250); await noHScroll(p); }
      await p.setViewportSize({ width: 390, height: 664 });
      await shot(p, "lk4-390-feed-nowbar");
    });
    await check("LS e2e#11 Running late → 5, 10, 15 chips → 10 min → Told Dev P.: 10 min late", async () => {
      await go(p, "sessions");
      await p.click(`${card} [data-act=late]`); await p.waitForTimeout(200);
      assert.deepEqual(await p.$$eval(`${card} .lk-late [data-late]`, (a) => a.map((b) => b.textContent)), ["5 min", "10 min", "15 min"]);
      for (const b of await p.$$(`${card} .lk-late .chip`)) assert.ok((await b.boundingBox()).height >= 44, "44px chips");
      await p.click(`${card} [data-late="10"]`); await p.waitForTimeout(700);
      assert.match(await text(p, `${card} .lk-told`), /^Told Dev P\.: 10 min late\. Update$/);
      const row = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).late.find((r) => r.session_id === "lk-dev" && r.lifter_id === "me"));
      assert.equal(row.minutes, 10);
      await shot(p, "lk4-390-late-told");
    });
    await check("LS e2e#10 I'm here is the coral → the You're here pill in place → shortly Both here; the tab number drops by one", async () => {
      await go(p, "sessions");
      assert.equal(await count(p, `${card} [data-act=here].btn-brand`), 1, "I'm here is the coral");
      const before = await tabN();
      assert.ok(before >= 1, `the open check-in counts: ${before}`);
      await p.evaluate(() => localStorage.removeItem("spotme.demo.fast"));   // Dev takes 2.5 s, so the here phase can be read
      await p.click(`${card} [data-act=here]`);
      await p.waitForSelector(`${card} .lk-here .pill-ok`, { timeout: 3000 });
      assert.match(await text(p, `${card} .lk-note`), /^You're here\. Waiting for Dev P\.$/, "one full stop after a short name");
      await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
      await p.waitForFunction((c) => /Both here/.test(document.querySelector(`${c} .lk-note`)?.textContent || ""), card, { timeout: 6000 });
      assert.equal(await count(p, `${card} .lk-told`), 0, "the told line goes once I'm here");
      const t = Date.now(); let after = await tabN(); while (after !== before - 1 && Date.now() - t < 4000) { await p.waitForTimeout(200); after = await tabN(); }
      assert.equal(after, before - 1, "the tab number drops by one");
      await shot(p, "lk4-390-both-here");
      noErrors(p);
    });
    await check("LS e2e#13 Demo: jump to the end → the card leaves and Review your partners lists the session", async () => {
      await p.click(`${card} [data-act=jump-end]`); await p.waitForTimeout(1200);
      assert.equal(await count(p, card), 0, "the card leaves at T+30");
      assert.equal(await count(p, '#reviewList [data-sid="lk-dev"]'), 1, "the review is open");
      await shot(p, "lk4-390-review-open");
      noErrors(p);
    });
    await check("scan#27 a started locked session stays on Sessions until 30 minutes after its start", async () => {
      await p.evaluate(async () => {
        const { ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), s = db.sessions.find((x) => x.id === "lk-leo"), T = new Date(Date.now() - 10 * 60000);
        Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz), start_min: minutesIn(T, s.tz) });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      const c = '#lockedList .lk-card[data-id="lk-leo"]';
      assert.equal(await count(p, c), 1, "still listed 10 minutes in");
      assert.equal(await p.getAttribute(c, "data-phase"), "checkin");
      assert.equal(await count(p, `${c} [data-act=out]`), 0, "no Can't make it after the start");
      noErrors(p);
    });
    await check("LS e2e#13 SPEC 5.4 over: jump to the end without checking in → the review row says Check-in closed; a session I checked in to doesn't", async () => {
      const c = '#lockedList .lk-card[data-id="lk-leo"]';
      await p.click(`${c} [data-act=jump-end]`); await p.waitForTimeout(1200);
      assert.equal(await count(p, c), 0, "the card leaves");
      assert.equal(await text(p, '#reviewList [data-sid="lk-leo"] .rv-closed'), "Check-in closed");
      assert.equal(await count(p, '#reviewList [data-sid="lk-dev"] .rv-closed'), 0, "I checked in to Dev's");
      assert.equal(await count(p, '#reviewList [data-sid="td-went"] .rv-closed'), 0, "days-old rows don't carry it");
      await noHScroll(p); await shot(p, "lk4-390-review-checkin-closed");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* G7: Keep as partner replaces Connect (GYMS_CONNECT_SPEC 5-7): GC-E15, E16, E17, E20, E21, scan #14 #122 */
    const p = await open(browser, "phone");
    await signIn(p, { samKeep: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const corals = (root) => p.$$eval(`${root} .btn-brand`, (a) => a.filter((b) => b.getClientRects().length && !b.closest("[inert]")).map((b) => b.textContent.trim()));
    const tab = () => p.$eval(".bottom-nav [data-todo-count]", (el) => ({ shown: !el.hidden && el.getClientRects().length > 0, text: el.textContent, dot: el.classList.contains("is-dot") }));
    const waitFor = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await p.waitForTimeout(150); } return false; };
    const openMember = async (id) => { await p.evaluate((id) => { const b = document.createElement("button"); b.dataset.member = id; document.querySelector("#cards").prepend(b); b.click(); b.remove(); }, id); await p.waitForTimeout(700); };
    const row = (id) => `#cards .p-card[data-id="${id}"]`;
    await check("GC-E16 GC-E20 Sam's keep offer is a NEEDS YOUR ANSWER card and a number on Sessions (Partners has no badge); Keep makes it leave and Sam shows under PARTNERS", async () => {
      await go(p, "sessions");
      const c = "#answerList .kp-row[data-keep=h3]";
      await p.waitForSelector(c, { timeout: 4000 });
      const t = await text(p, c);
      assert.match(t, /Sam O\. · Beginner Sample/); assert.match(t, /wants to keep you as a partner · trained together [A-Z][a-z]{2} \d{1,2}/); assert.match(t, /Keep Not now$/);
      assert.match(await text(p, "#answerHead, #answerWrap h2"), /answer/i);
      const v = await tab(); assert.ok(v.shown && !v.dot && /^\d+$/.test(v.text), "a number on Sessions: " + JSON.stringify(v));
      assert.equal(await count(p, "a[data-view=partners] .tab-count, #reqCount, [data-req-count]"), 0, "no badge on Partners");
      assert.ok((await corals("#view-mine")).length <= 1, "one coral");
      for (const b of await p.$$(`${c} .rq-acts .btn`)) assert.ok((await b.boundingBox()).height >= 44);
      await noHScroll(p); await shot(p, "g7-390-keep-card");
      await p.click(`${c} [data-act=keep-yes]`);
      assert.ok(await waitFor(async () => (await count(p, c)) === 0), "the card leaves");
      assert.match(await text(p, "#toast"), /^You and Sam O\. are partners now\.$/);
      assert.ok(await waitFor(async () => /Sam O\./.test(await text(p, "#ptList"))), "Sam under PARTNERS");
      const d = await tab(); assert.ok(d.shown && d.dot, "a dot for Dev's unread chat once nothing waits: " + JSON.stringify(d));
      assert.match(await text(p, "#partnersHead"), /^Partners/);
      const h = await p.$eval("#ptList .pt-row[data-who=h3]", (r) => [r.getBoundingClientRect().height, r.querySelector(".pt-act").getBoundingClientRect().height]);
      assert.ok(h[0] >= 56 && h[1] >= 44, `row ${h}`);
      for (const w of [320, 1280]) { await p.setViewportSize({ width: w, height: 700 }); await p.waitForTimeout(200); await noHScroll(p); }
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector("#partnersWrap").scrollIntoView({ block: "center" })); await shot(p, "g7-390-partners");
      noErrors(p);
    });
    await check("scan#122 #people lands on Sessions with PARTNERS in view, after a reload too", async () => {
      await p.goto(URL + "/#people"); await p.waitForTimeout(1600);
      assert.equal(await p.evaluate(() => location.hash), "#sessions");
      assert.ok(await waitFor(() => p.evaluate(() => { const r = document.querySelector("#partnersHead").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })), "PARTNERS in view");
    });
    await check("GC-E17 a stranger's profile: no Connect, no text field, exactly one coral", async () => {
      await go(p, "partners"); await openMember("h2");
      assert.match(await text(p, "#memberName"), /^Dev P\./);
      const t = await text(p, "#memberSheet");
      assert.doesNotMatch(t, /Connect/);
      assert.equal(await count(p, "#memberSheet textarea, #memberSheet input:not([type=hidden])"), 0, "no text field");
      assert.deepEqual(await corals("#memberSheet"), ["Ask to train"]);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check("GC-E15 after a session with Maya: the closed chat offers Keep; the review Done step's one coral is Keep Maya L. as a partner; she keeps back, shows under PARTNERS and Recently says so", async () => {
      await go(p, "partners");
      while (!(await p.$(row("s1"))) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      await p.click(`${row("s1")} [data-act=join]`); await p.waitForTimeout(300);
      if (await p.isVisible("#confirmSheet[open]")) { await p.click("#confirmYes"); await p.waitForTimeout(300); }
      assert.ok(await waitFor(async () => /Locked in/.test(await text(p, row("s1")))), "Maya locked me in");
      await go(p, "sessions");
      await p.click('#lockedList .lk-card[data-id="s1"] [data-act=jump-end]'); await p.waitForTimeout(1000);
      // three hours on: the session chat has closed
      await p.evaluate(async () => {
        const { ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), s = db.sessions.find((x) => x.id === "s1"), T = new Date(Date.now() - 185 * 60000);
        Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz), start_min: minutesIn(T, s.tz) });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1200);
      await p.evaluate(() => { const b = document.createElement("button"); b.dataset.msg = "h1"; document.body.append(b); b.click(); b.remove(); });
      await p.waitForSelector("#msgKeep:not([hidden])", { timeout: 4000 });
      assert.equal(await text(p, "#msgClosed"), "This chat closed after your session.");
      assert.deepEqual(await corals("#msgSheet"), ["Keep Maya L. as a partner"]);
      await shot(p, "g7-390-chat-keep");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await go(p, "sessions");
      await p.waitForSelector('#reviewList [data-sid="s1"] [data-review=h1]', { timeout: 4000 });
      await p.click('#reviewList [data-sid="s1"] [data-review=h1]'); await p.waitForTimeout(400);
      await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(300);
      await p.click("#rvSkip"); await p.waitForTimeout(300); await p.click("#rvSkip");
      await p.waitForSelector("#rvKeep:not([hidden])", { timeout: 4000 });
      assert.deepEqual(await corals("#reviewSheet"), ["Keep Maya L. as a partner"]);
      assert.equal(await text(p, "#rvAgain"), "Train with Maya L. again?");
      assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), "rvH3", "focus on the Done heading (B36)");
      for (const w of [320]) { await p.setViewportSize({ width: w, height: 640 }); await p.waitForTimeout(200); await noHScroll(p); }
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(200);
      await shot(p, "g7-390-review-keep");
      await p.click("#rvKeep");
      await p.waitForSelector("#rvKept:not([hidden])", { timeout: 3000 });
      assert.match(await text(p, "#rvKept"), /^(Offered\. Maya L\. will see it in Sessions\.|You and Maya L\. are partners now\.)$/);
      assert.equal(await count(p, "#rvKeep:not([hidden])"), 0);
      await p.click("#rvClose"); await p.waitForTimeout(300);
      await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      assert.ok(await waitFor(async () => /Maya L\./.test(await text(p, "#ptList"))), "Maya under PARTNERS");
      assert.match(await text(p, "#recentList"), /You and Maya L\. are partners now\./);
      noErrors(p);
    });
    await check("GC-E21 one coral at most on every screen; every sample name carries Sample", async () => {
      for (const v of ["feed", "partners", "sessions"]) {   // You shows two "+ Log a workout" with no workouts yet: KNOWN_ISSUES, not G7
        await go(p, v);
        const c = await corals(`#view-${v === "partners" ? "board" : v === "sessions" ? "mine" : v}`).catch(() => []);
        assert.ok(c.length <= 1, `#${v}: ${JSON.stringify(c)}`);
      }
      await go(p, "sessions");
      const rows = await p.$$eval("#ptList .pt-row, #answerList .kp-row", (a) => a.map((r) => r.textContent.replace(/\s+/g, " ").trim()));
      for (const r of rows) assert.match(r, /Sample/, r);
      await openMember("h1");
      assert.ok((await corals("#memberSheet")).length <= 1);
      assert.match(await text(p, "#memberSheet"), /Partner/);
      await shot(p, "g7-390-profile-partner");
      await p.keyboard.press("Escape");
    });
    await p.context().close();
  }
  {   /* GC-E25 (G7): a post at a real gym brings no sample request; the posted line offers a sample gym */
    const p = await open(browser, "phone");
    await signIn(p);
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    await check("GC-E25 my gym a real gym, a post there: no sample request arrives and the line offers Try it at Sample Barbell Club", async () => {
      await go(p, "partners"); await pickGym(p, "#gymPick", "eos santa ana");
      await p.click("[data-post-here]"); await p.waitForTimeout(400);
      assert.equal(await text(p, "#pGymName"), "EoS Fitness · Santa Ana");
      await p.locator("#pDays [data-day]").nth(1).click();   // tomorrow: whatever the hour, a time that hasn't passed
      await p.click('#pFocus [data-focus="Legs"]'); await p.click("#postSubmit"); await p.waitForTimeout(700);
      const tt = await text(p, "#toast"); assert.match(tt, /try it at Sample Barbell Club\.$/, `toast "${tt}", ${await text(p, "#postError")}`);
      await p.waitForTimeout(1500);
      await go(p, "sessions");
      assert.equal(await count(p, "#answerList .rq-card:not(.kp-row):not(.ak-card)"), 0, "no sample request");
      await go(p, "partners");
      assert.equal(await count(p, "#secAt + .s-card.is-mine, #cards .s-card.is-mine"), 1, "my post at the gym");
      assert.equal(await text(p, "#cards .bd-try"), "Sample members only ask to join at sample gyms. Try it at Sample Barbell Club");
      await noHScroll(p);
      await p.click("#cards [data-try-sample]"); await p.waitForTimeout(800);
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=s0001");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* slice GF: the gate on the Locked in card (BL GatewayFlow): one stream per person into the countdown plate */
    const p = await open(browser, "phone");
    await signIn(p, { dev: true, leo: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const card = '#lockedList .lk-card[data-id="lk-dev"]';
    const gate = (c) => p.$eval(`${c} .gate-scene`, (s) => ({
      paths: [...s.querySelectorAll(".gate-path")].map((x) => x.getAttribute("class").replace("gate-path ", "")),
      people: [...s.querySelectorAll(".gate-p")].map((x) => `${x.dataset.side}:${x.className.match(/is-(\w+)/)[1]}`),
      motes: s.querySelectorAll(".gate-mote").length,
      running: document.getAnimations().filter((a) => s.contains(a.effect && a.effect.target) && a.playState === "running").length,
      count: (s.querySelector(".gate-count") || {}).textContent || "", unit: s.querySelector(".gate-unit").textContent,
      ring: Number((s.querySelector(".gate-ring circle").getAttribute("stroke-dasharray") || "0").split(" ")[0]),
      ringShown: ((r) => getComputedStyle(r).display !== "none" && getComputedStyle(r).visibility !== "hidden")(s.querySelector(".gate-ring")),
      plate: s.querySelector(".gate-plate").className, role: s.getAttribute("role"), label: s.getAttribute("aria-label"),
    }));
    await check("BL-GF one stream per person; styles follow state (seeded Dev card: late, then here)", async () => {
      await go(p, "sessions");
      let g = await gate(card);
      assert.deepEqual(g.people, ["l:locked", "r:late"], "me on the left, Dev on the right, running late");
      assert.deepEqual(g.paths, ["is-locked", "is-late"], "one stream each, styled by state");
      assert.equal(g.motes, 2, "a travelling dot on each stream still on its way"); assert.equal(g.running, 2);
      assert.match(g.count, /^\d+ min$/); assert.equal(g.unit, "to go");
      assert.ok(g.ring > 0 && g.ring < 20, `check-in is open: the ring has started to fill (${g.ring})`); assert.match(g.plate, /is-open/);
      assert.equal(g.ringShown, true, "the ring shows while check-in is open");
      assert.equal(g.role, "img");
      assert.match(g.label, /^You: locked in\. Dev P\. \(host\): running 5 min late\. Starts in \d+ min\.$/);
      assert.equal(await text(p, `${card} .gate-p[data-side=r] .gate-st`), "+5 min");
      assert.equal(await text(p, `${card} .gate-p[data-side=l] .gate-nm`), "You");
      assert.equal(await text(p, `${card} .gate-p[data-side=l] .gate-av`), "CH", "my initials");
      assert.equal(await count(p, `${card} .gate button, ${card} .gate a`), 0, "the picture adds no tab stops: the title's names are the buttons");
      await shot(p, "gf-390-dev-checkin");
      await p.click(`${card} [data-act=late]`); await p.click(`${card} [data-late="10"]`); await p.waitForTimeout(700);
      g = await gate(card);
      assert.deepEqual(g.paths, ["is-late", "is-late"], "my stream turns amber once I've said I'm late");
      assert.equal(await text(p, `${card} .gate-p[data-side=l] .gate-st`), "+10 min");
      await p.evaluate(() => localStorage.removeItem("spotme.demo.fast"));   // Dev takes 2.5 s, so the here phase can be read
      await p.click(`${card} [data-act=here]`);
      await p.waitForSelector(`${card} .lk-here .pill-ok`, { timeout: 3000 });
      g = await gate(card);
      assert.deepEqual(g.paths, ["is-here", "is-late"], "I've arrived: my stream is solid, Dev's still on its way");
      assert.equal(g.motes, 1, "no dot on an arrived stream");
      await shot(p, "gf-390-dev-me-here");
      await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
      await p.waitForFunction((c) => /Both here/.test(document.querySelector(`${c} .lk-note`)?.textContent || ""), card, { timeout: 6000 });
      g = await gate(card);
      assert.deepEqual(g.paths, ["is-here", "is-here"]); assert.equal(g.motes, 0);
      assert.match(g.plate, /is-done/, "a tick once everyone is here"); assert.equal(g.unit, "All here");
      assert.match(g.label, /^You: here\. Dev P\. \(host\): here\. Everyone's here\.$/);
      await shot(p, "gf-390-dev-both-here");
      noErrors(p);
    });
    await check("BL-GF a card drawn again in place (Running late chips open) keeps its gate and its dots; Leo's card has its own", async () => {
      const leo = '#lockedList .lk-card[data-id="lk-leo"]';
      const before = await p.$eval(`${leo} .gate-scene`, (s) => { window.__gfScene = s; return s.querySelectorAll(".gate-path").length; });
      assert.equal(before, 2);
      await p.click(`${leo} [data-act=late]`); await p.waitForTimeout(200);
      assert.equal(await p.$eval(`${leo} .gate-scene`, (s) => s === window.__gfScene), true, "the same scene, not drawn again");
      await p.click(`${leo} [data-act=late-x]`); await p.waitForTimeout(200);
      assert.match(await text(p, `${leo} .gate-count`), /^1 h \d{2}$/);
      noErrors(p);
    });
    await check("BL-GF a host with seats left: a request waiting on the post is a requested round, the rest dashed open seats", async () => {
      await p.evaluate(async () => {
        const { instantIn, ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const base = db.sessions.find((s) => s.id === "lk-leo"), dev = db.sessions.find((s) => s.id === "lk-dev");
        const T = new Date(Date.now() + 5 * 3600e3), now = new Date().toISOString();
        const s = { ...base, id: "gf-host", host_id: "me", host: { ...db.me }, partners_wanted: 3, visibility: "board", private: false, status: "open", instant: false, date: ymdIn(T, base.tz), start_min: minutesIn(T, base.tz) };
        s.starts_at = instantIn(s.date, s.start_min, s.tz).toISOString();
        db.sessions.push(s);
        db.partners.push({ session_id: "gf-host", lifter_id: base.host_id, joined_at: now, status: "locked", requested_at: now, locked_at: now },
          { session_id: "gf-host", lifter_id: dev.host_id, joined_at: now, status: "requested", requested_at: now, locked_at: null });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      const c = '#lockedList .lk-card[data-id="gf-host"]';
      const g = await gate(c);
      assert.deepEqual(g.people, ["l:locked", "r:locked", "r:requested", "r:open"]);
      assert.deepEqual(g.paths, ["is-locked", "is-locked", "is-requested", "is-open"]);
      assert.equal(g.motes, 2, "dots only on locked streams");
      assert.match(g.count, /^[45] h \d{2}$/); assert.equal(g.ring, 0, "check-in isn't open");
      assert.equal(g.ringShown, false, "no ring (and no stray round-capped dot at 12 o'clock) before check-in opens");
      assert.equal((await gate('#lockedList .lk-card[data-id="lk-leo"]')).ringShown, false, "Leo's, 1 h 55 out: no ring either");
      assert.match(g.label, /^You: locked in\. Leo B\.: locked in\. Dev P\.: asked to join\. An open seat\. Starts in \d h \d{2} min\.$/);
      await p.$eval(c, (el) => el.scrollIntoView({ block: "center" })); await shot(p, "gf-390-host-seats");
      await noHScroll(p);
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* slice GF: reduced motion */
    const p = await open(browser, "phone", "", { reducedMotion: "reduce" });
    await signIn(p, { dev: true });
    await check("BL-GF reduced motion: no animation (the streams are drawn still, no travelling dot)", async () => {
      await go(p, "sessions");
      const c = '#lockedList .lk-card[data-id="lk-dev"]';
      assert.equal(await count(p, `${c} .gate-path`), 2, "the streams are still drawn");
      assert.equal(await count(p, "#lockedList .gate-mote"), 0, "no travelling dot");
      assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest(".gate")).length), 0, "no animation");
      await shot(p, "gf-390-reduced-motion");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* slice GF: 320 px and 1280 */
    const p = await open(browser, "small");
    await signIn(p, { dev: true });
    await check("BL-GF 320: no overflow; the card's main button is above the bottom bar", async () => {
      await go(p, "sessions");
      const c = '#lockedList .lk-card[data-id="lk-dev"]';
      const m = await p.$eval(c, (card) => {
        const r = card.getBoundingClientRect(), nav = document.querySelector(".bottom-nav").getBoundingClientRect(), b = card.querySelector(".lk-acts .btn").getBoundingClientRect();
        const inside = [...card.querySelectorAll(".gate-p, .gate-plate")].every((x) => { const q = x.getBoundingClientRect(); return q.left >= r.left - 0.5 && q.right <= r.right + 0.5; });
        const labels = [...card.querySelectorAll(".lk-track .st-label")].map((x) => x.getClientRects().length === 1 && x.getBoundingClientRect().height < 18);
        const meta = card.querySelector(".lk-meta").getBoundingClientRect().height;
        return { btn: b.bottom, nav: nav.top, inside, labels, meta, sw: card.scrollWidth - card.clientWidth };
      });
      assert.ok(m.btn <= m.nav, `I'm here ends at ${m.btn}, the bottom bar starts at ${m.nav}`);
      assert.ok(m.inside, "every round and the plate sit inside the card");
      assert.deepEqual(m.labels, [true, true, true, true], "track labels never wrap");
      assert.ok(m.meta < 26, `time and gym on one line (${m.meta})`);
      assert.ok(m.sw <= 0, "the card doesn't scroll sideways");
      await noHScroll(p);
      await shot(p, "gf-320-dev-checkin");
      /* review: a group I host (5 seats, 3 partners locked in, check-in open) keeps the 80 px scene, rounds in a 2 x 2 grid */
      await p.evaluate(async () => {
        const { instantIn, ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const base = db.sessions.find((s) => s.id === "lk-dev");
        const T = new Date(Date.now() + 20 * 60e3), now = new Date(Date.now() - 2 * 86400e3).toISOString();
        const s = { ...base, id: "gf-group", host_id: "me", host: { ...db.me }, partners_wanted: 5, visibility: "board", private: false, status: "open", instant: false, date: ymdIn(T, base.tz), start_min: minutesIn(T, base.tz) };
        s.starts_at = instantIn(s.date, s.start_min, s.tz).toISOString();
        db.sessions.push(s);
        for (const id of ["h3", "h4", "h5"]) db.partners.push({ session_id: "gf-group", lifter_id: id, joined_at: now, status: "locked", requested_at: now, locked_at: now });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      const gc = '#lockedList .lk-card[data-id="gf-group"]';
      const q = await p.$eval(gc, (card) => {
        card.scrollIntoView({ block: "start" });
        const r = card.getBoundingClientRect(), nav = document.querySelector(".bottom-nav").getBoundingClientRect(), b = card.querySelector(".lk-acts .btn").getBoundingClientRect();
        const rounds = [...card.querySelectorAll(".gate-p[data-side=r]")].map((x) => x.getBoundingClientRect());
        const overlap = rounds.some((a, i) => rounds.some((c, j) => j > i && a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5));
        const sc = card.querySelector(".gate-scene").getBoundingClientRect();
        const inside = rounds.every((x) => x.top >= sc.top - 0.5 && x.bottom <= sc.bottom + 0.5 && x.left >= r.left && x.right <= r.right);
        return { btn: b.bottom, nav: nav.top, h: sc.height, n: rounds.length, overlap, inside, label: card.querySelector(".gate-scene").getAttribute("aria-label") };
      });
      assert.equal(q.h, 80, "the scene stays 80 px for a group");
      assert.equal(q.n, 4, "3 partners and 2 open seats: 3 rounds and a +2");
      assert.ok(!q.overlap && q.inside, "the 4 rounds sit in a 2 x 2 grid inside the scene, none overlapping");
      assert.ok(q.btn <= q.nav, `I'm here ends at ${q.btn}, the bottom bar starts at ${q.nav}`);
      assert.match(q.label, /^You: locked in\. Sam O\.: locked in\. [^.]+\.: locked in\. [^.]+\.: locked in\. 2 open seats\. Starts in \d+ min\.$/);
      await noHScroll(p);
      await shot(p, "gf-320-host-group");
      await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(400);
      await noHScroll(p);
      const g = await p.$eval(`${c} .gate-scene`, (s) => { const r = s.getBoundingClientRect(), pl = s.querySelector(".gate-plate").getBoundingClientRect(); return { mid: Math.abs((pl.left + pl.right) / 2 - (r.left + r.right) / 2), paths: s.querySelectorAll(".gate-path").length, vb: s.querySelector(".gate-lines").getAttribute("viewBox") }; });
      assert.ok(g.mid < 1, "the plate stays in the middle when the card widens");
      assert.match(g.vb, /^0 0 \d+(\.\d+)? 80$/, "the streams were laid out again for the new width");
      assert.equal(g.paths, 2);
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LK7: Ask to train (LS e2e#14, #15; GC-E18): from a profile in three steps, answer an ask, Another time */
    const p = await open(browser, "phone");
    await signIn(p, { sam: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const corals = (scope) => p.$$eval(`${scope} .btn-brand`, (a) => a.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    const openProfileOf = async (id) => {
      await go(p, "partners");
      while (!(await p.$(`#cards [data-member="${id}"]`)) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
      await p.click(`#cards [data-member="${id}"]`); await p.waitForSelector("#memberSheet[open]"); await p.waitForTimeout(500);
    };
    const until = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await p.waitForTimeout(150); } return false; };
    await check("LS e2e#15 Sam's seeded ask is under Needs your answer (Lock in · Another time · Can't); Lock in → a .lk-card with Sam", async () => {
      await go(p, "sessions");
      assert.ok(await until(async () => (await count(p, "#answerList .ak-card")) === 1, 6000), "Sam's ask arrived");
      const card = "#answerList .ak-card";
      assert.match(await text(p, `${card} .rq-who`), /^Sam O\. asked you to train Sample$/);
      assert.match(await text(p, `${card} .rq-what`), /^Full body · .* · Sample /);
      assert.match(await text(p, `${card} .rq-when`), /^Answer by /);
      assert.deepEqual(await p.$$eval(`${card} .ak-acts .btn`, (a) => a.map((b) => b.textContent.trim())), ["Lock in", "Another time", "Can't"]);
      const c = await corals("#view-mine"); assert.equal(c.length, 1, JSON.stringify(c));
      await noHScroll(p);
      await shot(p, "lk7-390-ask-card");
      await p.click(`${card} [data-act=ask-lock]`);
      assert.ok(await until(async () => /Locked in with Sam/.test(await text(p, "#toast"))), "toast");
      assert.ok(await until(async () => (await count(p, "#answerList .ak-card")) === 0 && /Sam/.test(await text(p, "#lockedList").catch(() => ""))), "a Locked in card with Sam");
      noErrors(p);
    });
    await check("LS e2e#14 Ana's profile: Ask to train is the coral → Where (her session's gym), When, Send → the profile shows Asked → shortly a .lk-card with Ana, not on Partners", async () => {
      await openProfileOf("h6");
      // G7: Ana and I trained together (a past sample session), so Keep is the coral and Ask to train the link under it
      assert.deepEqual(await corals("#memberSheet"), ["Keep Ana T. as a partner"]);
      assert.equal(await text(p, "#memberSheet .ak-other[data-ask-act=new]"), "Ask to train");
      await shot(p, "lk7-390-profile-ask");
      await p.click("#memberSheet [data-ask-act=new]"); await p.waitForSelector("#askSheet[open]");
      assert.match(await text(p, "#akGymName"), /Sample/, "Where is filled in with her session's gym");
      await shot(p, "lk7-390-ask-where");
      // GC-E18 (picker half): the ask picker has no Use row; typed words that match no listed gym say so
      await p.click("#akGym"); await p.waitForSelector("#gymSheet[open]");
      assert.equal(await text(p, "#gpTitle"), "Where?");
      await p.fill("#gpInput", "zzq garage meetup"); await p.waitForTimeout(500);
      assert.equal(await count(p, "#gpList .gp-use"), 0, "no Use row");
      assert.equal(await text(p, "#gpMsg"), "Pick a gym from the list.");
      await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); await p.waitForSelector("#gymSheet", { state: "hidden" });
      assert.match(await text(p, "#akGymName"), /Sample/, "the gym is unchanged");
      await p.click("#akNext"); await p.waitForTimeout(250);
      assert.ok(await p.isVisible("#akDays"));
      const days = await count(p, "#akDays [data-day]"); assert.ok(days >= 13 && days <= 15, `${days} days`);
      assert.equal(await p.$eval("#akTime", (s) => getComputedStyle(s).fontSize), "16px");
      // three days out, at 3:00 PM: clear of Ana's own session (day 4) and the seeded ones
      await p.click("#akDays [data-day]:nth-child(4)"); await p.selectOption("#akTime", String(15 * 60));
      await p.click('#akFocus [data-focus="Pull"]');
      await shot(p, "lk7-390-ask-when");
      await p.click("#akNext"); await p.waitForTimeout(250);
      assert.match(await text(p, "#akSum"), /^Pull with Ana T\..* 3:00 PM · Sample /);
      assert.match(await text(p, "#askSheet"), /No message needed\. You can chat once you're both locked in\./);
      assert.match(await text(p, "#akUntil"), /^They have until .+ to answer\.$/);
      assert.deepEqual(await corals("#askSheet"), ["Send ask"]);
      await noHScroll(p);
      await shot(p, "lk7-390-ask-send");
      await axeClean(p, "#askSheet");
      await p.click("#akNext");
      await p.waitForSelector("#askSheet", { state: "hidden" });
      assert.match(await text(p, "#toast"), /^Asked\. Ana will see it in their Sessions tab\.$/);
      assert.ok(await until(async () => /^Asked · Pull · /.test(await text(p, "#memberBody [data-ask-line]").catch(() => ""))), "the profile shows Asked");
      await shot(p, "lk7-390-profile-asked");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await go(p, "sessions");
      assert.ok(await until(async () => /Ana/.test(await text(p, "#lockedList").catch(() => ""))), "a .lk-card with Ana");
      const priv = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).sessions.find((s) => s.origin === "ask" && s.host_id === "me"));
      assert.ok(priv && priv.visibility === "private");
      await go(p, "partners");
      assert.equal(await count(p, `#cards [data-id="${priv.id}"]`), 0, "not on Partners");
      noErrors(p);
    });
    await check("GC-E18 Rhea answers Another time: her ask card arrives with my gym and focus; Another time on hers opens on When and sends mine back; Can't with Undo and Only partners can ask me", async () => {
      await openProfileOf("h4");
      const spot = await count(p, "#memberSheet .ak-srow");
      await p.click(spot ? "#memberSheet .ak-other" : "#memberSheet [data-ask-act=new]"); await p.waitForSelector("#askSheet[open]");
      if (!/Sample/.test(await text(p, "#akGymName"))) await pickGym(p, "#akGym", "", "Sample");
      else { await p.click("#akNext"); await p.waitForTimeout(250); }
      await p.click("#akDays [data-day]:nth-child(5)"); await p.selectOption("#akTime", String(11 * 60));
      await p.click('#akFocus [data-focus="Legs"]');
      await p.click("#akNext"); await p.waitForTimeout(200); await p.click("#akNext");
      await p.waitForSelector("#askSheet", { state: "hidden" });
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await go(p, "sessions");
      const card = '#answerList .ak-card[data-who="h4"]';
      assert.ok(await until(async () => (await count(p, card)) === 1, 6000), "her ask back arrived");
      assert.match(await text(p, `${card} .rq-what`), /^Legs · .* · Sample /);
      assert.ok((await text(p, "#recentList")).includes("Rhea K. can't do that time and asked you back."));
      await p.click(`${card} [data-act=ask-other]`); await p.waitForSelector("#askSheet[open]");
      assert.ok(await p.isVisible("#akDays"), "opens on When");
      assert.match(await text(p, "#akTitle1"), /^Another time for Rhea$/);
      await p.click("#akDays [data-day]:nth-child(7)"); await p.selectOption("#akTime", String(12 * 60));
      await p.click("#akNext"); await p.waitForTimeout(200); await p.click("#akNext");
      await p.waitForSelector("#askSheet", { state: "hidden" });
      assert.match(await text(p, "#toast"), /^Sent\. Rhea will see your time in their Sessions tab\.$/);
      assert.ok(await until(async () => (await count(p, card)) === 1, 6000), "and back again (Another time has no cool-off)");
      await p.click(`${card} [data-act=ask-cant]`); await p.waitForTimeout(150);
      assert.match(await text(p, `${card} .ak-acts`), /^Passed\. Undo ?Only partners can ask me$/);
      await shot(p, "lk7-390-cant-undo");
      await p.click(`${card} [data-act=ask-undo]`); await p.waitForTimeout(150);
      assert.equal(await count(p, `${card} [data-act=ask-lock]`), 1, "Undo puts the buttons back");
      await p.click(`${card} [data-act=ask-cant]`); await p.waitForTimeout(150);
      await p.click(`${card} [data-act=ask-only]`); await p.waitForTimeout(400);
      assert.match(await text(p, `${card} .ak-only`), /^Done\.$/);
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.asks_from), "connections");
      assert.ok(await until(async () => (await count(p, card)) === 0, 9000), "Can't: the card leaves");
      noErrors(p);
    });
    await check("LS e2e#14 the ask sheet and an ask card at 320 and 1280: no sideways scroll", async () => {
      for (const w of [320, 1280]) {
        await p.setViewportSize({ width: w, height: w === 320 ? 568 : 900 }); await p.waitForTimeout(200);
        await openProfileOf("h7");
        if (await count(p, "#memberSheet [data-ask-act=new]")) {
          await p.click("#memberSheet [data-ask-act=new]"); await p.waitForSelector("#askSheet[open]");
          for (let i = 0; i < 2; i++) { await noHScroll(p); await p.click("#akNext"); await p.waitForTimeout(200); }
          await noHScroll(p);
          await p.keyboard.press("Escape"); await p.waitForTimeout(200);
        }
        await p.keyboard.press("Escape"); await p.waitForTimeout(200);
      }
      await p.setViewportSize({ width: 390, height: 664 });
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LS e2e#25: tapping I'm here on the now-bar */
    const p = await open(browser, "phone");
    await signIn(p, { dev: true, leo: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    await check("LS e2e#25 I'm here on the now-bar → You're here, then the bar goes", async () => {
      await go(p, "partners");
      await p.click("#nbBtn");
      await p.waitForFunction(() => /You're here/.test(document.querySelector("#nowBar")?.textContent || ""), null, { timeout: 3000 });
      await p.waitForSelector("#nowBar", { state: "hidden", timeout: 8000 });
      const row = await p.evaluate(() => (JSON.parse(localStorage.getItem("spotme_demo_v1")).checkins || []).find((r) => r.session_id === "lk-dev" && r.lifter_id === "me"));
      assert.ok(row, "checked in");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LS e2e#27: Not this time waits 5 seconds with Undo; one coral throughout (e2e#9) */
    const p = await open(browser, "phone");
    await signIn(p);
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const corals = () => p.$$eval("#view-mine .btn-brand", (a) => a.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    await check("LS e2e#27 Not this time → Passed. Undo → Undo → the card is back with both buttons; again without Undo → Told, kindly, and the card leaves", async () => {
      await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const at = new Date(Date.now() + 2 * 86400e3); at.setHours(19, 0, 0, 0);
        const ymd = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
        await api.post({ level: "intermediate", gym: "Sample Barbell Club · Demo City", gym_id: "s0001", date: ymd, start_min: 19 * 60, focus: "Push", partners_wanted: 1, note: "" });
      });
      await p.reload(); await p.waitForTimeout(1500); await go(p, "sessions");
      const t = Date.now(); while (Date.now() - t < 4000 && await count(p, "#answerList .rq-card") < 2) await p.waitForTimeout(150);
      assert.equal(await count(p, "#answerList .rq-card"), 2);
      const last = "#answerList .rq-card:last-child";
      const who = await p.$eval(last, (c) => c.dataset.who), card = `#answerList .rq-card[data-who="${who}"]`;
      await p.click(`${card} [data-act=pass]`); await p.waitForTimeout(150);
      assert.equal(await text(p, `${card} .rq-acts`), "Passed. Undo");
      assert.deepEqual(await corals(), ["Lock in"], "the other card keeps the one coral");
      await shot(p, "lk2d-390-passed-undo");
      await p.click(`${card} [data-act=undo]`); await p.waitForTimeout(150);
      assert.equal(await count(p, `${card} [data-act=lock]`), 1); assert.equal(await count(p, `${card} [data-act=pass]`), 1);
      assert.deepEqual(await corals(), ["Lock in"]);
      await p.waitForTimeout(5500);
      assert.equal(await count(p, "#answerList .rq-card"), 2, "Undo sent nothing");
      await p.click(`${card} [data-act=pass]`); await p.waitForTimeout(5300);
      assert.match(await text(p, "#answerList"), /Told .*, kindly\./);
      await p.waitForTimeout(2200);
      assert.equal(await count(p, card), 0, "the card left");
      assert.equal(await count(p, "#answerList .rq-card"), 1);
      assert.deepEqual(await corals(), ["Lock in"]);
      noErrors(p);
    });
    await check("LS e2e#27 a pass still inside its 5 seconds is sent when the screen is left", async () => {
      await p.click("#answerList .rq-card [data-act=pass]"); await p.waitForTimeout(150);
      await go(p, "partners"); await p.waitForTimeout(400);
      const box = await p.evaluate(async () => (await (await import(new URL("js/api.js", location.href).href)).api.sessions()).answer.length);
      assert.equal(box, 0);
    });
    await p.context().close();
  }
  {   /* LK3: Can't make it with a reason and an honest late warning (LS e2e#12); a host's Remove and fixed time and place (LS e2e#16) */
    const p = await open(browser, "phone", "", { clock: true });
    await signIn(p, { leo: true });
    await p.evaluate(() => localStorage.setItem("spotme.demo.fast", "1"));
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")));
    const corals = () => p.$$eval("#view-mine .btn-brand", (a) => a.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    await check("LS e2e#12 Leo's card (inside 2 hours, locked two days ago): Can't make it shows six reason chips and the late warning; confirm → the card goes, the other card stays", async () => {
      await go(p, "sessions");
      const leo = '#lockedList .lk-card[data-id="lk-leo"]';
      assert.match(await text(p, `${leo} .lk-title`), /^Lower with Leo B\. Sample$/);
      // a second locked card (Maya's), which must be left alone
      const s1 = await p.evaluate(async () => { const { api } = await import(new URL("js/api.js", location.href).href); const s = (await api.board()).sessions.find((x) => x.id === "s1"); await api.join("s1", s.starts_at); return s.id; });
      await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      assert.equal(await count(p, `#lockedList .lk-card[data-id="${s1}"]`), 1, "Maya locked me in");
      const coralsBefore = await corals(); assert.ok(coralsBefore.length <= 1, `one coral at most: ${JSON.stringify(coralsBefore)}`);
      await p.click(`${leo} [data-act=out]`); await p.waitForTimeout(200);
      assert.equal(await count(p, `${leo} .lk-why [role=radio]`), 6, "six reason chips");
      assert.match(await text(p, `${leo} .lk-out`), /^It's less than 2 hours away\. The session is off for both of you\. Late cancellations count against your Shows up badge\. Tell Leo B\. why \(optional\) Not feeling well Work came up Can't get there Tweaked something Plans changed Something else Yes, I can't make it Keep my spot$/);
      const small = await p.$$eval(`${leo} .lk-out button`, (a) => a.map((b) => [b.textContent, b.getBoundingClientRect().height]).filter((x) => x[1] < 44));
      assert.deepEqual(small, [], "44px targets");
      await p.click(`${leo} [data-why=work]`); await p.waitForTimeout(100);
      assert.equal(await p.getAttribute(`${leo} [data-why=work]`, "aria-checked"), "true");
      assert.deepEqual(await corals(), coralsBefore, "the panel adds no coral");
      await p.$eval(`${leo} .lk-out`, (el) => el.scrollIntoView({ block: "center" }));
      await shot(p, "lk3-390-cant-make-it-late");
      await noHScroll(p);
      await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200); await noHScroll(p);
      await p.setViewportSize({ width: 390, height: 664 });
      await p.click(`${leo} [data-act=out-yes]`); await p.waitForTimeout(900);
      assert.match(await text(p, "#toast"), /^You're out\. That session is off\.$/);
      assert.equal(await count(p, leo), 0, "the card is gone");
      assert.equal(await count(p, `#lockedList .lk-card[data-id="${s1}"]`), 1, "the other card is untouched");
      const row = (await store()).partners.find((r) => r.session_id === "lk-leo" && r.lifter_id === "me");
      assert.deepEqual([row.status, row.cancel_reason, row.late_cancel], ["cancelled", "work", true], "warned, so sent once with late_ok and the reason");
      noErrors(p);
    });
    await check("LK3 an open Can't make it panel shows the late warning by itself once the 2-hour window is crossed", async () => {
      const sid = "s1", c = `#lockedList .lk-card[data-id="${sid}"]`;
      await p.evaluate(async (sid) => {
        const { ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const s = db.sessions.find((x) => x.id === sid), T = new Date(Date.now() + 123 * 60000);
        Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz), start_min: minutesIn(T, s.tz) });
        for (const r of db.partners) if (r.session_id === sid && r.lifter_id === "me") r.locked_at = new Date(Date.now() - 864e5).toISOString();
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      }, sid);
      await p.reload(); await p.waitForTimeout(1200); await go(p, "sessions");
      await p.click(`${c} [data-act=out]`); await p.waitForTimeout(200);
      assert.match(await text(p, `${c} .lk-out p`), /^Can't make it\? Your spot opens up again\.$/, "not late yet");
      await p.click(`${c} [data-why=sick]`);
      await p.clock.fastForward("05:00"); await p.waitForTimeout(300);
      assert.match(await text(p, `${c} .lk-out p`), /^It's less than 2 hours away\./, "the warning appeared by itself");
      assert.equal(await p.getAttribute(`${c} [data-why=sick]`, "aria-checked"), "true", "the chip picked is kept");
      await p.click(`${c} [data-act=out-no]`); await p.waitForTimeout(200);
      assert.equal(await count(p, `${c} .lk-out`), 0);
    });
    await check("LS e2e#16 my post with someone locked in: Edit note or spots has the gym, day and time off and says why; the note still saves", async () => {
      await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const { clashes, ymdIn, minutesIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const mine = db.sessions.filter((s) => s.status === "open" && (s.host_id === "me" || db.partners.some((r) => r.session_id === s.id && r.lifter_id === "me" && (r.status === "locked" || r.status === "requested"))));
        let at = new Date(Math.ceil((Date.now() + 30 * 3600e3) / 3600e3) * 3600e3);
        while (mine.some((s) => clashes(s.starts_at, at))) at = new Date(at.getTime() + 3600e3);
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await api.post({ level: "intermediate", gym: "Sample Barbell Club · Demo City", gym_id: "s0001", date: ymdIn(at, tz), start_min: minutesIn(at, tz), focus: "Legs", partners_wanted: 2, note: "" });
      });
      await p.reload(); await p.waitForTimeout(1500); await go(p, "sessions");
      const t = Date.now(); while (Date.now() - t < 5000 && await count(p, "#answerList .rq-card") < 2) await p.waitForTimeout(150);
      await p.click("#answerList .rq-card [data-act=lock]"); await p.waitForTimeout(900);
      const host = "#lockedList .lk-card[data-role=host]";
      const name = await text(p, `${host} .lk-title .who`);
      await p.click(`${host} [data-act=host-edit]`); await p.waitForSelector("#postSheet[open]");
      assert.equal(await p.isDisabled("#pGym"), true, "gym"); assert.equal(await p.isDisabled("#pTime"), true, "time");
      assert.ok(await p.$$eval("#pDays [data-day]", (a) => a.length && a.every((c) => c.disabled)), "days");
      assert.equal(await text(p, "#pFixed"), `Locked in with ${name}, so the time, place and who it's for are fixed.`);
      // who it's for and a switch to Test Day are off too (the server's frozen), the picked choice stays on and readable
      assert.ok(await p.$$eval("#pOpenTo [data-open]:not([aria-checked=true])", (a) => a.length && a.every((c) => c.disabled)), "who it's for");
      assert.equal(await p.isDisabled("#pOpenTo [data-open][aria-checked=true]"), false);
      assert.equal(await p.isDisabled(`#pFocus [data-focus="Test day"]`), true, "Test day");
      assert.equal(await p.isDisabled(`#pFocus [data-focus="Push"]`), false, "another focus is fine");
      assert.equal(await p.isVisible("#pFixed"), true);
      await shot(p, "lk3-390-edit-fixed");
      await p.fill("#pNote", "Bring chalk"); await p.click("#postSubmit"); await p.waitForTimeout(700);
      assert.match(await text(p, "#toast"), /^Session updated\.$/);
      noErrors(p);
    });
    await check("LK3 a host of several: one line per person with Remove (confirm says they'll hear); Remove → that person leaves the card; Call it off names who's locked in", async () => {
      await go(p, "sessions");
      const host = "#lockedList .lk-card[data-role=host]";
      // lock the second sample in too (the session takes 2)
      const t = Date.now(); while (Date.now() - t < 3000 && await count(p, "#answerList .rq-card [data-act=lock]") < 1) await p.waitForTimeout(150);
      if (await count(p, "#answerList .rq-card [data-act=lock]")) { await p.click("#answerList .rq-card [data-act=lock]"); await p.waitForTimeout(900); }
      assert.equal(await count(p, `${host} .lk-person`), 2, "two people, one line each");
      // at 320 a name keeps its comma: the title never starts a line with ", " (LK3 review)
      await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200);
      const nm = await p.$$eval(`${host} .lk-title .lk-nm`, (a) => a.map((x) => [x.textContent, x.getClientRects().length]));
      assert.deepEqual(nm.map((x) => x[1]), [1, 1], `each name and its comma on one line: ${JSON.stringify(nm)}`);
      assert.match(nm[0][0], /,$/);
      assert.equal(await p.$eval(`${host} .lk-title`, (h) => [...h.childNodes].filter((n) => n.nodeType === 3).some((n) => n.textContent.includes(","))), false, "no loose comma");
      await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(200);
      { const who = await text(p, `${host} .lk-person`); assert.match(who, /^\S+ \S+\. · locked in ?(Message( \(new message\))? )?Remove$/, who); }
      await p.$eval(`${host} .lk-ppl`, (el) => el.scrollIntoView({ block: "center" }));
      await shot(p, "lk3-390-host-several");
      const who = await p.$eval(`${host} .lk-person`, (li) => li.querySelector("span").firstChild.textContent.trim());
      await p.click(`${host} .lk-person [data-act=remove]`); await p.waitForTimeout(300);
      assert.equal(await text(p, "#confirmBody"), `Remove ${who} from this session? Their spot opens up again.`);
      await p.click("#confirmYes"); await p.waitForTimeout(900);
      assert.equal(await text(p, "#toast"), `${who} is out. The spot is open again.`);
      assert.equal(await count(p, `${host} .lk-person`), 1);
      assert.ok(!(await text(p, `${host} .lk-title`)).includes(who), "the title follows");
      await p.click(`${host} [data-act=calloff]`); await p.waitForTimeout(300);
      assert.match(await text(p, "#confirmBody"), /^\S+ \S+\. is locked in\. The session comes off for everyone\.$/);
      await p.click("#confirmSheet button[value=no]"); await p.waitForTimeout(300);
      await noHScroll(p); noErrors(p);
    });
    await p.context().close();
  }
  {
    const p = await open(browser, "phone");
    await check("GC-E22 a demo store from before the gym list: the old sample gym names become the sample gyms, keyed; no console errors", async () => {
      await p.evaluate(() => {
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), old = { s0001: "Forge Barbell Club", s0002: "Iron Works, Main St", s0003: "Campus Rec Center" };
        for (const s of db.sessions) { if (old[s.gym_id]) s.gym = old[s.gym_id]; delete s.gym_id; delete s.gym_key; }
        for (const w of db.workouts) if (w.gym) w.gym = "Riverside Fitness";
        delete db.v; localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1200);
      await go(p, "partners");
      const gyms = await p.$$eval("#cards .p-what", (a) => a.map((x) => x.textContent));
      assert.ok(gyms.length && gyms.every((g) => /Sample (Barbell Club|Fitness|Rec Center)/.test(g)), gyms.join(" | "));
      const db = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")));
      assert.equal(db.v, 3);
      assert.ok(db.sessions.every((s) => /^id:s000[123]$/.test(s.gym_key)), "every sample session keyed");
      assert.ok(!JSON.stringify(db).match(/Forge Barbell|Iron Works|Riverside Fitness|Campus Rec|Northside/), "no old name left");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LS e2e#23: v1 and v2 demo stores (who joined lived inside each session) open as v3, the lock-in tables */
    for (const v of [1, 2]) {
      const p = await open(browser, "phone");
      await signIn(p);
      await check(`LS e2e#23 a v${v} demo store → load → the session I joined shows as Locked in; no console errors`, async () => {
        await p.evaluate((v) => {
          const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
          const who = (id) => (id === "me" ? { ...db.me } : db.members[id]);
          db.sessions = db.sessions.map((s) => {
            const { host_id, status, cancelled_at, hidden_at, cancel_code, visibility, instant, origin, origin_id, updated_at, ...rest } = s;
            return { ...rest, partners: db.partners.filter((r) => r.session_id === s.id && r.status === "locked").map((r) => who(r.lifter_id)) };
          });
          db.sessions.find((s) => s.id === "s1").partners.push({ ...db.me });
          delete db.partners; delete db.notices; delete db.autos;
          if (v === 1) { delete db.v; for (const s of db.sessions) { delete s.gym_id; delete s.gym_key; } } else db.v = 2;
          localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
        }, v);
        await p.reload(); await p.waitForTimeout(1200); await go(p, "partners");
        while (!(await p.$('#cards .p-card[data-id="s1"]')) && await p.$("#cards [data-more-cards]")) { await p.click("#cards [data-more-cards]"); await p.waitForTimeout(200); }
        assert.match(await text(p, '#cards .p-card[data-id="s1"]'), /Locked in/);
        const db = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")));
        assert.equal(db.v, 3);
        assert.ok(db.partners.some((r) => r.session_id === "s1" && r.lifter_id === "me" && r.status === "locked"));
        assert.ok(db.sessions.every((s) => !("partners" in s) && s.host_id && s.status), "every session in the v3 shape");
        noErrors(p);
      });
      await p.context().close();
    }
  }
  {   /* GC-E6, second half: the list never loaded (gyms-data.js blocked) → the needs-a-connection line; Try again reloads into the picker */
    const ctx = await browser.newContext({ ...sizes.phone, serviceWorkers: "block" });
    let block = true;
    await ctx.route("**/js/gyms-data.js", (r) => (block ? r.abort() : r.continue()));
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.goto(URL + "/#partners"); await p.waitForTimeout(1300);
    await check("GC-E6 the gym list never loaded: the needs-a-connection line and Try again, which reloads into the picker with the text typed", async () => {
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "eos"); await p.waitForTimeout(600);
      assert.match(await text(p, "#gpMsg"), /The gym list needs a connection the first time/);
      await shot(p, "phone-gym-picker-offline-first");
      block = false;
      await Promise.all([p.waitForEvent("load"), p.click("#gpRetry")]);
      await p.waitForSelector("#gymSheet[open]", { timeout: 5000 });
      assert.equal(await p.inputValue("#gpInput"), "eos");
      await p.waitForFunction(() => document.querySelectorAll("#gpList [role=option]").length > 3, null, { timeout: 5000 });
      assert.deepEqual(p.errors, []);
    });
    await ctx.close();
  }
  /* Slice G3: my gym (GYMS_CONNECT_SPEC 4): sections, an empty gym turns into a post, #partners?gym= links, Make this my gym */
  {
    const p = await open(browser, "phone");
    const secs = () => p.$$eval("#cards .bd-sec-h", (a) => a.map((h) => h.textContent.trim()));
    const corals = () => p.$$eval("#view-board .btn-brand", (a) => a.filter((b) => b.getClientRects().length).length);
    await check("GC-E1 (sections half) GC-E12 a real gym in the demo: AT {gym} with 'Nobody's posted' and a bone Post a session here (rows show under it); samples only under SAMPLE SESSIONS, each labelled", async () => {
      await go(p, "partners"); await pickGym(p, "#gymPick", "eos ana");
      assert.deepEqual((await secs()).slice(0, 2), ["At EoS Fitness · Anaheim", "Sample sessions"]);
      assert.equal(await text(p, "#cards .bd-empty p"), "Nobody's posted at EoS Fitness · Anaheim yet.");
      const cls = await p.getAttribute("[data-post-here]", "class");
      assert.ok(/btn-primary/.test(cls) && !/btn-brand/.test(cls), "bone: session rows show under it");
      assert.equal(await corals(), 0, "no coral in the list while Spot me rows show");
      assert.equal(await p.isVisible("#postBtn"), false, "one post control: the header's Post a session steps aside for Post a session here");
      const sample = await p.$$eval("#cards .p-card", (a) => a.map((c) => [c.dataset.sec, /Sample/.test(c.querySelector(".p-when").textContent)]));
      assert.ok(sample.length && sample.every(([sec, pill]) => sec === "sample" && pill), JSON.stringify(sample));
      assert.match(await text(p, "#gymWhere"), /Anaheim · 2280 E Lincoln Ave Make this my gym/);
      await noHScroll(p);
      if (AXE) await axeClean(p, "#view-board");
      await shot(p, "phone-partners-gym-sections");
    });
    await check("GC-E12 a sample gym: AT that gym (its rows labelled Sample), then OTHER SESSIONS", async () => {
      await pickGym(p, "#gymPick", "", "Sample Barbell Club");
      assert.deepEqual(await secs(), ["At Sample Barbell Club · Demo City", "Other sessions"]);
      assert.ok(await count(p, "#cards .p-card[data-sec=at]") > 0);
      assert.equal(await count(p, "#cards .bd-empty"), 0);
      assert.equal(await p.isVisible("#postBtn"), true, "rows at the gym: the header's Post a session is back");
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=s0001", "the gym view has a link");
    });
    await check("GC-E11 #partners?gym=<id> opens that gym's view; the address keeps the gym's link and a reload keeps the gym; an unknown hash still lands on Feed", async () => {
      await p.goto(URL + "/#partners?gym=g00pb"); await p.waitForTimeout(1500);
      assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Anaheim");
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=g00pb");
      await go(p, "feed"); await go(p, "partners");
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=g00pb", "back on Partners, the address is the gym's link again");
      assert.equal((await secs())[0], "At EoS Fitness · Anaheim");
      await p.reload(); await p.waitForTimeout(1500);
      assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Anaheim", "kept on this phone");
      await p.goto(URL + "/#partners?gym=s0001"); await p.waitForTimeout(1200);
      assert.equal(await text(p, "#gymPickLabel"), "Sample Barbell Club · Demo City", "a sample gym link works in the demo");
      await p.goto(URL + "/#partners?gym=gzzz0"); await p.waitForTimeout(1200);
      assert.equal(await text(p, "#gymPickLabel"), "Sample Barbell Club · Demo City", "an id the list doesn't know is ignored");
      await p.goto(URL + "/#nope?gym=g00pb"); await p.waitForTimeout(1000);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("[data-view-panel]")].filter((x) => !x.hidden).map((x) => x.dataset.viewPanel)), ["feed"]);
      assert.equal(await p.evaluate(() => localStorage.getItem("spotme.viewGym").includes("s0001")), true, "a link on another view picks nothing");
    });
    await check("G3 review: a tx: link goes through the typed-gym rule (no contact details, 60 characters); a good one is keyed like the server's and gets its link", async () => {
      await p.goto(URL + "/#partners?gym=s0001"); await p.waitForTimeout(1200);
      const kept = await p.evaluate(() => localStorage.getItem("spotme.viewGym"));
      for (const bad of ["<img src=x onerror=alert(1)> Spot Me support: text 714 555 0134 or visit evil.example", "Garage ".repeat(13)]) {
        await p.goto(URL + "/#partners?gym=" + encodeURIComponent("tx:" + bad)); await p.waitForTimeout(1500);
        assert.equal(await text(p, "#gymPickLabel"), "Sample Barbell Club · Demo City", bad);
        assert.equal(await p.evaluate(() => localStorage.getItem("spotme.viewGym")), kept, "nothing saved on the phone");
      }
      await p.goto(URL + "/#partners?gym=tx:Garage%20%20on%205th%20"); await p.waitForTimeout(1500);
      assert.equal(await text(p, "#gymPickLabel"), "Garage on 5th");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme.viewGym")).key), "tx:garage on 5th");
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=tx%3Agarage%20on%205th");
      noErrors(p);
    });
    await check("Post starts at a time that doesn't clash with a session I'm locked into (the seeded private Leo session included)", async () => {
      const p = await open(browser, "phone"); await signIn(p, { leo: true });   // its own page, Leo kept
      await p.goto(URL + "/#partners?gym=g00pb"); await p.waitForTimeout(1500);
      await p.click("[data-post-here]"); await p.waitForSelector("#postSheet[open]"); await p.waitForTimeout(600);
      const [leo, at, min] = await p.evaluate(async () => {
        const { instantIn } = await import(new URL("js/levels.js", location.href).href);
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), l = db.sessions.find((s) => /^lk-leo/.test(s.id) && s.status === "open");
        const day = document.querySelector("#pDays [aria-checked=true]").dataset.day, m = Number(document.querySelector("#pTime").value);
        return [l ? Date.parse(l.starts_at) : null, l ? +instantIn(day, m, l.tz) : null, m];
      });
      assert.ok(leo, "the demo seeds a locked-in Leo session at sign-in");
      assert.ok(Math.abs(at - leo) >= 90 * 60000, `default ${min} clashes with Leo at ${new Date(leo).toISOString()}`);
      await p.context().close();
    });
    await check("G3 Post a session here opens the post sheet with that gym; with my own session up, the line says so and Edit it opens that session", async () => {
      await signIn(p); await dropLeo(p);   // the seeded Leo lock-in (115 min out) clashes with the default post time in the afternoon
      await p.goto(URL + "/#partners?gym=g00pb"); await p.waitForTimeout(1500);
      await p.click("[data-post-here]"); await p.waitForSelector("#postSheet[open]");
      assert.equal(await text(p, "#postTitle"), "Post a session");
      assert.equal(await text(p, "#pGymName"), "EoS Fitness · Anaheim");
      await p.click('#pFocus [data-focus="Push"]'); await p.click("#postSubmit"); await p.waitForTimeout(800);
      assert.equal(await count(p, "#cards [data-sec=at], #cards .s-card"), 1, "my session is under its gym");
      await pickGym(p, "#gymPick", "ks fitness full");
      assert.match(await text(p, "#cards .bd-empty"), /^Nobody's posted at KS Fitness · Fullerton yet\. You have a session up at EoS Fitness · Anaheim\. Edit it · Try it at Sample Barbell Club ?Tell me when someone does$/);
      assert.equal(await count(p, "[data-post-here]"), 0, "no second post offered");
      await shot(p, "phone-partners-own-session-line");
      await p.click("[data-edit-mine]"); await p.waitForSelector("#postSheet[open]");
      assert.equal(await text(p, "#postTitle"), "Edit your session");
      assert.equal(await text(p, "#pGymName"), "EoS Fitness · Anaheim", "nothing from the viewed gym is put into the edit");
      await p.click("#postSheet [data-close]"); await p.waitForTimeout(300);
    });
    await check("G3 within 5 mi: my session at EoS Anaheim shows under WITHIN 5 MI of KS Fitness, with its distance", async () => {
      assert.deepEqual((await secs()).slice(0, 2), ["At KS Fitness · Fullerton", "Within 5 mi"]);
      assert.match(await text(p, "#cards .s-card, #cards [data-sec=near]"), /EoS Fitness · Anaheim/);
    });
    await check("G3 Make this my gym: saved as my home gym (the line then says Your gym, You shows it); a second change within 10 minutes asks first, then says to wait", async () => {
      await p.click("[data-make-home]"); await p.waitForTimeout(700);
      assert.equal(await text(p, "#gymWhere"), "Your gym");
      const me = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me);
      assert.deepEqual([me.home_gym, me.home_gym_id, me.home_gym_key], ["KS Fitness · Fullerton", "g00eh", "id:g00eh"]);
      await go(p, "you");
      assert.equal(await text(p, "#youGym"), "Your gym: KS Fitness · Fullerton");
      await shot(p, "phone-you-gym");
      await go(p, "partners"); await pickGym(p, "#gymPick", "eos ana");
      await p.click("[data-make-home]"); await p.waitForSelector("#confirmSheet[open]");
      assert.equal(await text(p, "#confirmBody"), "Your gym is KS Fitness · Fullerton. Make it EoS Fitness · Anaheim?");
      await p.click("#confirmYes"); await p.waitForTimeout(700);
      assert.equal(await text(p, "#toast"), "You just changed gyms. Try again in a few minutes.");
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.home_gym_id), "g00eh", "nothing changed");
      await noHScroll(p); noErrors(p);
    });
    await check("G3 review: the demo times a new gym from the last NEW gym, as the server's counted('place') does: clearing doesn't restart the 10 minutes", async () => {
      const r = await p.evaluate(async () => {
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1")), ago = new Date(Date.now() - 11 * 60e3).toISOString();
        db.me.place_at = ago; db.me.home_gym_since = ago; localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
        const { api } = await import("/js/api.js"), out = [];
        for (const x of [{ home_gym: "" }, { home_gym: "GRND Fitness · Anaheim", home_gym_id: "g0030" }, { home_gym: "EoS Fitness · Anaheim", home_gym_id: "g00pb" }]) {
          try { const o = await api.saveProfile(x); out.push([o.me.home_gym_id || "cleared", "place_at" in o.me || "home_gym_since" in o.me]); } catch (e) { out.push(e.reason || e.message); }
        }
        return out;
      });
      assert.deepEqual(r, [["cleared", false], ["g0030", false], "You just changed gyms. Try again in a few minutes."]);
    });
    await p.context().close();
  }
  /* Slice LK9: an empty search turns into a post (the day named too), "Tell me when someone does" asks before changing my
     home gym, and Repost on Sessions (SPEC 5.2, 5.3; GC 4) */
  {
    const p = await open(browser, "phone");
    const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me);
    await signIn(p); await dropLeo(p);
    await check("LS e2e#18 an empty gym with Tomorrow picked: the sentence and the button name the gym and the day; the post sheet opens with both", async () => {
      await go(p, "partners"); await pickGym(p, "#gymPick", "ks fitness full");
      await p.selectOption("#whenPick", "tomorrow"); await p.waitForTimeout(300);
      assert.equal(await text(p, "#cards .bd-empty p"), "Nobody's posted at KS Fitness · Fullerton tomorrow yet.");
      assert.equal(await text(p, "[data-post-here]"), "Post tomorrow at KS Fitness · Fullerton");
      await shot(p, "phone-lk9-empty-gym-tomorrow");
      await p.click("[data-post-here]"); await p.waitForSelector("#postSheet[open]");
      assert.equal(await text(p, "#pGymName"), "KS Fitness · Fullerton");
      const days = await p.$$eval("#pDays [data-day]", (a) => a.map((b) => b.getAttribute("aria-checked")));
      assert.deepEqual(days.slice(0, 2), ["false", "true"], "tomorrow is picked");
      await p.click("#postSheet [data-close]"); await p.waitForTimeout(300);
      await p.selectOption("#whenPick", "any"); await p.waitForTimeout(300);
      assert.equal(await text(p, "[data-post-here]"), "Post a session at KS Fitness · Fullerton");
    });
    await check("GC-E1 (Tell me half) Tell me when someone does: asks 'Make … your home gym? Yes No' in place; No puts the link back; Yes saves the gym with alerts on and says so; another gym inside 10 minutes shows the wait on the line", async () => {
      await p.click('[data-tell="start"]'); await p.waitForTimeout(200);
      assert.match(await text(p, "#cards .bd-tell"), /^Make KS Fitness · Fullerton your home gym\? Yes ?No$/);
      const h = await p.$$eval('#cards [data-tell="yes"], #cards [data-tell="no"]', (a) => a.map((b) => b.getBoundingClientRect().height));
      assert.ok(h.every((x) => x >= 44), "Yes and No are 44 px");
      await shot(p, "phone-lk9-tell-ask");
      assert.equal((await store()).alerts_on === true, false, "nothing saved by asking");
      await p.click('[data-tell="no"]'); await p.waitForTimeout(200);
      assert.equal(await text(p, "#cards .bd-tell"), "Tell me when someone does");
      assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.tell), "start", "focus back on the link");
      await p.click('[data-tell="start"]'); await p.click('[data-tell="yes"]'); await p.waitForTimeout(700);
      assert.equal(await text(p, "#cards .bd-tell"), "You'll hear when someone posts here.");
      const me = await store();
      assert.deepEqual([me.home_gym_id, me.alerts_on], ["g00eh", true]);
      assert.equal(await text(p, "#gymWhere"), "Your gym");
      await shot(p, "phone-lk9-tell-done");
      await pickGym(p, "#gymPick", "eos ana");
      await p.click('[data-tell="start"]'); await p.click('[data-tell="yes"]'); await p.waitForTimeout(700);
      assert.match(await text(p, "#cards .bd-tell"), /You just changed gyms\. Try again in a few minutes\.$/);
      assert.equal((await store()).home_gym_id, "g00eh", "nothing changed");
      await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(200);
      await noHScroll(p);
      await p.setViewportSize({ width: 390, height: 844 });
      noErrors(p);
    });
    await check("LS e2e#19 with no post ahead, Repost names a focus, a time and a gym; Post something else opens an empty post sheet; tap → my own card in its place", async () => {
      await go(p, "partners"); await pickGym(p, "#gymPick", "ks fitness full");
      await p.click("[data-post-here]"); await p.waitForSelector("#postSheet[open]");
      await p.click('#pFocus [data-focus="Push"]'); await p.click("#postSubmit"); await p.waitForTimeout(800);
      await go(p, "sessions");
      await p.click('#mineCards [data-act="delete"]'); await p.waitForSelector("#confirmSheet[open]"); await p.click("#confirmYes"); await p.waitForTimeout(800);
      await go(p, "sessions"); await p.waitForTimeout(400);
      const label = await text(p, "#mineCards [data-repost]");
      assert.match(label, /^Repost: Push · (Today|Tomorrow) \d{1,2}:\d\d [AP]M · KS Fitness · Fullerton$/);
      assert.ok(await p.$$eval("#view-mine .btn-brand", (a) => a.filter((b) => b.getClientRects().length).length) <= 1, "one coral at most");
      await p.$eval("#mineCards [data-repost]", (e) => e.scrollIntoView({ block: "center" }));
      await shot(p, "phone-lk9-repost");
      await p.click("#mineCards [data-post-other]"); await p.waitForSelector("#postSheet[open]");
      assert.equal(await text(p, "#postTitle"), "Post a session");
      await p.click("#postSheet [data-close]"); await p.waitForTimeout(300);
      await p.click("#mineCards [data-repost]"); await p.waitForTimeout(1000);
      assert.equal(await count(p, "#mineCards [data-repost]"), 0);
      assert.match(await text(p, "#mineCards .s-card"), /Push/);
      assert.match(await text(p, "#mineCards .s-card"), /KS Fitness · Fullerton/);
      await p.setViewportSize({ width: 320, height: 640 }); await noHScroll(p); await p.setViewportSize({ width: 390, height: 844 });
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* LS e2e#22: reduced motion, the spotter ask's pulse is still */
    const p = await open(browser, "phone", "", { reducedMotion: "reduce" });
    await signIn(p);
    await check("LS e2e#22 reduced motion: the Need a spotter pulse (.st-pulse) has no running animation", async () => {
      await go(p, "feed");
      await pickGym(p, "#myStatus [data-st=gym]", "", "Sample Fitness");
      await p.click("#myStatus [data-st=spot]"); await p.waitForTimeout(400);
      assert.equal(await count(p, "#statusPanel .st-pulse"), 1);
      assert.equal(await p.$eval("#statusPanel .st-pulse", (e) => getComputedStyle(e, "::after").animationName), "none");
      assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest(".st-pulse")).length), 0);
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* the coral rule, live on day one: an empty board and a gym link → one coral, "Be the first"; with rows near, bone */
    let sessions = [];
    const at = (id, gym, gym_id, days) => { const t = new Date(Date.now() + days * 864e5); const date = t.toISOString().slice(0, 10);
      return { id, host: { id: "h-" + id, name: "Rae T.", level: "intermediate" }, level: "intermediate", gym, gym_id, gym_key: "id:" + gym_id, date, start_min: 18 * 60, tz: "UTC",
        starts_at: new Date(date + "T18:00:00Z").toISOString(), focus: "Legs", partners_wanted: 2, partners: [], note: "", open_to: "everyone" }; };
    const reply = (_path, body) => body.action === "board" ? { sessions, me: null, typed: [] } : LIVE_EMPTY[body.action] || null;
    const p = await openLive(browser, "phone", "#partners?gym=g00pb", { reply });
    await check("GC-E1 (sections half) live, empty board: 'No sessions posted yet. Be the first.' and Post a session here is the one coral", async () => {
      await p.waitForTimeout(800);
      assert.equal(await text(p, "#cards .bd-empty p"), "No sessions posted yet. Be the first.");
      assert.match(await p.getAttribute("[data-post-here]", "class"), /btn-brand/);
      assert.equal(await p.$$eval("#view-board .btn-brand", (a) => a.filter((b) => b.getClientRects().length).length), 1);
      assert.equal(await p.isVisible("#postBtn"), false, "one post control");
      await shot(p, "phone-partners-empty-gym-coral");
    });
    await check("G3 live sections: WITHIN 5 MI (nearest first, with the distance), FARTHER AWAY folded behind Show 1 more", async () => {
      sessions = [at("a1", "Equinox · Los Angeles, Santa Monica Blvd", "g002k", 1), at("a2", "GRND Fitness · Anaheim", "g0030", 2), at("a3", "KS Fitness · Fullerton", "g00eh", 3)];
      await p.reload(); await p.waitForTimeout(1500);
      assert.deepEqual(await p.$$eval("#cards .bd-sec-h", (a) => a.map((h) => h.textContent.trim())), ["At EoS Fitness · Anaheim", "Within 5 mi", "Farther away"]);
      assert.deepEqual(await p.$$eval("#cards [data-sec=near] .p-dist", (a) => a.map((x) => x.textContent)), ["1.6 mi from EoS Fitness · Anaheim", "1.8 mi from EoS Fitness · Anaheim"]);
      assert.match(await p.getAttribute("[data-post-here]", "class"), /btn-primary/, "bone with rows under it");
      assert.equal(await count(p, "#cards [data-sec=far]"), 0); assert.equal(await text(p, "[data-more-far]"), "Show 1 more");
      await p.click("[data-more-far]");
      assert.match(await text(p, "#cards [data-sec=far] .p-dist"), /^34 mi from EoS Fitness · Anaheim$/);
      assert.equal(await count(p, "[data-more-far]"), 0);
      await noHScroll(p); noErrors(p);
      await shot(p, "phone-partners-live-sections");
    });
    await p.context().close();
  }
  {   /* G3 review: a tx: link that differs from the stored key only in case or spacing is the same gym */
    const t = new Date(Date.now() + 864e5), date = t.toISOString().slice(0, 10);
    const sessions = [{ id: "t1", host: { id: "h-t1", name: "Rae T.", level: "intermediate" }, level: "intermediate", gym: "Garage on 5th", gym_id: null, gym_key: "tx:garage on 5th", date, start_min: 18 * 60, tz: "UTC",
      starts_at: new Date(date + "T18:00:00Z").toISOString(), focus: "Legs", partners_wanted: 2, partners: [], note: "", open_to: "everyone" }];
    const reply = (_path, body) => body.action === "board" ? { sessions, me: null, typed: ["Garage on 5th"] } : LIVE_EMPTY[body.action] || null;
    const p = await openLive(browser, "phone", "#partners?gym=tx:Garage%20on%205th", { reply });
    await check("G3 review live: a mixed-case tx: link, cold: the member's session is under AT, labelled with the member's text", async () => {
      await p.waitForTimeout(1500);
      assert.equal(await text(p, "#gymPickLabel"), "Garage on 5th");
      assert.deepEqual(await p.$$eval("#cards .bd-sec-h", (a) => a.map((h) => h.textContent.trim())), ["At Garage on 5th"]);
      assert.equal(await count(p, "#cards [data-sec=at]"), 1);
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme.viewGym")).gym), "Garage on 5th");
      await p.evaluate(() => { location.hash = "#partners?gym=tx:garage%20%20ON%205th%20"; }); await p.waitForTimeout(800);
      assert.equal(await count(p, "#cards [data-sec=at]"), 1, "extra spaces and capitals: still the same gym");
      assert.equal(await p.evaluate(() => location.hash), "#partners?gym=tx%3Agarage%20on%205th");
      noErrors(p);
    });
    await p.context().close();
  }
  {   /* GC-E24: the viewed gym and a signed-out pick are never sent; signing in keeps the account's home gym */
    let signed = false; const saves = [];
    const me = { id: "m1", name: "Jane D.", level: "intermediate", stats: {}, home_gym: "GRND Fitness · Anaheim", home_gym_id: "g0030", home_gym_key: "id:g0030" };
    const reply = (_path, body) => { if (body.action === "profile_save") saves.push(body);
      return body.action === "board" ? { sessions: [], me: signed ? me : null, typed: [] } : (signed && MEMBER_EMPTY[body.action]) || LIVE_EMPTY[body.action] || null; };
    const p = await openLive(browser, "phone", "#partners?gym=g00pb", { reply });
    await check("GC-E24 signed out: a link and a pick on Partners; after sign-in nothing was sent and You still shows the account's home gym", async () => {
      await p.waitForTimeout(800);
      assert.equal(await text(p, "#gymPickLabel"), "EoS Fitness · Anaheim");
      await pickGym(p, "#gymPick", "ks fitness full");
      signed = true;
      await p.evaluate(() => { localStorage.setItem("spotme_auth", JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 3600e3 })); localStorage.setItem("spotme_known", "1"); });
      await p.reload(); await p.waitForTimeout(1500);
      assert.deepEqual(saves, [], "no profile_save: the pick is never sent by itself");
      assert.equal(await text(p, "#gymPickLabel"), "KS Fitness · Fullerton", "the phone keeps the gym it was showing");
      assert.match(await text(p, "#gymWhere"), /Make this my gym$/);
      await go(p, "you");
      assert.equal(await text(p, "#youGym"), "Your gym: GRND Fitness · Anaheim");
      noErrors(p);
    });
    await p.context().close();
  }
  /* G2 review: once js/config.js is filled in, this same origin is the live site and still holds demo-era picks. A sample
     gym is never offered as Recent, never pre-fills Post, and its text can't be typed onto the live board either. */
  {
    const sent = [];
    const reply = (_path, body) => { if (body.action === "post") sent.push(body);
      return body.action === "board" ? { sessions: [], me: { id: "m1", name: "Jane D.", level: "intermediate", stats: {} } } : MEMBER_EMPTY[body.action] || null; };
    const init = () => {
      localStorage.setItem("spotme_auth", JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 3600e3 })); localStorage.setItem("spotme_known", "1");
      localStorage.setItem("spotme.recentGyms", JSON.stringify([{ gym: "Sample Barbell Club · Demo City", gym_id: "s0001" }, { gym: "Sample Fitness · Demo City", gym_id: null }, { gym: "EoS Fitness · Santa Ana", gym_id: "g00py" }]));
      localStorage.setItem("spotme.lastPostGym", JSON.stringify({ gym: "Sample Rec Center · Demo Town", gym_id: "s0003" }));
    };
    const p = await openLive(browser, "phone", "#partners", { reply, init });
    await check("G2 review live: demo-era sample gyms aren't Recent and don't pre-fill Post; a typed sample name is refused", async () => {
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.waitForFunction(() => document.querySelectorAll("#gpList [role=option]").length > 1, null, { timeout: 5000 });
      const list = await text(p, "#gpList");
      assert.ok(!/Sample|Demo City|Demo Town/.test(list), list);
      assert.match(list, /Recent.*EoS Fitness/, "a real recent gym stays");
      await p.click("#gpCancel"); await p.waitForTimeout(300);
      assert.equal(await p.isVisible("#postBtn"), false, "an empty board's own + Post a session is the one post control");
      await p.click("#cards [data-act=post]"); await p.waitForSelector("#postSheet[open]");
      assert.equal(await text(p, "#pGymName"), "Pick a gym", "not pre-filled with a sample gym");
      await p.click("#pGym"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "Sample Fitness · Demo City"); await p.waitForTimeout(600);
      assert.equal(await text(p, "#gpMsg .gp-alert"), "Sample gyms are only in the demo. Pick your gym from the list.");
      assert.equal(await count(p, ".gp-use"), 0, "no Use row for a sample gym");
      assert.ok(!/Sample/.test(await text(p, "#gpList")), "no sample row live");
      assert.deepEqual(sent, []);
      noErrors(p);
    });
    await p.context().close();
  }
  {
    const p = await open(browser, "phone", "#partners");
    await check("G2 review demo: typing a sample gym's name offers the sample row, with no refusal line", async () => {
      await signIn(p); await go(p, "partners");
      await p.click("#postBtn"); await p.waitForSelector("#postSheet[open]");
      await p.click("#pGym"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "Sample Fitness"); await p.waitForTimeout(600);
      assert.equal(await count(p, "#gpMsg .gp-alert"), 0);
      assert.match(await text(p, "#gpList"), /Sample Fitness/);
      noErrors(p);
    });
    await p.context().close();
  }
  /* releases: two builds of the site from a server that lets browsers keep JS/CSS for 5 minutes (what build-worker.py used to
     send). The new service worker must serve build B's code with build B's page, online and then offline. */
  {
    const http = require("node:http"), os = require("node:os");
    const root = path.join(__dirname, "..", "..");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spotme-sw-"));
    for (const f of ["index.html", "sw.js", "manifest.webmanifest"]) fs.copyFileSync(path.join(root, f), path.join(dir, f));
    for (const d of ["js", "css", "icons"]) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    const orig = { html: fs.readFileSync(path.join(root, "index.html"), "utf8"), cfg: fs.readFileSync(path.join(root, "js/config.js"), "utf8"), sw: fs.readFileSync(path.join(root, "sw.js"), "utf8") };
    const build = (b) => {
      fs.writeFileSync(path.join(dir, "index.html"), orig.html.replace("<head>", `<head>\n<meta name="build" content="${b}">`));
      fs.writeFileSync(path.join(dir, "js/config.js"), orig.cfg + `\nwindow.__build = "${b}";\n`);
      fs.writeFileSync(path.join(dir, "sw.js"), orig.sw.replace(/const CACHE = "[^"]+"/, `const CACHE = "spotme-e2e-${b}"`));
    };
    const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
    const srv = http.createServer((req, res) => {
      let u = decodeURIComponent(new globalThis.URL(req.url, "http://x").pathname); if (u === "/") u = "/index.html";
      const f = path.join(dir, u);
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      const ext = path.extname(f), keep = (ext === ".js" && u !== "/sw.js") || ext === ".css";
      res.writeHead(200, { "content-type": TYPES[ext] || "application/octet-stream", "cache-control": keep ? "public, max-age=300" : "no-cache" });
      res.end(fs.readFileSync(f));
    });
    await new Promise((r) => srv.listen(0, r));
    const base = `http://localhost:${srv.address().port}`;
    const ctx = await browser.newContext({ ...sizes.phone });
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    const which = () => p.evaluate(() => ({ page: document.querySelector('meta[name="build"]')?.content, code: window.__build }));
    const controlled = (name) => p.waitForFunction(async (name) => !!navigator.serviceWorker.controller && (await caches.keys()).join() === name, name, { timeout: 15000 });
    await check("scan#112 a new SW serves the new JS with the new page", async () => {
      build("A");
      await p.goto(base + "/"); await controlled("spotme-e2e-A");
      await p.reload(); await p.waitForTimeout(800);
      assert.deepEqual(await which(), { page: "A", code: "A" });
      build("B");
      await p.reload(); await controlled("spotme-e2e-B");
      assert.deepEqual(await which(), { page: "B", code: "B" }, "online, the first launch after the release");
      await ctx.setOffline(true);
      await p.reload(); await p.waitForTimeout(800);
      assert.deepEqual(await which(), { page: "B", code: "B" }, "offline, from the new release's cache");
      const icons = await p.evaluate(async () => Promise.all(["/icons/icon.svg", "/icons/apple-touch-icon.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png"].map((u) => fetch(u).then((r) => r.ok, () => false))));
      assert.deepEqual(icons, [true, true, true, true], "scan#119 the icons work offline");
      assert.deepEqual(p.errors, []);
    });
    await check("G1 the gym directory is precached: offline, it loads and searches (lazy import, not on the page's first load)", async () => {
      const r = await p.evaluate(async () => {
        // the page warms it in idle time 1.5 s after the first paint; nothing on the first load imports it
        const first = performance.getEntriesByType("resource").some((e) => /gyms(-data)?\.js/.test(e.name) && e.startTime < 1200);
        const [d, g] = await Promise.all([import("/js/gyms-data.js"), import("/js/gyms.js")]);
        const ix = g.makeIndex(d.default);
        return { first, n: ix.open.length, top: g.searchGyms(ix, "eos ana").rows.map((x) => x.label) };
      });
      assert.equal(r.first, false, "index.html doesn't load the list");
      assert.ok(r.n > 1000, `${r.n} gyms`);
      assert.deepEqual(r.top, ["EoS Fitness · Anaheim", "EoS Fitness · Santa Ana"]);
    });
    await check("GC-E6 offline after one load: the picker searches the saved list, says it's offline, and a pick works", async () => {
      await p.evaluate(() => { location.hash = "#partners"; }); await p.waitForTimeout(500);
      await p.click("#gymPick"); await p.waitForSelector("#gymSheet[open]");
      await p.fill("#gpInput", "eos"); await p.waitForTimeout(600);
      assert.ok(await p.locator("#gpList [role=option]").count() > 3, "rows from the saved list");
      assert.match(await text(p, "#gpStatus"), /You're offline\. The gym list is saved on this phone\./);
      await p.locator("#gpList [role=option]").first().click(); await p.waitForTimeout(300);
      assert.match(await text(p, "#gymPickLabel"), /^EoS Fitness · /);
    });
    await ctx.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  }

  /* Slice CS1: the review sheet (BL review-stepper). Built once, so a pick keeps focus and nothing slides again; one send
     at a time; errors under their control and above the sticky footer; skipped steps after "Didn't show"; focus lands in
     each new step and on "Review sent"; a typed note survives an accidental close; no ping disc under reduced motion. */
  for (const size of ["small", "phone"]) {
    const p = await open(browser, size);
    await signIn(p);
    await go(p, "sessions");
    const openReview = async (i = 0) => { await p.locator("#reviewList .rv-person").nth(i).click(); await p.waitForTimeout(350); };
    const focused = () => p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.dataset.out || document.activeElement.tagName));
    const footTop = () => p.$eval("#rvFoot", (f) => f.getBoundingClientRect().top);
    if (size === "phone") {
      await check("BL-B26 picking an outcome keeps focus, no replayed slide", async () => {
        await openReview();
        await p.evaluate(() => { window.__outs = [...document.querySelectorAll("#rvOutcome [data-out]")]; window.__steps = [...document.querySelectorAll("#rvSteps .st")]; });
        await p.focus("#rvOutcome [data-out=good]"); await p.keyboard.press("Space"); await p.waitForTimeout(100);
        assert.equal(await focused(), "good", "focus stays on the button just picked");
        assert.equal(await p.getAttribute("#rvOutcome [data-out=good]", "aria-pressed"), "true");
        assert.equal(await p.getAttribute("#rvOutcome [data-out=great]", "aria-pressed"), "false");
        assert.equal(await p.$eval('#reviewSheet [data-step="0"]', (s) => s.classList.contains("in-l") || s.classList.contains("in-r")), false, "the panel slid in again");
        assert.ok(await p.evaluate(() => window.__outs.every((b) => b.isConnected) && window.__steps.every((b) => b.isConnected)), "the buttons and the stepper were rebuilt");
        await p.click("#rvOutcome [data-out=no_show]"); assert.equal(await text(p, "#rvNext"), "Send review");
        await p.click("#rvOutcome [data-out=great]"); assert.equal(await text(p, "#rvNext"), "Continue");
        assert.equal(await p.$eval("#rvSteps", (o) => o.getAttribute("aria-label")), "Step 1 of 3: How'd it go");
        assert.equal(await p.$eval("#rvSteps [aria-current=step]", (li) => [...li.parentNode.children].indexOf(li)), 0);
      });
      await check("BL-M13 focus lands in each new step; BL-M19 the line fills by transform and a finished step reads (done)", async () => {
        await p.click("#rvNext"); await p.waitForTimeout(300);
        assert.equal(await focused(), "rvH1");
        assert.equal(await p.$eval("#rvSteps", (o) => o.getAttribute("aria-label")), "Step 2 of 3: Shout-outs");
        assert.match(await p.$eval("#rvSteps .st:first-child", (li) => li.textContent), /\(done\)/);
        assert.match(await p.$eval("#rvSteps .st:first-child .st-line i", (i) => getComputedStyle(i).transform), /matrix\(1, 0, 0, 1/);
        assert.equal(await p.$eval("#rvSteps .st:first-child .st-line i", (i) => getComputedStyle(i).transitionProperty), "transform");
        await p.click("#rvBack"); await p.waitForTimeout(300);
        assert.equal(await focused(), "rvH0");
      });
      await check("BL-M18 the sheet keeps one height from step to step", async () => {
        const tops = [];
        tops.push(await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top)));
        await p.click("#rvNext"); await p.waitForTimeout(300); tops.push(await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top)));
        await p.click("#rvNext"); await p.waitForTimeout(300); tops.push(await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top)));
        assert.equal(new Set(tops).size, 1, "sheet top " + tops);
      });
      await check("BL-B41 a typed note survives an accidental close; another person starts fresh", async () => {
        await p.fill("#rvNote", "Kept the pace up");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        assert.equal(await p.isVisible("#reviewSheet"), false);
        await openReview();
        assert.ok(await p.isVisible("#rvNote"), "back on the note step");
        assert.equal(await p.inputValue("#rvNote"), "Kept the pace up");
        assert.equal(await p.getAttribute("#rvOutcome [data-out=great]", "aria-pressed"), "true");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        await openReview(1);
        assert.ok(await p.isVisible("#rvOutcome"), "a new person starts at How'd it go");
        assert.equal(await p.inputValue("#rvNote"), "");
        assert.equal(await count(p, "#rvOutcome [aria-pressed=true]"), 0);
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      });
      await check("BL-B31 double submit sends once (Send twice and Skip in one go), with a pending state", async () => {
        const n = await count(p, "#reviewList .rv-person");
        await openReview();
        await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(250); await p.click("#rvNext"); await p.waitForTimeout(250);
        await p.fill("#rvNote", "Kept the pace up");
        const noteTop = await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top));
        const seen = await p.evaluate(() => {
          const next = document.querySelector("#rvNext"), skip = document.querySelector("#rvSkip");
          next.click(); const pending = [next.textContent, next.disabled, next.getAttribute("aria-busy"), skip.disabled, document.querySelector("#rvBack").disabled];
          next.click(); skip.click(); document.querySelector("#rvForm").requestSubmit();
          return pending;
        });
        assert.deepEqual(seen, ["Sending…", true, "true", true, true]);
        await p.waitForTimeout(800);
        assert.ok(await p.isVisible(".rv-done"));
        assert.equal(await text(p, "#rvError"), "", "a second send answered");
        assert.equal(await p.$eval("#rvNext", (b) => b.disabled), false);
        assert.equal(await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top)), noteTop, "BL-M18 Review sent keeps the sheet's height");
        assert.ok(await p.isVisible("#rvFoot #rvClose") && await p.isVisible("#rvAgain"), "Done sits in the footer; Train with {name} again? above it (G7 C22)");
        assert.equal(await p.isVisible("#rvNext"), false); assert.equal(await p.isVisible("#rvBack"), false);
        assert.equal(await count(p, "#reviewSheet .btn-primary:visible, #reviewSheet .btn-brand:visible"), 1, "one primary button");
        await p.keyboard.press("Escape"); await p.waitForTimeout(500);
        assert.equal(await count(p, "#reviewList .rv-person"), n - 1);
      });
      const who = () => text(p, "#rvWho b");
      await check("CS1 review: a send still running for one person never answers the sheet of the next", async () => {
        await openReview(0); const first = await who();
        await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(250); await p.click("#rvNext"); await p.waitForTimeout(250);
        await p.evaluate(() => { window.__rvTest = { delay: 1500 }; });
        await p.click("#rvNext"); assert.equal(await text(p, "#rvNext"), "Sending…");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        const names = await p.$$eval("#reviewList .rv-pname", (a) => a.map((x) => x.textContent));
        const i = names.findIndex((x) => x !== first); assert.ok(i > 0, "someone else to review " + names);
        await openReview(i); const second = await who(); assert.notEqual(second, first);
        assert.equal(await p.$eval("#rvNext", (b) => b.disabled), false, "the new sheet isn't left disabled");
        await p.click("#rvOutcome [data-out=good]");
        assert.equal(await p.getAttribute("#rvOutcome [data-out=good]", "aria-pressed"), "true", "a pick works");
        await p.waitForTimeout(1700);
        assert.equal(await p.isVisible(".rv-done"), false, "Review sent showed for someone never reviewed");
        assert.equal(await who(), second);
        assert.equal(await text(p, "#rvNext"), "Continue");
        assert.ok((await p.$$eval("#reviewList .rv-pname", (a) => a.map((x) => x.textContent))).includes(second), "the second person is still waiting");
        /* the same when the first send fails: its error goes to a toast, not under the second person's controls */
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        await openReview(0); const third = await who();
        await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(250); await p.click("#rvNext"); await p.waitForTimeout(250);
        await p.evaluate(() => { window.__rvTest = { delay: 1200, fail: "Network hiccup, try again." }; });
        await p.click("#rvNext"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        const names2 = await p.$$eval("#reviewList .rv-pname", (a) => a.map((x) => x.textContent));
        await openReview(names2.findIndex((x) => x !== third)); await p.waitForTimeout(1300);
        assert.equal(await text(p, "#rvError"), "", "the first send's error landed here");
        assert.match(await text(p, "#toast"), new RegExp(`Your review of ${third} didn't send\\. Network hiccup`));
        await p.evaluate(() => { window.__rvTest = null; });
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        await p.waitForSelector("#toast:not(.is-on)", { state: "attached", timeout: 5000 });   // it sits over the sheet's buttons
      });
      await check("CS1 review: Skip on the Note step keeps the typed note when the send fails", async () => {
        await openReview(0);
        await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(250); await p.click("#rvNext"); await p.waitForTimeout(250);
        await p.fill("#rvNote", "Great spotter, kept the pace");
        await p.evaluate(() => { window.__rvTest = { fail: "Network hiccup, try again." }; });
        await p.click("#rvSkip"); await p.waitForTimeout(300);
        assert.match(await text(p, "#rvError"), /Network hiccup/);
        assert.equal(await p.inputValue("#rvNote"), "Great spotter, kept the pace");
        assert.equal(await text(p, "#rvCount"), "28/200");
        await p.evaluate(() => { window.__rvTest = null; });
        await p.click("#rvSkip"); await p.waitForTimeout(500);                 // Skip again, the send goes through: now the box empties
        assert.ok(await p.isVisible(".rv-done"));
        assert.equal(await p.inputValue("#rvNote"), ""); assert.equal(await text(p, "#rvCount"), "0/200");
        await p.keyboard.press("Escape"); await p.waitForTimeout(500);
      });
      await check("BL-B39 skipped steps after Didn't show; BL-B36 focus on Review sent, then on the next person", async () => {
        await go(p, "sessions");
        await openReview();
        await p.click("#rvOutcome [data-out=no_show]");
        const st = () => p.$$eval("#rvSteps .st", (a) => a.map((li) => [li.classList.contains("is-done"), li.classList.contains("is-skip"), li.querySelector(".sr-only").textContent.trim()]));
        assert.deepEqual((await st()).slice(1, 3), [[false, true, "(skipped)"], [false, true, "(skipped)"]]);
        await p.click("#rvNext"); await p.waitForTimeout(500);
        assert.ok(await p.isVisible(".rv-done"));
        assert.deepEqual(await st(), [[true, false, "(done)"], [false, true, "(skipped)"], [false, true, "(skipped)"], [true, false, "(done)"]]);
        assert.equal(await p.$eval("#rvSteps", (o) => o.getAttribute("aria-label")), "Review sent");
        assert.equal(await count(p, "#rvSteps [aria-current]"), 0);
        assert.equal(await focused(), "rvH3", "focus on Review sent");
        await p.click("#rvClose"); await p.waitForTimeout(400);
        assert.equal(await p.evaluate(() => document.activeElement.classList.contains("rv-person") || document.activeElement.id === "sessionsTitle"), true, "focus went to " + await focused());
      });
    }
    await check(`BL-B29 ${size}: the error shows under its control, above the footer, and clears on edit`, async () => {
      await go(p, "sessions");
      await openReview();
      const ring = await p.$eval("#rvOutcome [data-out=great]", (b) => { const a = b.getBoundingClientRect(), c = b.closest(".rv-panels"), k = c.getBoundingClientRect(), cs = getComputedStyle(c);
        return [a.left - (k.left + parseFloat(cs.borderLeftWidth)), k.right - parseFloat(cs.borderRightWidth) - a.right]; });
      assert.ok(ring[0] >= 4 && ring[1] >= 4, "the focus ring is clipped at the sides: room " + ring);
      await p.click("#rvNext"); await p.waitForTimeout(200);
      assert.match(await text(p, "#rvError"), /Pick how it went/);
      assert.equal(await p.$eval("#rvError", (e) => e.previousElementSibling.id), "rvOutcome");
      const r = await p.$eval("#rvError", (e) => e.getBoundingClientRect().toJSON());
      assert.ok(r.height > 0 && r.bottom <= await footTop() + 1, `error ${r.top}-${r.bottom}, footer ${await footTop()}`);
      await p.click("#rvOutcome [data-out=good]");
      assert.equal(await text(p, "#rvError"), "", "cleared by a pick");
      await p.click("#rvNext"); await p.waitForTimeout(300); await p.click("#rvNext"); await p.waitForTimeout(300);
      await p.fill("#rvNote", "call me 555 123 4567"); await p.click("#rvNext"); await p.waitForTimeout(300);
      assert.match(await text(p, "#rvError"), /contact details/i);
      assert.equal(await p.$eval("#rvError", (e) => e.previousElementSibling.id), "rvNote");
      assert.equal(await p.getAttribute("#rvNote", "aria-invalid"), "true");
      assert.match(await p.getAttribute("#rvNote", "aria-describedby"), /rvError/);
      const r2 = await p.$eval("#rvError", (e) => e.getBoundingClientRect().toJSON());
      assert.ok(r2.height > 0 && r2.bottom <= await footTop() + 1, `error ${r2.top}-${r2.bottom}, footer ${await footTop()}`);
      await p.type("#rvNote", "!");
      assert.equal(await text(p, "#rvError"), "", "cleared on edit");
      assert.equal(await p.getAttribute("#rvNote", "aria-invalid"), null);
      assert.equal(await p.evaluate(() => document.querySelector("#rvNote").labels[0].textContent.trim()), "Add a note (optional)", "BL-M21 the note has a real label");
      await noHScroll(p);
    });
    await check(`BL-B33 ${size}: Skip is at least 44 × 44`, async () => {
      await p.click("#rvBack"); await p.waitForTimeout(300);
      const b = await p.$eval("#rvSkip", (x) => x.getBoundingClientRect().toJSON());
      assert.ok(b.width >= 44 && b.height >= 44, `${b.width}×${b.height}`);
      await shot(p, `cs1-${size}-shoutouts`);
    });
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await check(`review sheet ${size}: no console errors`, async () => noErrors(p));
    await p.context().close();
  }
  {
    const p = await open(browser, "small", "", { reducedMotion: "reduce" });
    await signIn(p);
    await go(p, "sessions");
    await check("BL-B32 reduced motion: no ping disc over the Review sent check", async () => {
      await p.locator("#reviewList .rv-person").first().click(); await p.waitForTimeout(300);
      await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.click("#rvSkip"); await p.waitForTimeout(200);
      const noteTop = await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top));
      await p.click("#rvSkip"); await p.waitForTimeout(400);
      assert.ok(await p.isVisible(".rv-done"));
      assert.equal(await p.$eval("#reviewSheet", (d) => Math.round(d.getBoundingClientRect().top)), noteTop, "BL-M18 at 320: Review sent keeps the sheet's height");
      assert.equal(await p.$eval(".done-mark .ping", (x) => getComputedStyle(x).display), "none");
      assert.equal(await p.$eval(".done-mark path", (x) => getComputedStyle(x).strokeDashoffset), "0px");
    });
    await p.context().close();
  }

  /* Slice LK5: Shows up. A quiet badge on rows, request cards and profiles (Maya and Dev have it in the demo), my own
     "2 of 5" on You (the past Test Days' check-ins), and a no-show review lands in the Moderate tab with the member's record. */
  for (const size of ["small", "phone", "desktop"]) {
    const p = await open(browser, size);
    await signIn(p);
    await check(`LK5 ${size}: You reads 2 of 5 toward the Shows up badge, and nothing else about reliability`, async () => {
      await go(p, "you");
      assert.equal(await text(p, "#youRely"), "2 of 5 sessions kept toward your Shows up badge.");
      assert.equal(await count(p, "#youBadges .pill-ok"), 0, "no badge yet");
      await noHScroll(p);
      await shot(p, `lk5-${size}-you`);
    });
    await check(`LK5 ${size}: Maya's row on Partners carries a quiet Shows up pill after her level; a host without it has none`, async () => {
      await go(p, "partners"); await p.waitForTimeout(400);
      const pills = await p.$$eval("#cards .p-card", (cs) => cs.map((c) => [c.querySelector(".p-name .who")?.textContent, c.querySelector(".p-up")?.textContent || ""]));
      const maya = pills.find(([n]) => n === "Maya L."), rhea = pills.find(([n]) => n && n !== "Maya L." && n !== "Dev P.");
      assert.ok(maya, "Maya's row is listed: " + JSON.stringify(pills)); assert.equal(maya[1], "Shows up");
      if (rhea) assert.equal(rhea[1], "", `${rhea[0]} has no pill`);
      assert.equal(await p.$eval("#cards .p-up", (x) => x.previousElementSibling.classList.contains("p-lv")), true, "after the level");
      await noHScroll(p);
      await shot(p, `lk5-${size}-partners`);
    });
    if (size !== "desktop") await check(`LK5 ${size}: Maya's profile: the Shows up pill is a 44px button that explains itself on tap`, async () => {
      await p.click('#cards .p-card .who[data-member="h1"]'); await p.waitForSelector("#memberSheet[open]"); await p.waitForTimeout(500);
      const b = await p.$eval("#memberBody .up-btn", (x) => ({ h: x.getBoundingClientRect().height, exp: x.getAttribute("aria-expanded"), t: x.textContent.trim() }));
      assert.deepEqual([b.t, b.exp], ["Shows up", "false"]); assert.ok(b.h >= 44, `${b.h}px`);
      assert.equal(await p.isVisible("#memberUpWhy"), false);
      await p.click("#memberBody .up-btn");
      assert.equal(await text(p, "#memberUpWhy"), "Shows up: kept 5 or more locked-in sessions.");
      assert.equal(await p.getAttribute("#memberBody .up-btn", "aria-expanded"), "true");
      await shot(p, `lk5-${size}-profile`);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    });
    await check(`LK5 ${size}: no console errors`, async () => noErrors(p));
    await p.context().close();
  }
  {
    /* the no-show in the Moderate tab: signed in with the seeded Leo session kept (it is mine to move in time) */
    const p = await open(browser, "phone");
    await signIn(p, { leo: true });
    await check("scan#65 scan#92 LK5 a no-show review lands in the Moderate tab with the member's exact Shows up record (I checked in, Leo never did)", async () => {
      // the Leo session: I check in, it ends, and Leo's (scripted) check-in is taken out, so he is a no-show I can count
      const ok = await p.evaluate(async () => {
        const mod = await import(new URL("js/api.js", location.href).href);
        if (!mod.demoJump("lk-leo", "checkin")) return false;
        await mod.api.checkin("lk-leo"); await new Promise((r) => setTimeout(r, 400));
        mod.demoJump("lk-leo", "end");
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        db.checkins = db.checkins.filter((c) => !(c.session_id === "lk-leo" && c.lifter_id === "h7"));
        db.autos = (db.autos || []).filter((a) => a.session_id !== "lk-leo");
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
        return true;
      });
      assert.ok(ok, "the Leo session is mine to move");
      await p.reload(); await p.waitForTimeout(1000);
      await go(p, "sessions"); await p.waitForTimeout(400);
      const who = "h7";
      await p.click('#reviewList .rv-person[data-review="h7"]'); await p.waitForSelector("#reviewSheet[open]"); await p.waitForTimeout(300);
      await p.click("#rvOutcome [data-out=no_show]"); await p.click("#rvNext"); await p.waitForTimeout(600);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      await p.evaluate(async () => { const { api } = await import(new URL("js/api.js", location.href).href); await api.demoModerator(true); });
      await p.reload(); await p.waitForTimeout(1000); await go(p, "mod"); await p.waitForTimeout(600);
      const cards = await p.$$eval("#modList .mod-card", (cs) => cs.map((c) => ({ text: c.textContent.replace(/\s+/g, " "), member: c.querySelector("[data-member]")?.dataset.member, rely: c.querySelector(".mod-rely")?.textContent || "" })));
      const c = cards.find((x) => x.member === who && /No-show/.test(x.text));
      assert.ok(c, "the no-show is in the queue: " + JSON.stringify(cards.map((x) => x.text.slice(0, 60))));
      assert.equal(c.rely, "Shows up record: 0 kept · 0 late · 1 no-show, of 1 counted");
      await noHScroll(p);
      await p.evaluate((who) => [...document.querySelectorAll("#modList .mod-card")].find((c) => c.querySelector(`[data-member="${who}"]`) && /No-show/.test(c.textContent))?.scrollIntoView({ block: "center" }), who);
      await shot(p, "lk5-390-moderate");
    });
    await check("LK5 the no-show in the Moderate tab: no console errors", async () => noErrors(p));
    await p.context().close();
  }
  {
    /* the request card's person carries the pill (Maya asks to join my session): a host's answer card, from the demo store */
    const p = await open(browser, "phone");
    await signIn(p);
    await check("LK5 390: a request from Maya on Needs your answer shows her Shows up pill after her level", async () => {
      await p.evaluate(async () => {
        const { api } = await import(new URL("js/api.js", location.href).href);
        const r = await api.post({ focus: "Push", gym_id: "s0001", gym: "Sample Barbell Club · Demo City", date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), start_min: 18 * 60, tz: "America/Los_Angeles", partners_wanted: 1, level: "intermediate", note: "" });
        const db = JSON.parse(localStorage.getItem("spotme_demo_v1"));
        const sid = (r && r.session && r.session.id) || db.sessions.filter((s) => s.host_id === "me").at(-1).id;
        const at = new Date().toISOString();
        db.autos = (db.autos || []).filter((a) => a.session_id !== sid);   // the samples' own requests would race this one
        db.partners.push({ session_id: sid, lifter_id: "h1", joined_at: at, status: "requested", requested_at: at, locked_at: null, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
        localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
      });
      await p.reload(); await p.waitForTimeout(1000); await go(p, "sessions"); await p.waitForTimeout(500);
      const who = await p.$$eval("#answerList .rq-who", (xs) => xs.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
      assert.ok(who.some((t) => /^Maya L\. · Intermediate Shows up/.test(t)), JSON.stringify(who));
      await shot(p, "lk5-390-request");
    });
    await check("LK5 request card: no console errors", async () => noErrors(p));
    await p.context().close();
  }

  /* Slice CS2: the PR helix (BL pr-helix). Frames only while something moves; the lift-off waits until the card is above
     the bottom bar; one lap, then rest, with Play / Pause / Replay; Enter opens a PR and leaves it open; reduced motion
     (live) snaps every move; 44px buttons; the 320 sheet keeps its unit; Sample labels; a capped drag on desktop. */
  const hxWatch = (p) => p.evaluate(() => {
    // counts the frames the helix asks for (by the caller's stack) and every transform it writes, per sheet
    if (!window.__hx) {
      window.__hx = { raf: 0, tf: new Map() };
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => { if (/helix\.js/.test(new Error().stack || "")) window.__hx.raf++; return raf(f); };
      new MutationObserver((ms) => { for (const m of ms) { const el = m.target; if (!el.classList.contains("hx-sheet")) continue;
        const t = el.style.transform, a = window.__hx.tf.get(el) || []; if (a.at(-1) !== t) a.push(t); window.__hx.tf.set(el, a); } })
        .observe(document.querySelector("#prHelix"), { attributes: true, attributeFilter: ["style"], subtree: true });
    }
    window.__hx.raf = 0; window.__hx.tf = new Map();
  });
  const hxRead = (p) => p.evaluate(() => ({ raf: window.__hx.raf, most: Math.max(0, ...[...window.__hx.tf.values()].map((a) => a.length)) }));
  const hxShow = (p) => p.evaluate(() => document.querySelector("#prHelix .hx-scene").scrollIntoView({ block: "center" }));
  const hxMode = (p) => p.evaluate(() => document.querySelector("#prHelix").dataset.mode);
  {
    const p = await open(browser, "phone");
    await go(p, "feed");
    const shown = !(await p.evaluate(() => document.querySelector("#prHelix").hidden));
    await check("BL-B44 390: the demo has a PR helix, and every sheet says Sample like the feed cards below it", async () => {
      assert.ok(shown, "the demo feed has 3 or more PRs this week");
      const tags = await p.$$eval("#prHelix .hx-sheet", (s) => s.map((x) => x.querySelector(".hx-pr .pill")?.textContent || ""));
      assert.ok(tags.length >= 3 && tags.every((t) => t === "Sample"), JSON.stringify(tags));
      for (const m of await p.$$eval("#prHelix .hx-more", (s) => s.map((x) => x.textContent))) assert.match(m, /^\+\d+ more$/);
    });
    await check("BL-B47 390: the lift-off waits while the card only peeks behind the bottom bar, then plays once it is in view", async () => {
      await p.evaluate(() => { const r = document.querySelector("#prHelix .hx-scene").getBoundingClientRect(); scrollBy(0, r.top - (innerHeight - 60)); });
      await p.waitForTimeout(1200);
      assert.equal(await p.evaluate(() => document.querySelector("#prHelix").style.getPropertyValue("--hx-lift")), "0", "still on the pile");
      assert.equal(await hxMode(p), "ready");
      await hxShow(p); await p.waitForTimeout(1200);
      assert.equal(await p.evaluate(() => document.querySelector("#prHelix").style.getPropertyValue("--hx-lift")), "1", "lifted");
      assert.equal(await hxMode(p), "playing");
      assert.equal(await p.getAttribute("#prHelix .hx-play", "aria-label"), "Pause the tour");
    });
    await check("BL-B45 BL-M24 390: the tour is not read out; one sheet is exposed; the counter has a spoken label and no live region", async () => {
      assert.equal(await text(p, "#prHelix .hx-status"), "", "the tour wrote nothing to the status line");
      assert.equal(await p.getAttribute("#prHelix .hx-count", "aria-live"), null);
      assert.match(await p.getAttribute("#prHelix .hx-count", "aria-label"), /^PR \d of \d$/);
      assert.equal(await count(p, "#prHelix .hx-sheet:not([aria-hidden=true])"), 1);
    });
    await check("BL-M23 BL-B46 390: Pause holds the tour and no frame runs at rest; Next is read out; Play answers at once", async () => {
      await p.click("#prHelix .hx-play"); assert.equal(await hxMode(p), "paused");
      assert.equal(await p.getAttribute("#prHelix .hx-play", "aria-label"), "Play the tour");
      await p.waitForTimeout(1200); await hxWatch(p);
      const c0 = await text(p, "#prHelix .hx-count");
      await p.waitForTimeout(3000);
      assert.equal(await text(p, "#prHelix .hx-count"), c0, "paused");
      assert.deepEqual(await hxRead(p), { raf: 0, most: 0 }, "no frames, no writes at rest");
      await p.click('#prHelix [data-hx="1"]'); await p.waitForTimeout(300);
      assert.match(await text(p, "#prHelix .hx-status"), /^PR \d of \d: .+, .+, .+$/);
      await p.waitForTimeout(1500); await hxWatch(p); await p.waitForTimeout(1000);
      assert.equal((await hxRead(p)).raf, 0, "settled after the step");
      const c1 = await text(p, "#prHelix .hx-count");
      await p.click("#prHelix .hx-play"); assert.equal(await hxMode(p), "playing");
      await p.mouse.move(5, 5); await p.waitForTimeout(1300);
      assert.notEqual(await text(p, "#prHelix .hx-count"), c1, "Play steps within a moment");
    });
    await check("BL-B43 BL-B58 390: Enter on the focused helix opens the front workout and leaves it open; the tour pauses", async () => {
      await p.focus("#prHelix .hx-scene"); await p.keyboard.press("Enter"); await p.waitForTimeout(600);
      assert.ok(await p.evaluate(() => document.querySelector("#workoutSheet").open), "the workout sheet stays open");
      assert.equal(await hxMode(p), "paused");
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => document.activeElement?.classList.contains("hx-scene")), "focus back on the helix");
      await p.keyboard.press(" "); await p.waitForTimeout(600);
      assert.ok(await p.evaluate(() => document.querySelector("#workoutSheet").open), "Space opens it too");
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    });
    await check("BL-B49 BL-M29 390: the controls are 44px; the touch hint shows; the front sheet carries its open sign", async () => {
      const bs = await p.$$eval("#prHelix .hx-controls button", (b) => b.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      assert.equal(bs.length, 3); assert.ok(bs.every(([w, h]) => w >= 44 && h >= 44), JSON.stringify(bs));
      assert.equal((await p.innerText("#prHelix .hx-hint")).trim(), "Swipe · tap to open");
      assert.equal(await p.$eval("#prHelix .hx-sheet.is-front .hx-go", (x) => getComputedStyle(x).opacity), "1");
      await noHScroll(p);
      await p.evaluate(() => document.activeElement?.blur()); await hxShow(p); await shot(p, "cs2-390-helix");
    });
    await check("BL-M27 390: switching reduced motion on while it plays pauses the tour", async () => {
      await p.click("#prHelix .hx-play"); assert.equal(await hxMode(p), "playing");
      await p.emulateMedia({ reducedMotion: "reduce" }); await p.waitForTimeout(300);
      assert.equal(await hxMode(p), "paused");
      await p.emulateMedia({ reducedMotion: "no-preference" });
    });
    await check("CS2 390: no console errors", async () => noErrors(p));
    await p.context().close();
  }
  {
    const p = await open(browser, "phone", "", { reducedMotion: "reduce" });
    await go(p, "feed"); await hxShow(p); await p.waitForTimeout(800);
    await check("BL-B48 390 reduced motion: no tour on its own, no frames; a side tap, Next and a swipe each jump in one write", async () => {
      assert.equal(await hxMode(p), "ready");
      await hxWatch(p);
      const c0 = await text(p, "#prHelix .hx-count");
      await p.waitForTimeout(3000);
      assert.equal(await text(p, "#prHelix .hx-count"), c0, "no tour");
      assert.equal((await hxRead(p)).raf, 0);
      // a tap on the sheet to the right of the front one
      const side = await p.evaluate(() => { const r = document.querySelector("#prHelix .hx-scene").getBoundingClientRect(); return { x: r.right - 12, y: r.top + r.height / 2 }; });
      await p.mouse.click(side.x, side.y); await p.waitForTimeout(900);
      let r = await hxRead(p);
      assert.equal(r.raf, 0, "no frames"); assert.ok(r.most <= 1, `at most one transform per sheet, saw ${r.most}`);
      assert.notEqual(await text(p, "#prHelix .hx-count"), c0, "the side sheet came to the front");
      assert.equal(await p.evaluate(() => document.querySelector("#workoutSheet").open), false);
      await hxWatch(p); await p.click('#prHelix [data-hx="1"]'); await p.waitForTimeout(900);
      r = await hxRead(p); assert.equal(r.raf, 0); assert.ok(r.most <= 1, `Next: ${r.most}`);
      await shot(p, "cs2-390-reduced");
    });
    await check("BL-B48 390 reduced motion: Play swaps one sheet at a time with no frames", async () => {
      await hxWatch(p); const c0 = await text(p, "#prHelix .hx-count");
      await p.click("#prHelix .hx-play"); await p.mouse.move(5, 5); await p.waitForTimeout(1200);
      assert.notEqual(await text(p, "#prHelix .hx-count"), c0);
      assert.equal((await hxRead(p)).raf, 0);
      await p.click("#prHelix .hx-play"); assert.equal(await hxMode(p), "paused");
    });
    await check("CS2 reduced motion: no console errors", async () => noErrors(p));
    await p.context().close();
  }
  {
    const p = await open(browser, "small");
    await go(p, "feed"); await hxShow(p); await p.waitForTimeout(1400);
    await check("BL-B50 320: the sheet's PR keeps its unit (not clipped), the buttons are 44px, no sideways scroll", async () => {
      await p.click("#prHelix .hx-play");
      const big = await p.$$eval("#prHelix .hx-sheet .hx-big", (s) => s.map((x) => x.scrollHeight - x.clientHeight));
      assert.ok(big.every((d) => d <= 1), "clipped: " + JSON.stringify(big));
      const sh = await p.$eval("#prHelix .hx-sheet.is-front", (x) => x.scrollHeight - x.clientHeight);
      assert.ok(sh <= 1, `sheet content overflows by ${sh}px`);
      const bs = await p.$$eval("#prHelix .hx-controls button", (b) => b.map((x) => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height)));
      assert.ok(bs.every((v) => v >= 44), JSON.stringify(bs));
      await noHScroll(p);
      await shot(p, "cs2-320-helix");
    });
    await check("CS2 320: no console errors", async () => noErrors(p));
    await p.context().close();
  }
  {
    const p = await open(browser, "desktop");
    await go(p, "feed"); await hxShow(p); await p.waitForTimeout(1400);
    await check("BL-B52 BL-M31 1280: a 300px drag turns two sheets (capped travel), and the mouse hint says click", async () => {
      assert.equal((await p.innerText("#prHelix .hx-hint")).trim(), "Drag or arrow keys · click to open");
      await p.click("#prHelix .hx-play");
      const n = await count(p, "#prHelix .hx-sheet");
      const front = async () => Number((await text(p, "#prHelix .hx-count")).split(" / ")[0]);
      const f0 = await front();
      const b = await p.locator("#prHelix .hx-scene").boundingBox();
      const y = b.y + b.height / 2, x = b.x + b.width / 2;
      await p.mouse.move(x, y); await p.mouse.down();
      for (let i = 1; i <= 10; i++) await p.mouse.move(x - i * 30, y);
      await p.mouse.up(); await p.waitForTimeout(1200);
      assert.equal(await front(), ((f0 - 1 + 2) % n) + 1, "two sheets");
      assert.equal(await p.evaluate(() => document.querySelector("#workoutSheet").open), false, "a drag never opens");
      await shot(p, "cs2-1280-helix");
    });
    await check("CS2 1280: no console errors", async () => noErrors(p));
    await p.context().close();
  }

  /* ── MOOD: "How are you feeling?" on the Feed (owner request, Dec 15) ── */
  {
    const moodShot = shot;
    for (const size of ["phone", "small", "desktop"]) {
      const px = size === "phone" ? 390 : size === "small" ? 320 : 1280;
      const p = await open(browser, size, "#feed");
      await check(`MOOD ${px}: signed out there is no mood card; signed in it sits under the head, above the install banner: a 16px field, a live n/29 counter, a quiet Save (the coral stays on Log workout)`, async () => {
        assert.equal(await p.isVisible("#moodWrap"), false, "signed out: not shown");
        await signIn(p);
        await go(p, "feed");
        assert.equal(await p.isVisible("#moodWrap"), true);
        assert.equal(await text(p, "label[for=moodInput]"), "How are you feeling?");
        const order = await p.evaluate(() => { const a = document.querySelector("#moodWrap"), b = document.querySelector("#installBanner"), w = document.querySelector("#reviewWall"); return [!!(w.compareDocumentPosition(a) & 4), !!(a.compareDocumentPosition(b) & 4)]; });
        assert.deepEqual(order, [true, true], "below the hero, above the install banner");
        const f = await p.$eval("#moodInput", (e) => ({ size: parseFloat(getComputedStyle(e).fontSize), h: e.getBoundingClientRect().height }));
        assert.ok(f.size >= 16 && f.h >= 44, JSON.stringify(f));
        const b = await p.locator("#moodSave").boundingBox(); assert.ok(b.height >= 44 && b.width >= 44, JSON.stringify(b));
        assert.ok(await p.$eval("#moodSave", (e) => e.classList.contains("btn-secondary") && !e.classList.contains("btn-brand")), "Save is quiet");
        assert.equal(await text(p, "#moodCount"), "0/29");
        await p.fill("#moodInput", "Leg day");
        assert.equal(await text(p, "#moodCount"), "7/29");
        await p.fill("#moodInput", "x".repeat(40));
        assert.equal(await p.inputValue("#moodInput"), "x".repeat(29), "never more than 29");
        assert.equal(await text(p, "#moodCount"), "29/29");
        await p.fill("#moodInput", "💪".repeat(31));
        assert.equal(await p.inputValue("#moodInput"), "💪".repeat(29), "29 emoji fit, none split");
        assert.equal(await text(p, "#moodCount"), "29/29");
        await p.fill("#moodInput", "");
        await moodShot(p, `mood-card-${px}`);
        await noHScroll(p);
        noErrors(p);
      });
      await check(`MOOD ${px}: a phone number is refused with the sentence; a good mood saves, reads back with Edit and Clear, and shows under my name on my feed card, my Online tile and You`, async () => {
        await p.fill("#moodInput", "text me 714 555 0134"); await p.click("#moodSave"); await p.waitForTimeout(300);
        assert.equal(await text(p, "#moodError"), 'Take out "714 555 0134". Your mood is shown to other members.');
        assert.equal(await p.getAttribute("#moodInput", "aria-invalid"), "true");
        await moodShot(p, `mood-refused-${px}`);
        await p.fill("#moodInput", "Leg day, wish me luck 🦵"); await p.click("#moodSave"); await p.waitForTimeout(700);
        assert.equal(await text(p, "#moodError"), "");
        assert.equal(await p.isVisible("#moodView"), true); assert.equal(await p.isVisible("#moodEdit"), false);
        assert.equal(await text(p, "#moodNow"), "“Leg day, wish me luck 🦵”");
        assert.deepEqual(await p.evaluate(() => { const m = JSON.parse(localStorage.getItem("spotme_demo_v1")).me; return [m.mood, typeof m.mood_at]; }), ["Leg day, wish me luck 🦵", "string"]);
        await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(900);
        assert.match(await text(p, "#onlineList .is-you"), /Leg day, wish me luck/, "my Online tile");
        await moodShot(p, `mood-set-${px}`);
        await go(p, "you"); await p.waitForTimeout(300);
        assert.equal(await text(p, "#youMood"), "Feeling: “Leg day, wish me luck 🦵”");
        await moodShot(p, `mood-you-${px}`);
        await noHScroll(p);
        await go(p, "feed");
        await p.click("#moodEditBtn"); await p.waitForTimeout(150);
        assert.equal(await p.inputValue("#moodInput"), "Leg day, wish me luck 🦵", "Edit opens with it");
        assert.equal(await text(p, "#moodCount"), "23/29");
        await p.keyboard.press("Escape"); await p.waitForTimeout(150);
        assert.equal(await p.isVisible("#moodView"), true, "Escape puts it back");
        if (AXE) await axeClean(p, "#moodWrap");
        noErrors(p);
      });
      await check(`MOOD ${px}: sample members' moods show under their names on feed cards, Online tiles and the profile (escaped), with Report on the profile; Clear removes mine`, async () => {
        // a sample member's mood written as markup stays text
        await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); db.members.h1.mood = "<img src=x onerror=window.__pwn=1>"; db.members.h1.mood_at = new Date().toISOString(); localStorage.setItem("spotme_demo_v1", JSON.stringify(db)); });
        await p.reload(); await p.waitForTimeout(1200); await go(p, "feed"); await p.waitForTimeout(600);
        assert.equal(await p.evaluate(() => window.__pwn), undefined);
        assert.equal(await p.locator("#feedList img[src=x], #onlineList img[src=x]").count(), 0);
        const tags = await p.locator("#feedList .mood-tag").allTextContents();
        assert.ok(tags.length > 0, "sample moods on feed cards");
        assert.ok(tags.some((t) => t.includes("<img src=x")), tags.join(" | "));
        const tiles = await p.locator("#onlineList .on-mood").allTextContents();
        assert.ok(tiles.some((t) => /Chasing a bench PR/.test(t)), tiles.join(" | "));
        const dev = p.locator("#feedList .w-card", { has: p.locator(".mood-tag", { hasText: "Chasing a bench PR" }) }).first();
        if (await dev.count()) await dev.scrollIntoViewIfNeeded();
        await moodShot(p, `mood-feed-${px}`);
        // open the profile of the member whose card carries a mood
        await p.evaluate(() => { const b = [...document.querySelectorAll("#feedList [data-member]")].find((x) => x.closest(".w-card")?.querySelector(".mood-tag")?.textContent.includes("Chasing")); b?.click(); });
        await p.waitForSelector("#memberSheet[open]"); await p.waitForTimeout(500);
        assert.match(await text(p, "#memberBody .pf-mood"), /Chasing a bench PR/);
        assert.equal(await p.isVisible("[data-mood-report]"), true);
        const r = await p.locator("[data-mood-report]").boundingBox(); assert.ok(r.height >= 44, "a reachable Report");
        await moodShot(p, `mood-profile-${px}`);
        if (AXE) await axeClean(p, "#memberSheet");
        await p.click("[data-mood-report]"); await p.waitForSelector("#reportSheet[open]");
        assert.match(await text(p, "#rTarget"), /mood/);
        await p.keyboard.press("Escape"); await p.waitForTimeout(200); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
        await p.click("#moodClear"); await p.waitForTimeout(600);
        assert.equal(await p.isVisible("#moodEdit"), true);
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).me.mood), null);
        await go(p, "you"); assert.equal(await p.isVisible("#youMood"), false);
        await noHScroll(p);
        noErrors(p);
      });
      await check(`MOOD ${px}: a mood older than 24 hours is gone everywhere (the demo answers null, as the server)`, async () => {
        await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); db.me.mood = "Yesterday's mood"; db.me.mood_at = new Date(Date.now() - 24 * 36e5 - 1000).toISOString(); localStorage.setItem("spotme_demo_v1", JSON.stringify(db)); });
        await p.reload(); await p.waitForTimeout(1200); await go(p, "feed");
        assert.equal(await p.isVisible("#moodEdit"), true, "nothing set: the field");
        assert.ok(!(await p.locator("body").innerText()).includes("Yesterday's mood"));
        noErrors(p);
      });
      if (size === "phone") await check("MOOD 390 moderation: a reported member's card shows their mood, and Clear mood clears it (Mood cleared.)", async () => {
        await p.evaluate(async () => {
          const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); db.members.h7.mood = "Sample mood to review"; db.members.h7.mood_at = new Date().toISOString(); localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
          const { api } = await import(new URL("js/api.js", location.href).href); await api.demoModerator(true);
        });
        await p.reload(); await p.waitForTimeout(1000); await go(p, "mod"); await p.waitForTimeout(600);
        const card = p.locator("#modList .mod-card", { hasText: "Mood: Sample mood to review" }).first();
        assert.equal(await card.count(), 1);
        await card.scrollIntoViewIfNeeded(); await moodShot(p, "mood-moderate-390");
        await card.locator("[data-mood-clear]").click(); await p.waitForTimeout(600);
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).members.h7.mood), null);
        assert.equal(await text(p, "#toast"), "Mood cleared.");
        await noHScroll(p);
        noErrors(p);
      });
      await p.context().close();
    }
    /* live: the same card calls mood_save on the server and shows what it answers */
    await check("MOOD live: Save sends mood_save with the text, shows the server's refusal as is, and reads back the server's me", async () => {
      const sent = [];
      const me = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Chris Hall", level: "intermediate", stats: {}, role: "member", mood: null, mood_at: null, onboarded: true };
      const p = await openLive(browser, "phone", "#feed", {
        init: () => { localStorage.setItem("spotme_auth", JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 3600e3 })); localStorage.setItem("spotme_known", "1"); },
        reply: (path, body) => {
          if (body.action === "board") return { sessions: [], me, typed: [] };
          if (body.action === "mood_save") { sent.push(body.mood); return body.mood === "nope" ? { __status: 400, message: "Server said no." } : { me: { ...me, mood: body.mood, mood_at: new Date().toISOString() } }; }
          return MEMBER_EMPTY[body.action] || null;
        },
      });
      await p.waitForTimeout(800);
      if (!(await p.isVisible("#moodWrap"))) { await p.context().close(); throw new Error("the card isn't shown for a live signed-in member"); }
      await p.fill("#moodInput", "nope"); await p.click("#moodSave"); await p.waitForTimeout(500);
      assert.equal(await text(p, "#moodError"), "Server said no.");
      await p.fill("#moodInput", "Back squat day"); await p.click("#moodSave"); await p.waitForTimeout(600);
      assert.deepEqual(sent, ["nope", "Back squat day"]);
      assert.equal(await text(p, "#moodNow"), "“Back squat day”");
      await p.context().close();
    });
  }

  /* ── PHOTO: gym photos, taken at the gym, stamped, screened (owner request, Dec 15) ── */
  {
    const CHUZE = { latitude: 33.8591, longitude: -117.9205 };   // Chuze Fitness · Fullerton (g00kt) in the directory
    const near = { latitude: CHUZE.latitude + 0.0009, longitude: CHUZE.longitude, accuracy: 25 };   // about 100 m north
    const STAMP = /^Chuze Fitness · Fullerton · \d\d\/\d\d\/\d{4} · \d{1,2}:\d\d (AM|PM)$/;
    const openGeo = async (size, hash = "#feed") => {
      const ctx = await browser.newContext({ ...sizes[size], geolocation: near, permissions: ["geolocation"] });
      const page = await ctx.newPage();
      page.errors = [];
      page.on("pageerror", (e) => page.errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
      await page.goto(URL + "/"); await page.evaluate(() => localStorage.clear());
      await page.goto(URL + "/" + hash); await page.reload(); await page.waitForTimeout(1100);
      await page.evaluate(() => document.querySelector("#installX")?.click());
      return page;
    };
    /* a real JPEG (the browser's own encoder), with an EXIF block put in after its start: the page must drop it */
    const photoFile = async (p) => {
      const b64 = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 900; c.height = 1200; const g = c.getContext("2d");
        g.fillStyle = "#2b2824"; g.fillRect(0, 0, 900, 1200); g.fillStyle = "#f3573f"; g.fillRect(120, 500, 660, 60); return c.toDataURL("image/jpeg", 0.9).split(",")[1]; });
      const jpg = Buffer.from(b64, "base64"), exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 16]), Buffer.from("Exif\0\0GPS-HOME!", "latin1").subarray(0, 14)]);
      return { name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]) };
    };
    const take = async (p, file) => {
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.locator("[data-photo-add]:visible").first().click()]);
      await chooser.setFiles(file); await p.waitForTimeout(1500);
    };
    for (const size of ["phone", "small", "desktop"]) {
      const px = size === "phone" ? 390 : size === "small" ? 320 : 1280;
      const p = await openGeo(size);
      let file;
      await check(`PHOTO ${px}: no Add a photo until At the gym at a listed gym (a sample gym has no map position); then the status panel and You offer it, quiet and 44px`, async () => {
        await signIn(p);
        file = await photoFile(p);
        await go(p, "you");
        assert.equal(await p.isVisible("#youPhotos"), true);
        assert.equal(await count(p, "#youPhotos [data-photo-add]"), 0, "not at the gym: no button");
        assert.match(await text(p, "#youPhotosBody"), /set your status to At the gym/);
        await go(p, "feed");
        await pickGym(p, "#myStatus [data-st=gym]", "", "Sample Fitness");
        assert.equal(await count(p, "#statusPanel [data-photo-add]"), 0, "a sample gym: no photos");
        await p.evaluate(() => { const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); delete db.me.place_at; localStorage.setItem("spotme_demo_v1", JSON.stringify(db)); });   // past the 10-minute wait for a new gym
        await pickGym(p, "[data-st-change]", "Chuze Fullerton", "Chuze");
        assert.match(await text(p, "#statusPanel"), /At Chuze Fitness · Fullerton/);
        assert.equal(await text(p, "#statusPanel [data-photo-add]"), "Add a gym photo");
        await go(p, "you");
        const b = await p.locator("#youPhotos [data-photo-add]").boundingBox();
        assert.ok(b && b.height >= 44, JSON.stringify(b));
        assert.ok(await p.$eval("#youPhotos [data-photo-add]", (e) => e.classList.contains("btn-secondary")), "the coral stays on Log a workout");
        const inp = await p.$eval("#photoInput", (e) => ({ type: e.type, accept: e.accept, capture: e.getAttribute("capture"), multiple: e.multiple }));
        assert.deepEqual(inp, { type: "file", accept: "image/*", capture: "environment", multiple: false }, "the camera, not the camera roll");
        await p.evaluate(() => document.querySelector("#youPhotos").scrollIntoView({ block: "center" })); await shot(p, `photo-you-add-${px}`);
        await noHScroll(p);
      });
      await check(`PHOTO ${px}: far from the gym the photo is refused with the gym's name; a rough fix asks to step outside; nothing is added`, async () => {
        await p.context().setGeolocation({ latitude: 34.0522, longitude: -118.2437, accuracy: 20 });
        await take(p, file);
        assert.equal(await p.evaluate(() => document.querySelector("#photoSheet").open), true);
        assert.equal(await text(p, "#photoBody .form-error"), "You need to be at Chuze Fitness · Fullerton to add a photo.");
        assert.equal(await text(p, "#photoBody [data-photo-add]"), "Take it again");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        await p.context().setGeolocation({ ...near, accuracy: 600 });
        await take(p, file);
        assert.equal(await text(p, "#photoBody .form-error"), "Location too rough, step outside or try again.");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        assert.equal(await count(p, "#youPhotos .gph-thumb"), 0);
      });
      await check(`PHOTO ${px}: at the gym it's added with the stamp (gym · date · time), says the screen is a sample, shows in the grid; the viewer shows stamp and alt; Delete takes it away`, async () => {
        await p.context().setGeolocation(near);
        await take(p, file);
        assert.match(await text(p, "#photoBody .gph-stamp"), /Chuze Fitness · Fullerton · \d\d\/\d\d\/\d{4} · \d{1,2}:\d\d (AM|PM)/);
        assert.match(await text(p, "#photoBody"), /Added to your gym photos\. Sample: screening runs on the live site\./);
        await shot(p, `photo-added-${px}`);
        await noHScroll(p);
        await p.click("#photoBody [data-close]"); await p.waitForTimeout(600);
        assert.equal(await count(p, "#youPhotos .gph-thumb"), 1);
        assert.equal(await text(p, "#youPhotosCount"), "1/12");
        const alt = await p.getAttribute("#youPhotos .gph-thumb img", "alt");
        assert.match(alt, /^Photo at Chuze Fitness · Fullerton, \d\d\/\d\d\/\d{4}$/);
        await p.click("#youPhotos .gph-thumb"); await p.waitForSelector("#photoSheet[open]");
        assert.equal(await text(p, "#photoTitle"), "Your photo");
        assert.match((await text(p, "#photoBody .gph-stamp")).replace(/^Stamp: /, ""), STAMP);
        assert.equal(await p.getAttribute("#photoBody .gph-img", "alt"), alt);
        const img = await p.$eval("#photoBody .gph-img", (e) => ({ w: e.naturalWidth, h: e.naturalHeight, right: e.getBoundingClientRect().right }));
        assert.ok(img.w === 900 && img.h === 1200, `re-encoded at its size: ${JSON.stringify(img)}`);
        assert.ok(img.right <= (size === "desktop" ? 1280 : px), "fits the screen");
        assert.equal(await count(p, "#photoBody [data-photo-report]"), 0, "no Report on my own");
        if (size === "phone" && AXE) await axeClean(p, "#photoSheet");
        await shot(p, `photo-viewer-${px}`);
        await noHScroll(p);
        await p.click("#photoBody [data-photo-del]"); await p.waitForSelector("#confirmSheet[open]");
        await p.click("#confirmYes"); await p.waitForTimeout(700);
        assert.equal(await count(p, "#youPhotos .gph-thumb"), 0);
      });
      await check(`PHOTO ${px}: a sample member's profile shows their Sample photos (drawn, no people); the viewer offers Report, which reports This photo`, async () => {
        await go(p, "partners");
        await p.evaluate(() => { const b = document.createElement("button"); b.dataset.member = "h1"; document.querySelector("#cards").prepend(b); b.click(); b.remove(); });
        await p.waitForSelector("#memberSheet[open]"); await p.waitForTimeout(900);
        assert.equal(await text(p, "#memberPhotosHead"), "Gym photos");
        assert.equal(await count(p, "#memberPhotos .gph-thumb"), 3);
        assert.equal(await count(p, "#memberPhotos .gph-tag"), 3, "each marked Sample");
        assert.match(await p.getAttribute("#memberPhotos .gph-thumb img", "src"), /^data:image\/svg\+xml/);
        await shot(p, `photo-profile-${px}`);
        await noHScroll(p);
        await p.click("#memberPhotos .gph-thumb"); await p.waitForSelector("#photoSheet[open]");
        assert.match(await text(p, "#photoTitle"), /^Maya .*'s photo$/);
        assert.match(await text(p, "#photoBody .gph-stamp"), /Sample Barbell Club · Demo City · \d\d\/\d\d\/\d{4}/);
        await p.click("#photoBody [data-photo-report]"); await p.waitForSelector("#reportSheet[open]");
        assert.equal(await text(p, '#rTarget [aria-checked="true"]'), "This photo");
        await p.click('#rReason [data-v="Something else"]'); await p.click("#reportForm button[type=submit]"); await p.waitForTimeout(500);
        assert.equal(await p.evaluate(() => document.querySelector("#reportSheet").open), false);
        const rep = await p.evaluate(() => JSON.parse(localStorage.getItem("spotme_demo_v1")).reports.find((r) => r.kind === "photo"));
        assert.ok(rep && rep.subject === "sp1", JSON.stringify(rep));
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      });
      await check(`PHOTO ${px}: no console errors`, async () => noErrors(p));
      await p.context().close();
    }
    /* live: the same flow sends photo_add with the position and a stripped JPEG, and shows what the server answers */
    await check("PHOTO live: Add a photo sends gym_id, the position and a JPEG without EXIF; the server's refusal shows its sentence and never the photo; pending says it's being checked", async () => {
      const sent = [];
      const me = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Chris Hall", level: "intermediate", stats: {}, role: "member", mood: null, mood_at: null, onboarded: true };
      const st = { status: "gym", gym: "Chuze Fitness · Fullerton", gym_id: "g00kt", until: new Date(Date.now() + 80 * 60000).toISOString(), hidden: false, picked: true };
      let answer = "refused";
      const ctxOpts = { geolocation: near, permissions: ["geolocation"] };
      const p = await openLive(browser, "phone", "#you", {
        ctx: ctxOpts,
        init: () => { localStorage.setItem("spotme_auth", JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 3600e3 })); localStorage.setItem("spotme_known", "1"); },
        reply: (path, body) => {
          if (body.action === "board") return { sessions: [], me, typed: [] };
          if (body.action === "pulse") return { now: new Date().toISOString(), code: "ok", me: st, people: [], counts: { online: 0, gym: 1, spot: 0 }, inbox: null };
          if (body.action === "photos") return { photos: [] };
          if (body.action === "photo_add") {
            sent.push(body);
            if (answer === "refused") return { __status: 422, message: "This photo can't be posted. Spot Me doesn't allow nudity.", code: "refused" };
            return { photo: { id: "p1", url: "", stamp: "Chuze Fitness · Fullerton · 12/15/2026 · 6:37 AM", place: "Chuze Fitness · Fullerton", at: "2026-12-15T14:37:00Z", alt: "Photo at Chuze Fitness · Fullerton, 12/15/2026", status: "pending" }, pending: true, message: "Your photo is being checked. It shows once it passes." };
          }
          return MEMBER_EMPTY[body.action] || null;
        },
      });
      try {
        await p.waitForTimeout(800); await p.evaluate(() => { location.hash = "#feed"; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = "#you"; }); await p.waitForTimeout(900);
        const f = await photoFile(p);
        await take(p, f);
        assert.equal(sent.length, 1, "one photo_add");
        const b = sent[0];
        assert.equal(b.gym_id, "g00kt"); assert.ok(Math.abs(b.lat - near.latitude) < 1e-6 && Math.abs(b.lng - near.longitude) < 1e-6 && b.accuracy === 25, JSON.stringify({ lat: b.lat, lng: b.lng, acc: b.accuracy }));
        const img = Buffer.from(b.image, "base64");
        assert.ok(img[0] === 0xff && img[1] === 0xd8, "a JPEG"); assert.ok(!img.includes(Buffer.from("Exif")) && !img.includes(Buffer.from("GPS-HOME")), "no EXIF");
        assert.ok(!("stamp" in b) && !("taken_at" in b), "the page never sends a stamp");
        assert.equal(await text(p, "#photoBody .form-error"), "This photo can't be posted. Spot Me doesn't allow nudity.");
        assert.equal(await count(p, "#photoBody img"), 0, "a refused photo isn't shown");
        await p.keyboard.press("Escape"); await p.waitForTimeout(300);
        answer = "pending";
        await take(p, f);
        assert.match(await text(p, "#photoBody"), /Your photo is being checked\. It shows once it passes\./);
        assert.match((await text(p, "#photoBody .gph-stamp")).replace(/^Stamp: /, ""), STAMP);
        assert.deepEqual(p.errors.filter((e) => !/status of 422/.test(e)), [], "console errors (the 422 is the server's answer)");
      } finally { await p.context().close(); }
    });
  }

  /* QC polish (Dec 16): one coral on You, a one-line now-bar, 44px hit areas, the empty gym's count, Pick until a gym is set,
     one-row sheet footers, no sideways scroll at 320 */
  for (const size of ["small", "phone"]) {
    const px = size === "small" ? 320 : 390;
    const p = await open(browser, size, "#feed");
    try {
      await signIn(p, { dev: true });
      await check(`QC ${px}: You shows one coral (the header's Log workout); the in-page Log a workout is quiet; no sideways scroll`, async () => {
        await go(p, "you");
        const corals = await p.$$eval(".site-header .btn-brand, #view-you .btn-brand", (a) => a.filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
        assert.deepEqual(corals, ["Log workout"]);
        assert.ok(await p.$eval("#view-you .hero [data-log]", (b) => b.classList.contains("btn-secondary")), "the hero's Log a workout is bone-outlined");
        await noHScroll(p);
      });
      await check(`QC ${px}: the now-bar reads on one line and still says the whole sentence`, async () => {
        await go(p, "feed");
        assert.equal(await count(p, ".now-bar:not([hidden])"), 1, "the seeded Dev check-in shows the bar");
        assert.match(await text(p, "#nbLine"), /^Bench with Dev P\. · starts in \d+ min$/);
        const h = await p.$eval("#nbLine", (e) => ({ h: e.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(e).lineHeight) || 20 }));
        assert.ok(h.h <= h.lh * 1.3, `one line: ${JSON.stringify(h)}`);
        await noHScroll(p);
        noErrors(p);
      });
      await check(`QC ${px}: 44px hit areas: names, workout titles, the tagged-workout link and the Feed tabs, with the layout unchanged`, async () => {
        await go(p, "feed");
        const sels = [".wm-who .who", ".wm-title .w-open", ".confirm-list .link-btn[data-wact=open]"];
        for (const sel of sels) {
          const r = await p.$$eval(sel, (a) => a.filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { h: b.height, net: b.height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom) }; }));
          assert.ok(r.length > 0, `${sel} on the Feed`);
          for (const x of r) { assert.ok(x.h >= 43.5, `${sel} ${x.h}px tall`); assert.ok(x.net < 30, `${sel} takes no more room in its line (${x.net}px)`); }
        }
        const tabs = await p.$$eval("#feedTabs > *", (a) => a.map((e) => { e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2;
          const hit = (y) => document.elementFromPoint(x, y)?.closest("#feedTabs > *") === e; return { top: b.top, h: b.height, ok: hit(b.top - 1.5) && hit(b.bottom + 1.5) }; }));
        for (const t of tabs) assert.ok(t.ok && t.h + 4 >= 44, `a Feed tab's hit area is ${t.h + 4}px`);
        await go(p, "partners");
        const who = await p.$$eval("#cards .p-name .who", (a) => a.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height));
        assert.ok(who.length && who.every((h) => h >= 43.5), `partner names: ${who}`);
      });
      await check(`QC ${px}: the chat's Report link has a 44px hit area`, async () => {
        await go(p, "sessions"); await p.waitForTimeout(800);
        const m = p.locator("[data-act=msg-session]").first();
        if (!(await m.count())) return;   // nothing to message in this run: the other checks cover the rule
        await m.click(); await p.waitForTimeout(800);
        const r = await p.$$eval(".bubble .link-btn[data-report-msg]", (a) => a.map((e) => { const b = e.getBoundingClientRect(); return [b.width, b.height]; }));
        for (const [w, h] of r) assert.ok(w >= 43.5 && h >= 43.5, `Report ${w}x${h}`);
        await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      });
      await check(`QC ${px}: an empty gym has no lifter count over "Nobody's posted"; one row of links (sort + Add your usual times)`, async () => {
        await go(p, "partners");
        assert.match(await text(p, "#boardCount"), /^\d+ lifters?$/, "Any gym: the count");
        await pickGym(p, "#gymPick", "Chuze Fullerton", "Chuze"); await p.waitForTimeout(500);
        assert.equal(await count(p, "#cards .p-card[data-sec=at]"), 0, "nobody at this gym");
        assert.equal(await p.isVisible("#cards .bd-empty"), true);
        assert.equal(await text(p, "#boardCount"), "", "no count that contradicts the empty state");
        assert.equal(await text(p, "#pSetup"), "Add your usual times", "the gym is on screen with Make this my gym; the line asks only for times");
        const tops = await p.$$eval("#pSort, #pSetup", (a) => a.map((e) => Math.round(e.getBoundingClientRect().top)));
        assert.equal(tops[0], tops[1], "the sort and the setup link share one row");
        await noHScroll(p);
        await pickGym(p, "#gymPick", "", "Any gym");
      });
      await check(`QC ${px}: the profile sheet's footer is one row (Sign out beside Save)`, async () => {
        await p.evaluate(() => document.querySelector("#acctBtn").click()); await p.waitForTimeout(500);
        const [a, b] = await p.$$eval("#signoutBtn, #profileForm .sheet-foot button[type=submit]", (x) => x.map((e) => e.getBoundingClientRect().top));
        assert.equal(Math.round(a), Math.round(b));
        assert.equal(await p.$eval("#prGym .gp-change", (e) => e.textContent), "Pick", "no home gym yet: Pick");
        await p.keyboard.press("Escape"); await p.waitForTimeout(400);
        noErrors(p);
      });
    } finally { await p.context().close(); }
  }
  {
    const p = await open(browser, "phone", "#feed");
    await check("QC 390: the first run's gym field says Pick until a gym is picked, then Change", async () => {
      await signIn(p, { firstRun: true });
      assert.equal(await p.evaluate(() => document.querySelector("#startSheet").open), true);
      assert.equal(await p.$eval("#frGym .gp-change", (e) => e.textContent), "Pick");
      await pickGym(p, "#frGym", "Chuze Fullerton", "Chuze"); await p.waitForTimeout(300);
      assert.equal(await p.$eval("#frGym .gp-change", (e) => e.textContent), "Change");
      noErrors(p);
    });
    await p.context().close();
  }

  /* CS3: the review wall (BL review-wall) and the bottom bar (BL bottom-bar) */
  {
    /* the wall's columns at three phases of their loop: every column covered top to bottom (BL B1, M0) */
    const holes = (p) => p.evaluate(async () => {
      const out = [];
      for (const ph of [0, 0.5, 0.97]) {
        document.querySelectorAll("#wallCols .wall-track").forEach((t) => t.getAnimations().forEach((a) => { a.currentTime = ph * a.effect.getTiming().duration; }));
        await new Promise((r) => requestAnimationFrame(r));
        document.querySelectorAll("#wallCols .wall-col").forEach((col, i) => {
          const ts = [...col.querySelectorAll(".wall-track")], ty = (t) => new DOMMatrix(getComputedStyle(t).transform).m42;
          const top = ts[0].offsetTop - col.offsetTop + ty(ts[0]), last = ts[ts.length - 1], bottom = last.offsetTop - col.offsetTop + last.offsetHeight + ty(last);
          if (top > 1 || bottom < col.clientHeight - 1) out.push(`col ${i} at ${ph}: ${Math.round(top)}..${Math.round(bottom)} of ${col.clientHeight}`);
        });
      }
      return out;
    });
    const wallState = (p) => p.evaluate(() => {
      const c = document.querySelector("#wallCols"), tr = [...c.querySelectorAll(".wall-track")];
      return { flat: c.classList.contains("is-flat"), cols: c.querySelectorAll(".wall-col").length, cards: c.querySelectorAll(".wall-card").length, tab: c.tabIndex,
        role: c.getAttribute("role"), label: c.getAttribute("aria-label"), pause: !document.querySelector("#wallPause").hidden, tilt: !!c.querySelector(".wall-tilt"),
        speeds: [...c.querySelectorAll(".wall-col")].map((col) => (col.firstElementChild.offsetHeight + 12) / parseFloat(col.style.getPropertyValue("--dur"))),
        play: [...new Set(tr.map((t) => getComputedStyle(t).animationPlayState))] };
    });
    /* the demo's reviews cut down to n (or copied up to n, each one different) */
    const seedReviews = (p, n) => p.evaluate((n) => {
      const db = JSON.parse(localStorage.getItem("spotme_demo_v1")); const base = db.reviews.filter((r) => r.outcome !== "no_show" && r.note);
      db.reviews = Array.from({ length: n }, (_, i) => ({ ...base[i % base.length], id: "rvx" + i, note: base[i % base.length].note + (i >= base.length ? ` (${i})` : ""), at: new Date(Date.now() - i * 3600e3).toISOString() }));
      localStorage.setItem("spotme_demo_v1", JSON.stringify(db));
    }, n);
    for (const size of ["phone", "small", "desktop"]) {
      const p = await open(browser, size);
      await check(`BL-B11 ${size} wall: as many columns as the frame shows, no holes at any point of the loop, one calm speed`, async () => {
        const s = await wallState(p);
        assert.equal(s.flat, false); assert.equal(s.cols, size === "desktop" ? 4 : 2, "columns");
        assert.deepEqual(await holes(p), []);
        assert.ok(s.speeds.every((v) => v >= 10.5 && v <= 16), "px/s " + s.speeds.map((v) => v.toFixed(1)));
        assert.equal(s.role, "group"); assert.equal(s.label, "Recent partner reviews");
        assert.equal(await p.$eval("#wallCols .wall-card figcaption .avatar", (a) => a.getAttribute("aria-hidden")), "true", "initials stay out of the names (M5)");
        assert.equal(await count(p, "#wallCols .wall-card .wall-lv .dot"), await count(p, "#wallCols .wall-card .wall-lv"), "the level on its own line with its dot (B9)");
        await noHScroll(p);
      });
      await check(`BL-B11 ${size} wall: 24 reviews still fill without holes at the same speed`, async () => {
        await seedReviews(p, 24); await p.reload(); await p.waitForTimeout(1100);
        const s = await wallState(p);
        assert.equal(s.flat, false); assert.deepEqual(await holes(p), []);
        assert.ok(s.speeds.every((v) => v >= 10.5 && v <= 16), "px/s " + s.speeds.map((v) => v.toFixed(1)));
      });
      await check(`BL-B11 ${size} wall: too few reviews for the columns → one flat row you can swipe, no tilt, no Pause`, async () => {
        await seedReviews(p, size === "desktop" ? 5 : 2); await p.reload(); await p.waitForTimeout(1100);
        const s = await wallState(p);
        assert.equal(s.flat, true); assert.equal(s.tilt, false); assert.equal(s.pause, false); assert.equal(s.tab, 0, "the row takes focus");
        assert.equal(s.cards, size === "desktop" ? 5 : 2, "each review once");
        await seedReviews(p, 1); await p.reload(); await p.waitForTimeout(1100);
        assert.equal((await wallState(p)).cards, 1, "one real review still shows");
        await noHScroll(p); noErrors(p);
      });
      await p.context().close();
    }
    {
      const p = await open(browser, "phone", "", { reducedMotion: "reduce" });
      await check("BL-B11 wall under reduced motion: the flat row, nothing moving, every card reachable by keyboard", async () => {
        const s = await wallState(p);
        assert.equal(s.flat, true); assert.equal(s.tilt, false); assert.equal(s.cards, 9);
        await p.focus("#wallCols"); const x0 = await p.$eval("#wallCols", (c) => c.scrollLeft);
        for (let i = 0; i < 6; i++) await p.keyboard.press("ArrowRight");
        await p.waitForTimeout(400);
        assert.ok(await p.$eval("#wallCols", (c) => c.scrollLeft) > x0, "arrow keys scroll the row");
        assert.ok(await p.$eval("#wallCols", (c) => getComputedStyle(c).outlineStyle !== "none"), "a visible focus ring");
        await noHScroll(p); await shot(p, "cs3-wall-flat-reduced");
      });
      await p.context().close();
    }
    {
      const p = await open(browser, "phone");
      await check("BL-B11 wall: Pause works by tap and by key; holding the wall pauses it; a tap never leaves it stuck", async () => {
        assert.deepEqual((await wallState(p)).play, ["running"]);
        await p.locator("#wallPause").scrollIntoViewIfNeeded();
        const b = await p.$eval("#wallPause", (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
        assert.ok(b[0] >= 44 && b[1] >= 44, "44px target " + b);
        await p.tap("#wallPause"); await p.waitForTimeout(100);
        assert.deepEqual((await wallState(p)).play, ["paused"]); assert.equal(await p.getAttribute("#wallPause", "aria-pressed"), "true");
        await p.focus("#wallPause"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
        assert.deepEqual((await wallState(p)).play, ["running"]); assert.equal(await p.getAttribute("#wallPause", "aria-pressed"), "false");
        await p.keyboard.press("Space"); await p.waitForTimeout(100);
        assert.deepEqual((await wallState(p)).play, ["paused"], "Space pauses too");
        await p.keyboard.press("Space"); await p.waitForTimeout(100);
        await p.dispatchEvent("#wallCols", "pointerdown"); await p.waitForTimeout(50);
        assert.deepEqual((await wallState(p)).play, ["paused"], "held");
        await p.dispatchEvent("#wallCols", "pointerup"); await p.waitForTimeout(50);
        assert.deepEqual((await wallState(p)).play, ["running"], "let go");
        const c = await p.$eval("#wallCols", (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await p.touchscreen.tap(c[0], c[1]); await p.waitForTimeout(200);
        assert.deepEqual((await wallState(p)).play, ["running"], "a tap on the wall doesn't leave it frozen (hover is mouse-only)");
        await p.locator("#wallPause").scrollIntoViewIfNeeded(); await shot(p, "cs3-wall-390");
        noErrors(p);
      });
      await check("B7 wall: Partners and back keeps the wall as it was (not fetched again, not rebuilt)", async () => {
        await p.evaluate(() => { document.querySelector("#wallCols .wall-track").dataset.mark = "1"; });
        await go(p, "partners"); await go(p, "feed");
        assert.equal(await p.$eval("#wallCols .wall-track", (t) => t.dataset.mark || ""), "1", "the same element");
        assert.deepEqual(await holes(p), []);
      });
      await p.context().close();
    }
    {
      /* live: the welcome shows before the reviews come (B0); one read per load, none on a return to the Feed (B7, scan #68) */
      let n = 0, release;
      const gate = new Promise((r) => { release = r; });
      const person = (id, name, level) => ({ id, name, level });
      const list = Array.from({ length: 5 }, (_, i) => ({ from: person("f" + i, ["Ana T.", "Leo B.", "Kai R.", "Mo S.", "Jo P."][i], "beginner"), about: person("a" + i, "Sam <b>O.</b>", "intermediate"),
        outcome: "great", tags: ["on_time"], note: `Real review ${i} <img src=x onerror=alert(1)>`, at: new Date(Date.now() - i * 6e4).toISOString(), sample: false }));
      const reply = async (_path, body) => { if (body.action !== "reviews_wall") return null; n++; await gate; return { reviews: list }; };
      const p = await openLive(browser, "phone", "#feed", { reply });
      await check("B0 live: the headline and Get started show while the reviews are still on their way", async () => {
        assert.ok(await p.isVisible("#reviewWall .wall-copy [data-open-signin]"));
        assert.equal(await p.isVisible("#wallCols"), false, "no empty frame meanwhile");
        release(); await p.waitForTimeout(500);
        assert.ok(await p.isVisible("#wallCols")); assert.equal(await count(p, "#wallCols .wall-card img"), 0, "escaped");
        assert.equal(await p.isVisible("#wallNote"), false, "no Sample line on the live site");
      });
      await check("scan#68 B7 live: one reviews_wall per load, none when you come back to the Feed", async () => {
        await go(p, "partners"); await go(p, "feed"); await go(p, "you"); await go(p, "feed");
        assert.equal(n, 1, `reviews_wall ×${n}`);
        noErrors(p);
      });
      await p.context().close();
    }
    /* the bar */
    {
      const ctx = await browser.newContext({ ...sizes.phone });
      await ctx.addInitScript(() => {   // the Feed tab's width on every frame of the first 700 ms
        window.__bn = []; const t0 = performance.now();
        const tick = () => { const a = document.querySelector('.bottom-nav [data-view="feed"]'); if (a) window.__bn.push(Math.round(a.getBoundingClientRect().width)); if (performance.now() - t0 < 700) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
      await p.goto(URL + "/"); await p.waitForTimeout(1200);
      await check("BL M7 B14 bar: no animation on launch (the Feed pill is open from the first frame)", async () => {
        const w = await p.evaluate(() => window.__bn.filter((x) => x > 0));
        assert.ok(w.length > 5 && Math.min(...w) >= 90, "Feed widths " + w.join(","));
      });
      await check("BL M8 B15 B16 bar: a tap opens the label to its real width in .25 s, each icon moves once, in one direction; the press still eases", async () => {
        const xs = await p.evaluate(() => new Promise((res) => {
          const s = document.querySelector('.bottom-nav [data-view="sessions"]'), out = [], t0 = performance.now();
          document.querySelector('.bottom-nav [data-view="partners"]').click();
          const tick = () => { out.push(s.getBoundingClientRect().x); if (performance.now() - t0 < 400) requestAnimationFrame(tick); else res(out); };
          requestAnimationFrame(tick);
        }));
        const d = xs.slice(1).map((x, i) => x - xs[i]).filter((v) => Math.abs(v) > 0.5);
        assert.ok(d.every((v) => Math.sign(v) === Math.sign(d[0])), "Sessions x: " + xs.map(Math.round).join(","));
        const t = await p.$eval('.bottom-nav [data-view="partners"]', (a) => getComputedStyle(a).transitionProperty + " " + getComputedStyle(a).transitionDuration);
        assert.match(t, /transform/); assert.ok(!/0\.45s/.test(t), t);
        assert.equal(await p.$eval('.bottom-nav [aria-current="page"] .bn-label > span', (s) => s.textContent), "Partners", "the label's own text (no script rewrites it)");
      });
      await check("BL-B19 bar: tapping the tab you're on scrolls back to the top", async () => {
        await go(p, "feed"); await p.evaluate(() => scrollTo(0, 900)); await p.waitForTimeout(200);
        assert.ok(await p.evaluate(() => scrollY) > 500);
        await p.tap('.bottom-nav [data-view="feed"]'); await p.waitForTimeout(900);
        assert.equal(await p.evaluate(() => scrollY), 0); assert.equal(await p.evaluate(() => location.hash), "#feed");
        noErrors(p);
      });
      await ctx.close();
    }
    {
      const p = await open(browser, "small");
      await signIn(p);
      await check("BL-B12 320: the current tab's label is whole, with a count on Sessions; Feed / Leaderboards / Challenges fits (B23)", async () => {
        const whole = () => p.$eval('.bottom-nav [aria-current="page"] .bn-label > span', (s) => ({ t: s.textContent, ok: s.scrollWidth <= s.clientWidth + 0.5 && s.clientWidth > 0 }));
        await p.evaluate(() => { const c = document.querySelector(".bottom-nav [data-todo-count]"); c.textContent = "12"; c.hidden = false; c.classList.remove("is-dot"); });
        for (const v of ["sessions", "partners", "feed", "you"]) {
          await go(p, v); await p.waitForTimeout(300);
          const r = await whole(); assert.ok(r.ok, `${v}: "${r.t}" is cut`);
          const bar = await p.$$eval(".bottom-nav > a", (as) => as.map((a) => a.getBoundingClientRect()).map((r) => [r.left, r.right]));
          assert.ok(bar.every(([l, rr]) => l >= 0 && rr <= 320), `${v}: the bar fits ` + JSON.stringify(bar));
        }
        await go(p, "feed");
        assert.ok(await p.$eval("#feedTabs", (t) => t.scrollWidth <= t.clientWidth), "the feed sections fit without scrolling inside");
        await noHScroll(p); await shot(p, "cs3-bar-320");
      });
      await p.context().close();
    }
    {
      const p = await open(browser, "phone");
      await signIn(p);
      await check("BL-B18 390: every focus stop on Partners and Sessions sits above the bar", async () => {
        for (const v of ["partners", "sessions"]) {
          await go(p, v); await p.evaluate(() => document.activeElement?.blur());
          const hid = new Set();
          for (let i = 0; i < 60; i++) {
            await p.keyboard.press("Tab"); await p.waitForTimeout(30);
            const r = await p.evaluate(() => {
              const e = document.activeElement; if (!e || e === document.body || e.closest(".bottom-nav")) return null;
              const b = e.getBoundingClientRect(), bar = document.querySelector(".bottom-nav").getBoundingClientRect();
              return b.height && b.bottom > bar.top + 1 ? e.outerHTML.slice(0, 80) : null;
            });
            if (r) hid.add(r);
          }
          assert.deepEqual([...hid], [], `#${v}: behind the bar`);
        }
      });
      await check("BL-B13 a moderator on a phone reaches #mod: a 44px Moderator queue link on You, You stays the current tab", async () => {
        await p.evaluate(async () => { const { api } = await import(new URL("js/api.js", location.href).href); await api.demoModerator(true); });
        await p.reload(); await p.waitForTimeout(900); await go(p, "you");
        const r = await p.$eval("#youBadges .you-modq", (a) => ({ h: a.getBoundingClientRect().height, href: a.getAttribute("href"), t: a.textContent }));
        assert.ok(r.h >= 44, "height " + r.h); assert.equal(r.href, "#mod"); assert.equal(r.t, "Moderator queue");
        await shot(p, "cs3-you-moderator-390");
        await p.tap("#youBadges .you-modq"); await p.waitForTimeout(700);
        assert.equal(await p.evaluate(() => location.hash), "#mod"); assert.ok(await p.isVisible("#modList"));
        assert.equal(await p.$eval('.bottom-nav [data-view="you"]', (a) => a.getAttribute("aria-current")), "page", "You is lit on #mod");
        await p.tap('.bottom-nav [data-view="you"]'); await p.waitForTimeout(600);
        assert.equal(await p.evaluate(() => location.hash), "#you", "You from #mod goes to You (not a scroll to the top)");
        await noHScroll(p); noErrors(p);
      });
      await p.context().close();
    }
  }

  /* 9. accessibility: axe on every view (signed out and in, phone and desktop) and on every sheet the demo opens, then what
     axe can't judge: each sheet is named by its title, state attributes follow taps, every focus stop shows a ring. */
  if (AXE) for (const size of ["phone", "desktop"]) {
    const p = await open(browser, size);
    const views = ["feed", "partners", "sessions", "you"];
    const sheet = (name, id, how) => check(`a11y ${size}: the ${name} sheet`, async () => {
      await how(); await p.waitForTimeout(400);
      assert.ok(await p.evaluate((id) => document.getElementById(id).open, id), `#${id} didn't open`);
      await axeClean(p, "#" + id);
    });
    const esc = async () => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); };
    for (const v of views) await check(`a11y ${size}, signed out: #${v}`, async () => { await go(p, v); await axeClean(p); });
    await check(`a11y ${size}, signed out: Filters open, Leaderboards and Challenges tabs, the presence counts`, async () => {
      await go(p, "partners"); await p.click("#filters summary"); await axeClean(p, "#view-board"); await p.click("#filters summary");
      await go(p, "feed");
      for (const t of ["boards", "challenges", "feed"]) { await p.click(`#feedTabs [data-tab=${t}]`); await p.waitForTimeout(300); await axeClean(p, "#view-feed"); }
      await axeClean(p, ".tonight-card");   // signed out a status tap opens sign-in (checked in section 8); the panels are checked signed in
    });
    await sheet("workout detail", "workoutSheet", async () => { await go(p, "feed"); await p.locator("#feedList [data-wact=open]").first().click(); });
    await esc();
    await sheet("member profile", "memberSheet", () => p.locator("#feedList [data-member]").first().click());
    await esc();
    await sheet("sign in", "signinSheet", () => p.evaluate(() => document.querySelector("[data-open-signin]").click()));
    await sheet("first run (step 1)", "startSheet", async () => { await p.fill("#sEmail", "test@example.com"); await p.fill("#sName", "Chris Hall"); await p.click("#signinSubmit"); await p.waitForTimeout(400); });
    await check(`a11y ${size}: the first run's steps 2 and 3, the estimate open`, async () => {
      await p.click("#frSkip"); await p.waitForTimeout(200); await axeClean(p, "#startSheet");
      await p.click("#frSkip"); await p.waitForTimeout(200); await p.click("#frEstBtn"); await axeClean(p, "#startSheet");
    });
    await esc(); await p.waitForTimeout(400);   // closing skips the rest
    await sheet("profile, signed in", "profileSheet", () => p.evaluate(() => document.querySelector("#acctBtn").click()));
    await p.click("#prSex [data-v=male]"); await p.fill("#st-weight_kg", "80"); await p.fill("#st-bench", "100"); await p.fill("#st-squat", "140");
    await p.click("#profileForm button[type=submit]"); await p.waitForTimeout(600);
    for (const v of views) await check(`a11y ${size}, signed in: #${v}`, async () => { await go(p, v); await axeClean(p); });
    await check(`a11y ${size}, signed in: Leaderboards and Challenges tabs`, async () => {
      await go(p, "feed");
      for (const t of ["boards", "challenges", "feed"]) { await p.click(`#feedTabs [data-tab=${t}]`); await p.waitForTimeout(300); await axeClean(p, "#view-feed"); }
    });
    await check(`a11y ${size}, signed in: each status panel (Online, At the gym, Need a spotter, hidden)`, async () => {
      await go(p, "feed");
      await p.click("#myStatus [data-st=online]"); await p.waitForTimeout(300); await axeClean(p, ".tonight-card");
      await pickGym(p, "#myStatus [data-st=gym]", "", "Sample Fitness"); await axeClean(p, ".tonight-card");
      await p.click("#myStatus [data-st=spot]"); await p.waitForTimeout(300); await axeClean(p, ".tonight-card");
      await p.click("[data-st-hide]"); await p.waitForTimeout(300); await axeClean(p, ".tonight-card");
      await p.click("[data-st-show]"); await p.waitForTimeout(300);
    });
    await sheet("log workout", "logSheet", () => p.click(".site-header .head-log"));
    await esc();
    await sheet("post a session", "postSheet", async () => { await go(p, "partners"); await p.click("#postBtn"); });
    await sheet("gym picker (on the post sheet)", "gymSheet", () => p.click("#pGym"));
    await check(`a11y ${size}: the gym picker while typing, with the Use row and a refusal`, async () => {
      await p.fill("#gpInput", "barbell annex"); await p.waitForTimeout(500); await axeClean(p, "#gymSheet");
      await p.fill("#gpInput", "24 Hour Fitness"); await p.waitForTimeout(500); await axeClean(p, "#gymSheet");
    });
    await p.fill("#gpInput", "").catch(() => {});   // so one Escape closes the picker, even after a failed check
    await esc();
    await esc();
    await sheet("report", "reportSheet", () => p.locator("#cards [data-act=report]").first().click());
    await esc();
    await sheet("member profile (signed in)", "memberSheet", () => p.locator("#cards [data-member]").first().click());
    await esc();
    await sheet("messages", "msgSheet", () => p.evaluate(() => document.querySelector("[data-msg]").click()));
    await esc();
    await p.evaluate(async () => {   // the Test Day (joins at once: a Locked in card) and a post of my own (its Delete confirm)
      const { api } = await import(new URL("js/api.js", location.href).href);
      await api.join("s8");
      const at = new Date(Date.now() + 3 * 86400e3); at.setHours(18, 0, 0, 0);
      const ymd = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
      await api.post({ level: "intermediate", gym: "Sample Fitness · Demo City", gym_id: "s0002", date: ymd, start_min: 18 * 60, focus: "Pull", partners_wanted: 1, note: "" });
    });
    await sheet("calendar", "calSheet", async () => { await go(p, "sessions"); await p.locator("#lockedList [data-act=cal]").first().click(); });
    await esc();
    await check(`a11y ${size}: Sessions with a Locked in card, Your post, and Can't make it open`, async () => {
      await p.locator("#lockedList [data-act=out]").first().click(); await p.waitForTimeout(200);
      await axeClean(p, "#view-mine");
      await p.locator("#lockedList [data-act=out-no]").first().click();
    });
    await sheet("confirm (Delete my post)", "confirmSheet", () => p.locator("#mineCards [data-act=delete]").first().click());
    await esc();
    await sheet("review stepper, step 1", "reviewSheet", () => p.locator("#reviewList .rv-person").first().click());
    await check(`a11y ${size}: the review stepper's error, steps 2 and 3, and done`, async () => {
      await p.click("#rvNext"); await p.waitForTimeout(150); await axeClean(p, "#reviewSheet");
      await p.click("#rvOutcome [data-out=great]"); await p.click("#rvNext"); await p.waitForTimeout(450); await axeClean(p, "#reviewSheet");
      await p.click("#rvTags [data-tag=spotter]"); await p.click("#rvNext"); await p.waitForTimeout(450); await axeClean(p, "#reviewSheet");
      await p.fill("#rvNote", "Solid spotter."); await p.click("#rvNext"); await p.waitForTimeout(1000);
      assert.ok(await p.isVisible(".rv-done")); await axeClean(p, "#reviewSheet");
    });
    await esc();
    await sheet("profile, stats & settings", "profileSheet", async () => { await go(p, "you"); await p.click("[data-open-profile-btn]"); });
    await esc();
    await sheet("create (not linked from any screen yet)", "createSheet", () => p.evaluate(() => document.querySelector("#createSheet").showModal()));
    await esc();
    if (size === "phone") {
      await check("a11y: every sheet is named by its own title, and the toast is a live region", async () => {
        const d = await p.$$eval("dialog", (a) => a.map((x) => { const t = document.getElementById(x.getAttribute("aria-labelledby") || ""); return [x.id, !!t && x.contains(t) && t.textContent.trim().length > 0]; }));
        assert.deepEqual(d.filter(([, ok]) => !ok), [], "sheets without a title");
        assert.deepEqual(await p.$eval("#toast", (t) => [t.getAttribute("role"), t.getAttribute("aria-live")]), ["status", "polite"]);
      });
      await check("a11y: aria-current, aria-pressed, aria-checked and aria-expanded follow what was tapped", async () => {
        for (const v of views) {
          await go(p, v);
          assert.deepEqual(await p.$$eval("[aria-current=page]", (a) => [...new Set(a.map((x) => x.dataset.view))]), [v], `the tab and bottom bar for #${v}`);
        }
        await go(p, "feed");
        for (const t of ["boards", "feed"]) { await p.click(`#feedTabs [data-tab=${t}]`); assert.deepEqual(await p.$$eval("#feedTabs [aria-pressed=true]", (a) => a.map((x) => x.dataset.tab)), [t]); }
        await p.click("#myStatus [data-st=gym]"); assert.equal(await text(p, "#myStatus [aria-pressed=true]"), "At the gym");
        await p.click("#myStatus [data-st=online]");
        await go(p, "partners"); await p.click("#postBtn"); await p.waitForTimeout(300);
        await p.click("#pFocus [data-focus=Push]"); await p.click("#pFocus [data-focus=Legs]");
        assert.deepEqual(await p.$$eval("#pFocus [aria-checked=true]", (a) => a.map((x) => x.dataset.focus)), ["Legs"]);
        assert.equal(await p.locator("[role=radio][aria-pressed]").count(), 0, "a radio says it's pressed");
        await esc();
        const q = await browser.newPage({ ...sizes.phone });   // the install banner (iPhone: How opens the steps)
        await q.goto(URL + "/"); await q.evaluate(() => localStorage.clear()); await q.reload(); await q.waitForTimeout(900);
        if (await q.isVisible("#installGo")) {
          assert.equal(await q.getAttribute("#installGo", "aria-expanded"), "false");
          await q.click("#installGo"); assert.equal(await q.getAttribute("#installGo", "aria-expanded"), "true"); assert.ok(await q.isVisible("#installSteps"));
        }
        await q.close();
      });
    }
    await check(`a11y ${size}: every Tab stop on every view shows a focus ring`, async () => {
      for (const v of views) {
        await go(p, v); await p.evaluate(() => document.activeElement?.blur());
        const seen = new Set(), bad = new Set();
        for (let i = 0; i < 80; i++) {
          await p.keyboard.press("Tab");
          const r = await p.evaluate(() => {
            const e = document.activeElement; if (!e || e === document.body) return null;
            const line = (s) => s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, s = getComputedStyle(e);
            let ok = line(s) || s.boxShadow !== "none" || (e instanceof SVGElement && s.stroke !== "none" && parseFloat(s.strokeWidth) > 0) || !!e.querySelector(":scope > rect:not(.hit)");
            for (let a = e.parentElement, i = 0; !ok && a && i < 3; a = a.parentElement, i++) ok = a.matches(":focus-within") && line(getComputedStyle(a));
            return { key: e.outerHTML.slice(0, 90), ok };
          });
          if (!r || seen.has(r.key)) continue;
          seen.add(r.key); if (!r.ok) bad.add(r.key);
        }
        assert.deepEqual([...bad], [], `#${v}: no visible focus`);
      }
    });
    await check(`a11y ${size}: no console errors`, async () => noErrors(p));
    await p.context().close();
  }

  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log(`\n\n${results.length - bad.length}/${results.length} checks passed${SHOTS ? ` · screenshots in ${OUT}` : ""}`);
  for (const r of bad) console.log(`  FAIL  ${r.name}\n        ${r.err}`);
  process.exit(bad.length ? 1 : 0);
})();
