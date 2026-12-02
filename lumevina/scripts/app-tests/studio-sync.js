// Browser test: the Studio and the website stay in step (Dec 1 2026), on the preview hub's own files.
//   - the hub opens her dashboard as the website-booking version, so what a guest books on the website copy is in the Studio's
//     Calendar, under Clients and (for today) in Checkout, and the other way round (cancelling or booking in the Studio changes
//     what the website offers); an open Studio page picks a new booking up without a reload
//   - the dashboard for the simpler website (clients book on GlossGenius) never shows an empty Calendar
//   - every door on the hub's first page leads somewhere, and none leaves a preview setting behind in the tab
// It builds the hub into a temp folder (scripts/preview/build-hub.sh), serves it, and drives it in a phone-sized browser.
// Run from anywhere:  NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/studio-sync.js [/tmp/shots]
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const SHOTS = process.argv[2] || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".woff2": "font/woff2", ".mp4": "video/mp4", ".ico": "image/x-icon" };
const serve = (dir) => new Promise((resolve) => {
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
    const p = path.join(dir, u === "/" ? "index.html" : u);
    if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  srv.listen(0, "127.0.0.1", () => resolve(srv));
});

(async () => {
  const hub = fs.mkdtempSync(path.join(os.tmpdir(), "lumevina-sync-"));
  execFileSync("bash", ["scripts/preview/build-hub.sh", hub], { cwd: ROOT, stdio: "pipe" });
  const srv = await serve(hub);
  const BASE = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  const errs = [];
  const newCtx = (opts) => browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(opts || {}) });
  const page = async (ctx, url) => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errs.push(url + ": " + String(e).slice(0, 200)));
    await p.goto(BASE + "/" + url, { waitUntil: "load" });
    await settle(p, 1800);
    return p;
  };
  const shot = async (p, name) => { if (SHOTS) { await settle(p, 300); await p.screenshot({ path: SHOTS + "/" + name + ".png" }); } };
  const tab = async (p, id) => { await p.locator('.app-tab[data-tab="' + id + '"]').first().click(); await settle(p, 900); };
  const pickSlot = (p, minDays) => p.evaluate((n) => {
    const B = window.LumevinaBooking, F = window.LumevinaFlash;
    for (let i = n; i < 28; i++) {
      const d = new Date(); d.setDate(d.getDate() + i); const k = F.keyOf(d);
      const t = (B.times(k, "lumevina-custom-facial") || []).find((x) => x.free);
      if (t) return { dayKey: k, slot: t.slot, time: t.time };
    }
    return null;
  }, minDays);
  // a guest books the Custom Facial on the website copy, paying the deposit with the test card
  const book = async (p, name, pick) => {
    await p.evaluate((x) => window.LumevinaBooking.open("lumevina-custom-facial", { dayKey: x.dayKey, slot: x.slot, addons: [], clientType: "returning" }), pick);
    await settle(p, 700);
    await p.fill("#bk-name", name); await p.fill("#bk-email", name.split(" ")[0].toLowerCase() + "@example.com");
    await p.click(".booking-confirm"); await settle(p, 600);
    await p.check(".consent-terms"); await p.fill("#bk-consent-sign", name);
    await p.click(".booking-consent-continue"); await settle(p, 600);
    await p.fill("#bk-card-name", name); await p.fill("#bk-card", "4242 4242 4242 4242"); await p.fill("#bk-expiry", "12/30"); await p.fill("#bk-cvc", "123");
    await p.check(".bk-policy-input");   // "I've read and agree to the booking policies" (above the confirm button since Dec 2 2026)
    await p.click(".booking-pay"); await settle(p, 2300);
    return p.evaluate(() => ({ success: !document.querySelector(".booking-success").hidden, stored: JSON.parse(localStorage.getItem("lumevina_bookings") || "[]").length }));
  };
  const free = (p, pick) => p.evaluate((x) => { const t = window.LumevinaBooking.times(x.dayKey, "lumevina-custom-facial").find((s) => s.slot === x.slot); return t ? t.free : null; }, pick);
  const dayWords = (key) => { const d = new Date(key + "T12:00:00"); return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }); };

  // ── 1. the hub's doors ──
  console.log("\n== the hub's doors ==");
  let ctx = await newCtx();
  let p = await page(ctx, "index.html");
  const hrefs = await p.$$eval("a[href]", (a) => a.map((x) => x.getAttribute("href")));
  const local = hrefs.filter((h) => h && !/^(https?:|mailto:|tel:|#)/.test(h));
  const missing = local.filter((h) => !fs.existsSync(path.join(hub, h.split(/[?#]/)[0])));
  ok("every link on the hub's first page goes to a file the hub has (" + local.length + " links)", local.length > 8 && missing.length === 0, missing.join(", "));
  const doors = await p.$$eval(".card:has(.tag:text-is('Your dashboard')) a.ver", (a) => a.map((x) => x.getAttribute("href")));
  ok("her dashboard's doors: checkout, appointments, clients, the whole dashboard, and the GlossGenius version", JSON.stringify(doors) === JSON.stringify(["checkout.html", "dashboard.html#appointments", "dashboard.html#clients", "dashboard.html", "dashboard-simple.html"]), JSON.stringify(doors));
  ok("no door leaves a preview setting behind (no ?preview= on the hub's first page)", !hrefs.some((h) => /preview=/.test(h || "")));
  ok("the extra door says what it is", /While clients book on GlossGenius/.test(await p.$eval('a.ver[href="dashboard-simple.html"]', (a) => a.textContent)));
  ok("the Try this first steps send her to her appointments", /appointments \(Calendar on a phone\)/.test(await p.$eval(".steps", (e) => e.textContent.replace(/\s+/g, " "))));
  await ctx.close();

  // ── 2. a booking on the website copy is in the Studio ──
  console.log("\n== a booking made on the website is in the Studio ==");
  ctx = await newCtx();
  const site = await page(ctx, "site.html");
  const pick = await pickSlot(site, 3);
  ok("the website copy has a free time to book", !!pick, JSON.stringify(pick));
  const made = await book(site, "Dana Preview", pick);
  ok("the guest books it and pays the $50 deposit with the test card", made.success && made.stored === 1, JSON.stringify(made));
  ok("that time is taken on the website now", (await free(site, pick)) === false);
  ok("and it is the guest's next appointment there", await site.evaluate(() => !!window.LumevinaBooking.next()));
  const studio = await page(ctx, "dashboard.html");
  const cls = await studio.evaluate(() => ({ html: document.documentElement.className, note: !!document.querySelector(".preview-note") }));
  ok("the Studio opens as the website-booking version, with nothing to leave", /\bis-v4\b/.test(cls.html) && /\bapp\b/.test(cls.html) && !cls.note, JSON.stringify(cls));
  await tab(studio, "calendar");
  const cal = await studio.evaluate(() => { const ap = document.querySelector("#appointments"); const gg = document.querySelector(".ap-gg"); return { shown: !!ap && !ap.hidden && ap.getBoundingClientRect().height > 100, text: ap ? ap.innerText.replace(/\s+/g, " ") : "", gg: !!gg && gg.getBoundingClientRect().height > 0 }; });
  ok("the Calendar tab lists the booking: the guest, the treatment, the day, the time, the deposit", cal.shown && /Dana Preview/.test(cal.text) && /Lumevina Custom Facial/.test(cal.text) && new RegExp(dayWords(pick.dayKey).replace(/ /g, "\\s*"), "i").test(cal.text) && cal.text.includes(pick.time.replace(/^0/, "")) && /Deposit \$50/.test(cal.text), cal.text.slice(0, 220));
  ok("and it isn't the GlossGenius note", !cal.gg);
  await shot(studio, "1-studio-calendar-v4");
  await tab(studio, "clients");
  ok("the guest is under Clients", await studio.evaluate(() => /Dana Preview/.test(document.querySelector("#crm").innerText)));
  ok("the Checkout tab opens her Checkout page", /checkout\.html$/.test(await studio.$eval('.app-tab[data-tab="checkout"]', (a) => a.getAttribute("href"))));
  ok("a way back to the hub floats above the tab bar", await studio.evaluate(() => { const b = document.querySelector(".hub-back"), t = document.querySelector(".app-tabs"); return !!b && !!t && b.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; }));
  ok("its Your website link goes to the matching website copy", await studio.evaluate(() => Array.from(document.querySelectorAll("a[data-site-link]")).every((a) => a.getAttribute("href") === "site.html")));

  // ── 3. cancelling in the Studio frees the time on the website ──
  console.log("\n== the other way: the Studio changes what the website offers ==");
  await tab(studio, "calendar");
  const cancel = studio.locator('#appointments [data-ap="cancel"]').first();
  await cancel.click(); await settle(studio, 400);
  ok("cancelling asks to be tapped again", /Tap again/.test(await cancel.textContent()));
  await cancel.click(); await settle(studio, 900);
  ok("the Studio marks it cancelled", await studio.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings") || "[]").every((b) => b.cancelled)));
  const site2 = await page(ctx, "site.html");
  ok("the website offers that time again", (await free(site2, pick)) === true);
  ok("and the cancelled booking is no longer the guest's next appointment", await site2.evaluate(() => window.LumevinaBooking.next() === null));
  // booking a client in the Studio takes the time on the website
  await studio.bringToFront();
  await tab(studio, "calendar");
  await studio.click("#ap-new-open"); await settle(studio, 500);
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  await studio.fill('#ap-new [name="name"]', "Walk In Test"); await studio.fill('#ap-new [name="email"]', "walkin@example.com");
  await studio.selectOption('#ap-new [name="svc"]', "lumevina-custom-facial");
  await studio.fill('#ap-new [name="date"]', pick.dayKey); await studio.fill('#ap-new [name="time"]', hhmm(pick.slot));
  await studio.click('#ap-new [type="submit"]'); await settle(studio, 1200);
  ok("Book for a client puts them on the Calendar", await studio.evaluate(() => /Walk In Test/.test(document.querySelector("#appointments").innerText)));
  const site3 = await page(ctx, "site.html");
  ok("and that time is taken on the website", (await free(site3, pick)) === false);
  await ctx.close();

  // ── 4. open pages pick bookings up without a reload; Checkout lists today's guests ──
  console.log("\n== open pages keep up; Checkout has today's guests ==");
  ctx = await newCtx();
  const calPage = await page(ctx, "dashboard.html");
  await tab(calPage, "calendar");
  const coPage = await page(ctx, "checkout.html");
  const before = await coPage.evaluate(() => document.body.innerText);
  ok("Checkout starts with nobody in it for today's bookings that aren't there yet", !/Erin Preview/.test(before));
  const web = await page(ctx, "site.html");
  const pick2 = await pickSlot(web, 3);
  const made2 = await book(web, "Erin Preview", pick2);
  ok("a guest books on the website copy", made2.success, JSON.stringify(made2));
  await settle(calPage, 900);
  ok("the Calendar page that was already open shows the booking, without a reload", await calPage.evaluate(() => /Erin Preview/.test(document.querySelector("#appointments").innerText)));
  // move that booking to today, as if the guest were here now
  await web.evaluate(() => { const all = JSON.parse(localStorage.getItem("lumevina_bookings")); const d = new Date(); all[0].date = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); all[0].time = 600; localStorage.setItem("lumevina_bookings", JSON.stringify(all)); });
  await settle(coPage, 1200);
  const co = await coPage.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  ok("Checkout, already open, lists today's guest with the deposit they paid", /Erin Preview/.test(co) && /Deposit \$50 paid/.test(co), co.slice(0, 200));
  await shot(coPage, "2-checkout-today");
  await ctx.close();

  // ── 5. the dashboard for the simpler website ──
  console.log("\n== the dashboard for the website where clients book on GlossGenius ==");
  ctx = await newCtx();
  const simple = await page(ctx, "dashboard-simple.html");
  ok("it opens as the simpler version", /\bis-v2\b/.test(await simple.evaluate(() => document.documentElement.className)));
  await tab(simple, "calendar");
  const gg = await simple.evaluate(() => { const g = document.querySelector(".ap-gg"), ap = document.querySelector("#appointments"); const r = g && g.getBoundingClientRect(); return { shown: !!g && r.height > 40, text: g ? g.innerText.replace(/\s+/g, " ") : "", apHidden: !ap || ap.hidden, title: (document.querySelector(".app-title h1") || {}).textContent }; });
  ok("its Calendar isn't empty: it says the appointments are in GlossGenius", gg.shown && /Your appointments are in GlossGenius/.test(gg.text) && /Once booking runs on your website, they show here/.test(gg.text) && gg.apHidden, JSON.stringify(gg));
  await shot(simple, "3-studio-calendar-v2");
  ok("its Checkout tab goes to the client list, as before", (await simple.$eval('.app-tab[data-tab="checkout"]', (a) => a.getAttribute("href"))) === "#/clients");
  ok("its Your website link goes to the simpler website copy", await simple.evaluate(() => Array.from(document.querySelectorAll("a[data-site-link]")).every((a) => a.getAttribute("href") === "site-simple.html")));
  ok("its way back to the hub floats above the tab bar too", await simple.evaluate(() => { const b = document.querySelector(".hub-back"), t = document.querySelector(".app-tabs"); return !!b && !!t && b.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; }));
  await ctx.close();
  ctx = await newCtx({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const wide = await page(ctx, "dashboard-simple.html");
  ok("on a computer the dashboard shows none of the app's pieces (no GlossGenius note card)", await wide.evaluate(() => { const g = document.querySelector(".ap-gg"); return !g || getComputedStyle(g).display === "none"; }));
  await ctx.close();

  // ── 6. going between the hub's pages doesn't change the other version ──
  console.log("\n== no preview setting left in the tab ==");
  ctx = await newCtx();
  p = await page(ctx, "index.html");
  await p.click('a.ver[href="checkout.html"]'); await settle(p, 1800);
  await p.goto(BASE + "/site-simple.html", { waitUntil: "load" }); await settle(p, 1500);
  const simpleSite = await p.evaluate(() => ({ html: document.documentElement.className, note: !!document.querySelector(".preview-note") }));
  ok("after Check out a guest, the simpler website is still the simpler website", /\bis-v2\b/.test(simpleSite.html) && !simpleSite.note, JSON.stringify(simpleSite));
  await p.goto(BASE + "/dashboard.html", { waitUntil: "load" }); await settle(p, 1500);
  ok("and the dashboard is still the website-booking one", /\bis-v4\b/.test(await p.evaluate(() => document.documentElement.className)));
  await ctx.close();

  ok("no page errors anywhere", errs.length === 0, errs.slice(0, 3).join(" | "));
  await browser.close();
  srv.close();
  try { fs.rmSync(hub, { recursive: true, force: true }); } catch (e) { /* temp folder */ }
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
