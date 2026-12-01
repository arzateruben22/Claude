// Poisoned-data test: names that carry script go into every list on Evelyn's dashboard that prints a client's name.
// If any of them runs, window.__xss is set (or a dialog opens). Run: node scripts/security-tests/dashboard-poisoned-names.js "http://localhost:8765/dashboard.html?preview=v3"
const { chromium } = require("playwright");
const url = process.argv[2];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const fired = [];
  page.on("dialog", async (d) => { fired.push("dialog:" + d.message()); await d.dismiss(); });
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(String(e))) fired.push("pageerror:" + String(e).slice(0, 120)); });

  // a payload that fires whichever way it lands: as an element's content or as a broken-out attribute
  const P = '<img src=x onerror="window.__xss=(window.__xss||0)+1">';
  const A = '" onmouseover="window.__xss=(window.__xss||0)+1" x="';
  await page.addInitScript(([P, A]) => {
    const iso = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const past = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    localStorage.setItem("lumevina_bookings", JSON.stringify([
      { name: P, email: "p1@example.com", date: past, time: 600, dur: 60, services: ["x" + P], paid: 20, deposit: 20 },
      { name: A, email: "p2@example.com", date: past, time: 660, dur: 60, services: ["y"], paid: 20, deposit: 20 },
    ]));
    localStorage.setItem("lumevina_intake", JSON.stringify({
      "p1@example.com": { name: P, signedAt: past + "T10:00:00Z", answers: { allergies: P, goals: A, challenges: [P, A], [P]: P, medications: "<script>window.__xss=(window.__xss||0)+1<\/script>" } },
    }));
    localStorage.setItem("lumevina_memberships", JSON.stringify({
      "m@example.com": { email: "m@example.com", name: P, plan: "glow", startedAt: past + "T10:00:00Z", status: "active", credits: 1, price: 175, history: [], five: { no: 1, kit: "set", addon: "no", name: P } },
    }));
    localStorage.setItem("lumevina_course_sales", JSON.stringify([
      { kind: "class", session: "s1", date: iso, when: P, cls: "live", name: P + " · x", who: P, seats: 1, guests: 0, paid: 10, price: 10, cost: 0 },
    ]));
  }, [P, A]);

  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  // open every section so every list is drawn, then hover a few rows
  await page.evaluate(() => { document.querySelectorAll("details").forEach((d) => (d.open = true)); });
  await page.evaluate(() => { document.querySelectorAll("button, a[href^='#'], [role=tab]").forEach((b) => { try { if (!/delete|remove|clear|reset|sign out/i.test(b.textContent || "")) b.click(); } catch (e) {} }); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelectorAll(".crm-row").forEach((r) => r.classList.add("open")); });
  await page.mouse.move(10, 10);
  await page.evaluate(() => { document.querySelectorAll("[data-k], [data-kit]").forEach((el) => el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))); });
  await page.waitForTimeout(500);

  const xss = await page.evaluate(() => window.__xss || 0);
  const raw = await page.evaluate(() => document.querySelectorAll("img[src='x']").length);
  console.log(url.split("/").slice(-2).join("/"), "→ script ran:", xss, "| injected <img> elements:", raw, "| other:", fired.join(" ; ") || "none");
  await browser.close();
  process.exit(xss || raw ? 1 : 0);
})();
