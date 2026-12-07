// Tests for Evelyn's Studio app (dashboard.html on a phone: js/studio-app.js, css/studio-app.css)
//
//   node scripts/app-tests/studio-app.js [base url]        (from lumevina/, with the site served, e.g. python3 -m http.server 8765)
//
// Needs Node and `playwright` with a Chromium. Nothing here touches a real server: the dashboard runs in its demo mode.
// What it proves: the five tabs and what each shows; the Features grid (search, "search clients" fallback, pins that stay);
// a screen for every tool and a back arrow that returns to where she was; every older link (#today, #inventory, #members ...)
// still lands on the right screen; the back button and forward; a computer and ?app=0 still get the long page, ?app=1 and a
// narrow window get the app, and resizing switches between them; the Home quick actions; the Check out page's matching tab bar.
const { chromium } = require("playwright");
const BASE = (process.argv[2] || "http://localhost:8765/").replace(/\/?$/, "/");
const DASH = BASE + "dashboard.html";

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log((cond ? "PASS " : "FAIL ") + name + (extra && !cond ? "  " + String(extra).slice(0, 260) : "")); };
  const open = async (url, vp, opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: vp || { width: 390, height: 844 }, isMobile: !vp || vp.width < 600, hasTouch: !vp || vp.width < 600, deviceScaleFactor: 1 }, opts || {}));
    const page = await ctx.newPage(); page.errs = [];
    page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) page.errs.push(m.text().slice(0, 200)); });
    await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(1800);
    return page;
  };
  const vis = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.height > 20 && s.visibility !== "hidden" && s.display !== "none"; }, sel);
  const hash = (page) => page.evaluate(() => location.hash);
  const settle = (page, ms) => page.waitForTimeout(ms || 450);
  const PHONE = { width: 390, height: 844 };

  console.log("== the app on a phone ==");
  {
    const p = await open(DASH + "?preview=v3");
    ok("a phone gets the app (html.app)", await p.evaluate(() => document.documentElement.classList.contains("app")));
    ok("the page's own header and footer are gone", !(await vis(p, ".nav")) && !(await vis(p, ".footer")));
    const tabs = await p.$$eval(".app-tab", (a) => a.map((x) => x.querySelector("span:last-child").textContent.trim()));
    ok("five tabs: Home, Checkout, Calendar, Clients, More", JSON.stringify(tabs) === JSON.stringify(["Home", "Checkout", "Calendar", "Clients", "More"]), JSON.stringify(tabs));
    ok("Checkout opens her checkout page", await p.$eval('.app-tab[data-tab="checkout"]', (a) => /checkout\.html$/.test(a.getAttribute("href"))));
    ok("Home is the first screen: Today at the studio, one item in the spotlight, the Studio overview", (await p.$eval("#app-hello", (e) => e.textContent)) === "Today at the studio" && await vis(p, "#app-spot") && (await p.$$(".app-over .app-row:not([hidden])")).length >= 3);
    ok("the other cards are out of the way (inventory, appointments, clients)", !(await vis(p, "#inventory")) && !(await vis(p, "#appointments")) && !(await vis(p, "#crm")));

    await p.click('.app-tab[data-tab="calendar"]'); await settle(p);
    ok("Calendar: its address, its card, its title, the active tab", (await hash(p)) === "#/calendar" && await vis(p, "#appointments") && !(await vis(p, "#priorities")) && await p.$eval("header.app-title:not([hidden]) h1", (e) => e.textContent) === "Calendar" && await p.$eval('.app-tab[data-tab="calendar"]', (a) => a.getAttribute("aria-current") === "page"));
    await p.click('.app-tab[data-tab="clients"]'); await settle(p);
    ok("Clients: the list and its search", (await hash(p)) === "#/clients" && await vis(p, "#crm") && await vis(p, "#crm-search"));
    ok("Clients: the list comes before the form for someone not listed", await p.evaluate(() => { const l = document.getElementById("crm-list").getBoundingClientRect().top, f = document.getElementById("crm-new").getBoundingClientRect().top; return l < f; }));
    await p.click('.app-tab[data-tab="features"]'); await settle(p);
    ok("Features: its address and the grid", (await hash(p)) === "#/features" && (await p.$$(".app-tile")).length >= 15);
    ok("no sideways scrolling on any tab", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok("no page errors", p.errs.length === 0, p.errs.join(" | "));
    await p.context().close();
  }

  console.log("\n== Features: every tool, search, pins ==");
  {
    const p = await open(DASH + "?preview=v3#/features");
    const ids = await p.$$eval(".app-tile", (a) => a.map((x) => x.getAttribute("data-id")));
    const must = await p.evaluate(() => window.LumevinaStudioApp.tools);   /* every tool the app knows, each once */
    ok("every tool has a tile, once", must.every((m) => ids.filter((i) => i === m).length === 1) && ids.length === must.length, JSON.stringify(ids));
    ok("pinned ones sit on top under \"Pinned\" and aren't repeated", (await p.$eval(".app-group-h", (h) => h.textContent)) === "Pinned");
    ok("the tiles are in coloured groups", (await p.$$eval(".app-tile", (a) => new Set(a.map((x) => x.getAttribute("data-tone"))).size)) >= 4);
    // search
    await p.fill("#app-q", "ship"); await settle(p, 250);
    const hits = await p.$$eval(".app-tile", (a) => a.map((x) => x.getAttribute("data-id")));
    ok("searching \"ship\" finds Shipping (and not Reviews)", hits.indexOf("shipping") > -1 && hits.indexOf("reviews") === -1, JSON.stringify(hits));
    ok("a search matches the start of a word: \"ship\" doesn't find Memberships", hits.indexOf("members") === -1, JSON.stringify(hits));
    await p.fill("#app-q", "low stock"); await settle(p, 250);
    const two = await p.$$eval(".app-tile", (a) => a.map((x) => x.getAttribute("data-id")));
    ok("two words must both match: \"low stock\" finds Inventory and the sold out & low list only", JSON.stringify(two.slice().sort()) === JSON.stringify(["inventory", "stock"]), JSON.stringify(two));
    await p.fill("#app-q", "zzzq"); await settle(p, 250);
    ok("nothing matches: no tiles, and a way to search clients instead", (await p.$$(".app-tile")).length === 0 && await vis(p, ".app-find"));
    await p.click(".app-find"); await settle(p, 600);
    ok("that goes to Clients with the words already in the search", (await hash(p)) === "#/clients" && (await p.$eval("#crm-search", (i) => i.value)) === "zzzq");
    await p.click('.app-tab[data-tab="features"]'); await settle(p, 500);
    ok("coming back to Features, the search is cleared and every tool is there", (await p.$eval("#app-q", (i) => i.value)) === "" && (await p.$$(".app-tile")).length >= 15);
    // pins
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_app_pins") || "null"));
    await p.click("#app-edit"); await settle(p, 250);
    ok("the pencil starts editing: pin marks appear", (await p.$$(".app-pin")).length > 5 && await p.$eval("#app-edit", (b) => b.getAttribute("aria-pressed") === "true"));
    await p.click('.app-tile[data-id="reviews"]'); await settle(p, 250);
    ok("tapping a tile in edit mode pins it (no navigation)", (await hash(p)) === "#/features" && (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_app_pins")).indexOf("reviews") > -1)));
    await p.click("#app-edit"); await settle(p, 250);
    await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1400);
    const pinned = await p.$$eval(".app-grid:first-of-type .app-tile", (a) => a.map((x) => x.getAttribute("data-id")));
    ok("the pin is still there after a reload, in the Pinned row", pinned.indexOf("reviews") > -1, JSON.stringify(pinned));
    await p.context().close();
  }

  console.log("\n== a screen for every tool, and back ==");
  {
    const p = await open(DASH + "?preview=v3#/features");
    await p.evaluate(() => window.scrollTo(0, 420)); await settle(p, 300);
    const y0 = await p.evaluate(() => Math.round(window.pageYOffset));
    await p.evaluate(() => document.querySelector('.app-tile[data-id="inventory"]').click()); await settle(p, 600);
    ok("Inventory opens as its own screen: address, bar with its name, only its card", (await hash(p)) === "#/tool/inventory" && await vis(p, ".app-bar") && (await p.$eval(".app-bar-t", (e) => e.textContent)) === "Inventory" && await vis(p, "#inventory") && !(await vis(p, "#priorities")) && !(await vis(p, "#orders-card")));
    ok("the Features tab stays marked while a tool is open", await p.$eval('.app-tab[data-tab="features"]', (a) => a.getAttribute("aria-current") === "page"));
    ok("the tool opens at the top", (await p.evaluate(() => window.pageYOffset)) < 5);
    await p.click(".app-back"); await settle(p, 600);
    const y1 = await p.evaluate(() => Math.round(window.pageYOffset));
    ok("the back arrow returns to Features where she was", (await hash(p)) === "#/features" && Math.abs(y1 - y0) < 40, "was " + y0 + ", now " + y1);
    // every tool opens something visible, and nothing else
    const tools = ["questions", "reviews", "consults", "teach", "inventory", "orders", "shipping", "reports", "books", "deposits", "gifts", "members", "openings", "live", "goals", "forms", "sync", "account"];
    const bad = [];
    for (const t of tools) {
      await p.evaluate((t) => { location.hash = "#/tool/" + t; }, t); await settle(p, 350);
      const r = await p.evaluate((t) => {
        const on = [...document.querySelectorAll('[data-app-screen="tool:' + t + '"]')].filter((e) => e.getBoundingClientRect().height > 20 && getComputedStyle(e).visibility !== "hidden");
        const other = [...document.querySelectorAll('[data-app-screen]:not([data-app-screen="tool:' + t + '"])')].filter((e) => e.getBoundingClientRect().height > 20 && getComputedStyle(e).visibility !== "hidden");
        return { on: on.length, other: other.length, title: (document.querySelector(".app-bar-t") || {}).textContent };
      }, t);
      if (!r.on || r.other) bad.push(t + ":" + JSON.stringify(r));
    }
    ok("each of the 18 tool screens shows its own card(s) and none of the others", bad.length === 0, bad.join(" | "));
    ok("no sideways scrolling on the Reports screen", await (async () => { await p.evaluate(() => { location.hash = "#/tool/reports"; }); await settle(p, 500); return p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); })());
    ok("no page errors", p.errs.length === 0, p.errs.join(" | "));
    await p.context().close();
  }

  console.log("\n== the older links still land in the right place ==");
  {
    const cases = [["#today", "home"], ["#clients", "clients"], ["#questions", "tool/questions"], ["#shelf", "tool/inventory"], ["#books", "tool/reports"], ["#growth", "tool/members"], ["#settings", "tool/account"],
      ["#inventory", "tool/inventory"], ["#members", "tool/members"], ["#orders-card", "tool/orders"], ["#flash-openings", "tool/openings"], ["#teach", "tool/teach"], ["#appointments", "calendar"], ["#nope", "home"]];
    const bad = [];
    for (const [h, want] of cases) {
      const p = await open(DASH + "?preview=v3" + h);
      const r = await p.evaluate(() => window.LumevinaStudioApp.route());
      const got = r.screen === "tool" ? "tool/" + r.id : r.screen;
      if (got !== want) bad.push(h + " → " + got + " (wanted " + want + ")");
      await p.context().close();
    }
    ok("all " + cases.length + " links open the right screen", bad.length === 0, bad.join(" | "));
    const old = await open(DASH + "#checkout");
    /* only where booking isn't on the website yet (v2); a v3/v4 build sends #checkout to the Check out page itself */
    if (await old.evaluate(() => !window.LumevinaFeatures || !/^v[34]$/.test(window.LumevinaFeatures.version)))
      ok("in v2, the old #checkout link opens the client list", (await old.evaluate(() => window.LumevinaStudioApp.route().screen)) === "clients");
    else console.log("SKIP in v2, the old #checkout link opens the client list (this build runs " + (await old.evaluate(() => window.LumevinaFeatures.version)) + ")");
    await old.context().close();
    const p = await open(DASH + "?preview=v3");
    const linked = await p.evaluate(() => { const a = [...document.querySelectorAll("#priorities .pr-item a")].find((x) => /^#(inventory|appointments)/.test(x.getAttribute("href"))); return a ? a.getAttribute("href") : null; });
    ok("the Today card has links into the app", !!linked, linked);
    if (linked) {
      await p.evaluate((h) => { [...document.querySelectorAll("#priorities .pr-item a")].find((x) => x.getAttribute("href") === h).click(); }, linked); await settle(p, 700);
      const r = await p.evaluate(() => window.LumevinaStudioApp.route());
      ok("tapping one opens that screen", linked === "#inventory" ? (r.screen === "tool" && r.id === "inventory") : r.screen === "calendar", JSON.stringify(r));
    }
    ok("a count on Features and Checkout for what's waiting", await p.evaluate(() => [...document.querySelectorAll(".app-tab .app-badge")].some((b) => !b.hidden && Number(b.textContent) > 0)));
    await p.context().close();
  }

  console.log("\n== the browser's back and forward ==");
  {
    const p = await open(DASH + "?preview=v3");
    await p.click('.app-tab[data-tab="features"]'); await settle(p);
    await p.click('.app-tile[data-id="orders"]'); await settle(p, 500);
    await p.goBack(); await settle(p, 500);
    ok("back goes from a tool to Features", (await hash(p)) === "#/features" && await vis(p, "#app-features"));
    await p.goBack(); await settle(p, 500);
    ok("back again goes to Home", (await p.evaluate(() => window.LumevinaStudioApp.route().screen)) === "home");
    await p.goForward(); await settle(p, 500); await p.goForward(); await settle(p, 500);
    ok("forward returns to the tool", (await hash(p)) === "#/tool/orders" && await vis(p, "#orders-card"));
    const q = await open(DASH + "?preview=v3#/tool/members");
    await q.click(".app-back"); await settle(q, 600);
    ok("opened straight onto a tool, the back arrow still goes somewhere (Features)", (await hash(q)) === "#/features");
    await p.context().close(); await q.context().close();
  }

  console.log("\n== Home: the spotlight and the Studio overview ==");
  {
    const p = await open(DASH + "?preview=v3");
    ok("the spotlight names who's next and why", /Check in with/.test(await p.textContent("#app-spot .app-spot-t")) && (await p.textContent("#app-spot .app-spot-s")).length > 3);
    await p.click("#app-spot .app-spot-go"); await settle(p, 700);
    ok("one tap opens their chart", await p.evaluate(() => { const c = document.getElementById("client-chart"); return !!c && !c.hidden; }));
    await p.evaluate(() => window.LumevinaChart.close()); await settle(p, 300);
    ok("Inventory shows sold out and running low counts", /sold out|running low|in stock/.test(await p.textContent("#app-row-stock")));
    await p.click('[data-row="stock"]'); await settle(p, 600);
    ok("Inventory opens the two lists", (await hash(p)) === "#/tool/stock" && (await p.$$("#app-stock .app-stock-h")).length === 2);
    await p.click('.app-tab[data-tab="home"]'); await settle(p, 400);
    await p.click('[data-row="payments"]'); await settle(p, 600);
    ok("Payments opens the Stripe balance (available and pending)", (await hash(p)) === "#/tool/payments" && await vis(p, "#stripe-balance-card"));
    await p.click('.app-tab[data-tab="home"]'); await settle(p, 400);
    await p.evaluate(() => { document.querySelector("#chart-reminders .cr-list").innerHTML = ""; document.querySelectorAll("#priorities .pr-group.is-t1, #priorities .pr-group.is-t2").forEach((e) => e.remove()); });
    await settle(p, 500);
    ok("with nothing due: You're caught up for today", /caught up for today/.test(await p.textContent("#app-spot")));
    await p.context().close();
  }

  console.log("\n== a computer, and the switches ==");
  {
    const d = await open(DASH + "?preview=v3", { width: 1280, height: 900 });
    ok("a computer gets the long page, unchanged", !(await d.evaluate(() => document.documentElement.classList.contains("app"))) && await vis(d, ".nav") && await vis(d, "#inventory") && await vis(d, "#appointments"));
    ok("none of the app's pieces show on a computer", !(await vis(d, ".app-tabs")) && !(await vis(d, "#app-features")) && !(await vis(d, ".app-bar")));
    ok("all the section headings are there", (await d.$$eval(".dsec-head", (a) => a.filter((e) => e.getBoundingClientRect().height > 20).length)) >= 6);
    await d.setViewportSize({ width: 390, height: 844 }); await settle(d, 700);
    ok("narrowing the window switches to the app", await d.evaluate(() => document.documentElement.classList.contains("app")) && await vis(d, ".app-tabs"));
    await d.setViewportSize({ width: 1280, height: 900 }); await settle(d, 700);
    ok("widening it switches back, with every card visible again", !(await d.evaluate(() => document.documentElement.classList.contains("app"))) && await vis(d, "#inventory") && await vis(d, "#members"));
    await d.context().close();
    const a1 = await open(DASH + "?preview=v3&app=1", { width: 1280, height: 900 });
    ok("?app=1 gives the app on a wide screen", await a1.evaluate(() => document.documentElement.classList.contains("app")) && await vis(a1, ".app-tabs"));
    await a1.context().close();
    const a0 = await open(DASH + "?preview=v3&app=0");
    ok("?app=0 gives a phone the long page", !(await a0.evaluate(() => document.documentElement.classList.contains("app"))) && await vis(a0, ".nav") && !(await vis(a0, ".app-tabs")));
    await a0.context().close();
    const v2 = await open(DASH);
    ok("in v2 (booking on GlossGenius) Checkout goes to the client list instead", await v2.$eval('.app-tab[data-tab="checkout"]', (a) => a.getAttribute("href") === "#/clients"));
    await v2.context().close();
  }

  console.log("\n== the dark pills are readable now ==");
  {
    const p = await open(DASH + "?preview=v3#/tool/questions");
    const c = await p.evaluate(() => { const g = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).color : null; }; return [g(".cq-send"), g(".cq-pill--member")]; });
    ok("\"Send reply\" and the member tag have white text", c[0] === "rgb(255, 255, 255)" && c[1] === "rgb(255, 255, 255)", JSON.stringify(c));
    await p.context().close();
  }

  console.log("\n== her Check out page: the same five tabs ==");
  {
    const p = await open(BASE + "checkout.html?preview=v3");
    const tabs = await p.$$eval(".tabs .tab", (a) => a.map((x) => [x.textContent.trim(), x.getAttribute("href"), x.getAttribute("aria-current") || ""]));
    ok("Home, Checkout (current), Calendar, Clients, Features: one app", JSON.stringify(tabs) === JSON.stringify([["Home", "dashboard.html#/home", ""], ["Checkout", "checkout.html", "page"], ["Calendar", "dashboard.html#/calendar", ""], ["Clients", "dashboard.html#/clients", ""], ["More", "dashboard.html#/features", ""]]), JSON.stringify(tabs));
    ok("the old More sheet is gone", (await p.$$("#tab-more")).length === 0);
    await p.click('.tabs .tab[href="dashboard.html#/features"]'); await p.waitForTimeout(1800);
    ok("the Features tab opens the dashboard's Features screen", /dashboard\.html/.test(p.url()) && (await hash(p)) === "#/features" && await vis(p, "#app-features"), p.url());
    await p.context().close();
  }

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
