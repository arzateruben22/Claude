// Browser test: every service shows the SAME name and the RIGHT description everywhere a client sees it (Dec 8 2026).
// The menu row, the pop-up (opened from the heading and from each option, and switching options inside it) and the
// booking page's "Your service" sheet (each option picked, and nothing picked). It fails if an option shows another
// option's description, if a heading shows one of its options' own description, or if a name differs between places.
// Runs twice: with Evelyn's live settings (read from the site's database), and with edits made to break things on purpose.
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/service-wording.js [path/to/lumevina]
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log("FAIL " + name + (extra ? "\n     → " + extra : "")); } };
const norm = (t) => String(t || "").replace(/\s+/g, " ").trim();
const first = (t) => norm(String(t || "").split(/\n+/).filter(Boolean)[0] || "");

const run = async (browser, label, settings) => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.route(/^https:\/\/lumevina\.com\//, (r) => { let p = decodeURIComponent(new URL(r.request().url()).pathname); if (p === "/") p = "/index.html";
    try { return r.fulfill({ status: 200, contentType: types[path.extname(p)] || "application/octet-stream", body: fs.readFileSync(path.join(ROOT, p)) }); } catch (e) { return r.fulfill({ status: 404, body: "" }); } });
  if (settings) await ctx.route(/rest\/v1\/site_settings\?key=eq\.service_settings/, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ value: settings }]) }));
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("https://lumevina.com/", { waitUntil: "load" }); await p.waitForTimeout(4500);
  /* what the site says each heading and option should show (one source: LumevinaServiceSettings.shown) */
  const want = await p.evaluate(() => {
    const SV = window.LUMEVINA_SERVICES, S = window.LumevinaServiceSettings, out = [];
    SV.menu.forEach((g) => (g.subs || [{ items: g.items }]).forEach((sg) => sg.items.forEach((it) => {
      if (!it.options || it.hidden) return;
      const opts = it.options.filter((o) => !(SV.get(o.id) || {}).hidden).map((o) => ({ id: o.id, ...S.shown(o.id) }));
      out.push({ id: it.id, ...S.shown(it.id), opts });
    })));
    return out;
  });
  for (const h of want) {
    const tag = `[${label}] ${h.id}`;
    const ownAbouts = h.opts.map((o) => norm(o.ownAbout)).filter(Boolean), ownDescs = h.opts.map((o) => norm(o.ownDesc)).filter(Boolean);
    ok(`${tag}: the heading's line isn't one of its options' own`, !h.desc || !ownDescs.includes(norm(h.desc)), h.desc);
    ok(`${tag}: the heading's text isn't one of its options' own`, !h.about || !ownAbouts.includes(norm(h.about)), first(h.about));
    for (const o of h.opts) {
      /* menu row */
      const row = await p.evaluate((id) => { const r = document.querySelector('.wax-row[data-service="' + id + '"]'); if (!r) return null;
        const d = r.querySelector(".wax-desc-main"); return { name: norm(r.querySelector(".wax-item > strong").textContent), btn: (r.querySelector("[data-id]") || {}).getAttribute ? r.querySelector("[data-id]").getAttribute("data-name") : "", desc: d && !d.hidden && !d.parentNode.hidden ? norm(d.textContent) : "" };
        function norm(t) { return String(t || "").replace(/\s+/g, " ").trim(); } }, o.id);
      if (!row) { ok(`${tag} ${o.id}: has a menu row`, false); continue; }
      ok(`${tag} ${o.id}: menu name = its name`, row.name === norm(o.name), `"${row.name}" vs "${o.name}"`);
      ok(`${tag} ${o.id}: Book button name = its name`, norm(row.btn) === norm(o.name), `"${row.btn}"`);
      ok(`${tag} ${o.id}: menu description is its own (or none)`, row.desc === norm(o.ownDesc), `"${row.desc.slice(0, 60)}" vs own "${norm(o.ownDesc).slice(0, 60)}"`);
      /* pop-up from the option's row */
      await p.evaluate((id) => { const it = document.querySelector('.wax-row[data-service="' + id + '"] .wax-item'); it.scrollIntoView({ block: "center" }); it.click(); }, o.id);
      await p.waitForTimeout(350);
      const pop = await p.evaluate(() => { const s = document.querySelector(".svc-sheet"); const n = (t) => String(t || "").replace(/\s+/g, " ").trim();
        return { title: n(s.querySelector(".svc-title").textContent), opts: [...s.querySelectorAll(".svc-option-t strong")].map((x) => n(x.textContent)), about: n([...s.querySelectorAll(".svc-about p")].map((x) => x.textContent).join(" ")) }; });
      ok(`${tag} ${o.id}: pop-up title = its name`, pop.title === norm(o.name), `"${pop.title}"`);
      if (h.opts.length > 1) ok(`${tag} ${o.id}: pop-up option names = menu names`, JSON.stringify(pop.opts) === JSON.stringify(h.opts.map((x) => norm(x.name))), JSON.stringify(pop.opts));
      ok(`${tag} ${o.id}: pop-up shows its description`, pop.about.startsWith(first(o.about)), `"${pop.about.slice(0, 70)}" vs "${first(o.about).slice(0, 70)}"`);
      for (const other of h.opts) if (other.id !== o.id && norm(other.ownAbout) && norm(other.ownAbout) !== norm(o.about))
        ok(`${tag} ${o.id}: pop-up doesn't show ${other.id}'s description`, !pop.about.includes(first(other.ownAbout)));
      await p.evaluate(() => window.LumevinaServiceSheet.close()); await p.waitForTimeout(400);
    }
  }
  /* the booking page: "Your service" for each heading, each option picked */
  await p.evaluate(() => window.LumevinaBooking && window.LumevinaBooking.open && window.LumevinaBooking.open()); await p.waitForTimeout(800);
  for (const h of want) {
    const tag = `[${label}] booking ${h.id}`;
    const opened = await p.evaluate((name) => { const b = [...document.querySelectorAll(".bk-card-select")].find((x) => x.getAttribute("aria-label").replace(/^(Select|Change) /, "") === name); if (!b) return false; b.click(); return true; }, h.name);
    if (!opened) { ok(`${tag}: has a booking card named "${h.name}"`, false); continue; }
    await p.waitForTimeout(250);
    const card = await p.evaluate((name) => { const c = [...document.querySelectorAll(".bk-card")].find((x) => x.querySelector(".bk-card-title").textContent === name); return c ? [...c.querySelectorAll(".bk-card-desc")].map((x) => x.textContent).join(" ") : ""; }, h.name);
    for (const o of h.opts) if (norm(o.ownAbout) || norm(o.ownDesc)) ok(`${tag}: the card doesn't show ${o.id}'s own description`, !(norm(o.ownDesc) && norm(card).includes(norm(o.ownDesc))) && !(norm(o.ownAbout) && norm(card).includes(first(o.ownAbout))));
    const names = await p.evaluate(() => [...document.querySelectorAll(".bk-opt .bk-opt-txt strong")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
    if (h.opts.length > 1) ok(`${tag}: option names = menu names`, JSON.stringify(names) === JSON.stringify(h.opts.map((x) => norm(x.name))), JSON.stringify(names));
    for (let i = 0; i < h.opts.length && h.opts.length > 1; i++) {
      const o = h.opts[i];
      await p.evaluate((i) => document.querySelectorAll(".bk-opt")[i].click(), i); await p.waitForTimeout(120);
      const about = await p.evaluate(() => [...document.querySelectorAll(".bk-your-about span")].map((x) => x.textContent).join(" ").replace(/\s+/g, " ").trim());
      ok(`${tag} ${o.id}: "Your service" shows its description`, about.startsWith(first(o.about)), `"${about.slice(0, 70)}" vs "${first(o.about).slice(0, 70)}"`);
      for (const other of h.opts) if (other.id !== o.id && norm(other.ownAbout) && norm(other.ownAbout) !== norm(o.about))
        ok(`${tag} ${o.id}: "Your service" doesn't show ${other.id}'s description`, !about.includes(first(other.ownAbout)));
    }
    await p.evaluate(() => { const b = document.querySelector(".bk-your-back"); if (b) b.click(); }); await p.waitForTimeout(150);
  }
  ok(`[${label}] no page errors`, !errs.length, errs.join(" | "));
  await ctx.close();
};

(async () => {
  const browser = await chromium.launch();
  await run(browser, "live", null);
  /* edits made to break it: a heading's text saved as one option's own, a renamed option, an option given its own text */
  await run(browser, "stress", { deposits: {}, forms: [], formsFor: {}, added: [], enhancements: [], at: "2026-12-08T00:00:00.000Z", services: {
    "procell-package-menu": { desc: "Four enhanced Procell treatments combining customized booster peels, exosome masks, and a complimentary recovery kit for clients seeking amplified skin rejuvenation and improvement in targeted skin concerns.",
      about: "A series of 4 enhanced Procell treatments designed for clients seeking a more intensive approach" },
    "procell-package-deluxe": { name: "Advanced Package (test rename)", about: "A series of 4 enhanced Procell treatments designed for clients seeking a more intensive approach" },
    "lumevina-custom-facial": { name: "Signature Facial (test)" },
    "refresh-peel-dermaplaning": { about: "Only this option: peel plus dermaplaning, its own words." } } });
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
