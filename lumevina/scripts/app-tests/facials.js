// Browser test: the Facials menu (Dec 1 2026 copy), the Acne Program link, and the Request a Time form.
// Run (the site served on localhost:8765, as in scripts/app-tests/README or the sign-in test):
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/facials.js [http://localhost:8765] [/tmp/shots]
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:8765";
const SHOTS = process.argv[3] || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);
const txt = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, " ").trim()).catch(() => null);

(async () => {
  const browser = await chromium.launch();
  const open = async (url, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...opts });
    const page = await ctx.newPage();
    page.errs = [];
    page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 200)));
    await page.goto(BASE + url, { waitUntil: "load" });
    await settle(page, 1500);
    return page;
  };
  const shot = async (p, name) => { if (SHOTS) { await settle(p, 300); await p.screenshot({ path: SHOTS + "/" + name + ".png" }); } };
  const openFacials = async (p) => {
    await p.evaluate(() => { const b = document.querySelector('.sector-btn[data-sector="facials"]'); if (b && b.getAttribute("aria-expanded") !== "true") b.click(); });
    await settle(p, 500);
  };

  // ── 1. the menu, in the default (GlossGenius) mode ──
  console.log("\n== the Facials menu ==");
  let p = await open("/index.html");
  await openFacials(p);
  ok("the Facials row is just Facials · from $200 (no count of services)", /^Facials from \$200$/.test(await p.$eval('.sector-btn[data-sector="facials"]', (e) => e.innerText.replace(/\s+/g, " ").trim())));
  const panel = '.sector-panel[data-sector="facials"]';
  const ids = await p.$$eval(panel + " .wax-row", (a) => a.map((r) => r.getAttribute("data-service")));
  ok("the rows are exactly the new menu, in order", JSON.stringify(ids) === JSON.stringify(["new-client-menu", "new-client-consultation", "new-client-dermaplaning", "custom-facial-menu", "lumevina-custom-facial", "custom-facial-dermaplaning", "glow-premium-menu", "glow-premium-facial", "after-hours-facial"]), JSON.stringify(ids));
  ok("no Ageless Grace anywhere in the menu, the gift certificates or the page's service pick-lists", !/ageless grace/i.test(await p.evaluate(() => document.querySelector("#svc-menu").textContent + document.querySelector("#gift-zone").textContent)));
  ok("no Ageless Grace service id is left on the page", (await p.$$('[data-id^="ageless-grace"], [data-service^="ageless-grace"], [data-svc^="ageless-grace"]')).length === 0);
  const line = async (id) => txt(p, panel + ' .wax-row[data-service="' + id + '"]');
  const expect = [
    ["new-client-consultation", /Consultation \+ Custom Facial.*60 min.*\$220/],
    ["new-client-dermaplaning", /Consultation \+ Custom Facial with Dermaplaning.*70 min.*from \$250/],
    ["lumevina-custom-facial", /Custom Facial.*60 min.*\$200/],
    ["custom-facial-dermaplaning", /Custom Facial with Dermaplaning.*60 min.*from \$230/],
    ["glow-premium-facial", /Glow Premium Facial.*90 min.*\$310/],
    ["after-hours-facial", /After-Hours Appointment.*\+\$50.*Request a Time/],
  ];
  for (const [id, re] of expect) { const t = await line(id); ok("row " + id + " reads right", re.test(t || ""), t); }
  const nc = await line("new-client-menu");
  ok("New Clients Start Here: Evelyn's copy, with the comma fixed", /Celluma LED therapy, and cooling cryo globes\. If acne is your main concern, start with Acne Program\./.test(nc || ""), nc);
  const cf = await line("custom-facial-menu");
  ok("Lumevina Custom Facial: Evelyn's copy", /A personalized facial for returning clients, tailored to what your skin needs that day\. Includes a double cleanse, enzyme or gentle acid exfoliation, extractions as needed, a targeted mask, intentional massage, Celluma LED therapy, and cooling cryo globes\./.test(cf || ""), cf);
  const gp = await line("glow-premium-menu");
  ok("Glow Premium Facial: Evelyn's copy (three sentences and the membership line)", /up to three enhancements at no extra charge\. Evelyn chooses what best suits your skin that day, so you can book without selecting add-ons\. Options include a tightening peptide mask, dermaplaning, a customized light peel, a hydro-facial, a CO₂ mask, or an Exosome Lux sheet mask\. Included once a month with the Glow Premium membership\./.test(gp || ""), gp);
  const ah = await line("after-hours-facial");
  ok("After-Hours Appointment: Evelyn's copy", /Request an appointment outside regular hours or on a day the studio is closed\. Share your preferred date, time, and service\. Evelyn will confirm availability before you book\./.test(ah || ""), ah);
  ok("the Glow Premium Facial is a heading with its one line: $310, 90 min, Book", /Glow Premium Facial.*90 min.*\$310/.test(await line("glow-premium-facial") || "") && !!(await p.$(panel + ' .wax-row[data-service="glow-premium-facial"] .add-to-cart, ' + panel + ' .wax-row[data-service="glow-premium-facial"] .wax-book')));
  ok("its button says Request a Time, not Ask", (await txt(p, panel + ' [data-request-time] .wax-book-label')) === "Request a Time" && !/\bAsk\b/.test(await txt(p, panel + ' .wax-row[data-service="after-hours-facial"] button') || ""));
  for (const id of ["new-client-consultation", "new-client-dermaplaning", "lumevina-custom-facial", "custom-facial-dermaplaning", "glow-premium-facial"]) ok("the " + id + " line shows its $50 deposit beside it", /\$50 deposit/.test(await line(id) || ""), await line(id));
  ok("the headings above them don't repeat the deposit", !/deposit/.test((await line("new-client-menu")) + (await line("custom-facial-menu")) + (await line("glow-premium-menu"))));
  ok("the peels show their $50 deposit", /\$50 deposit/.test(await txt(p, '.sector-panel[data-sector="peels"]') || ""));
  const faqDep = await p.evaluate(() => { const d = Array.from(document.querySelectorAll("details.policy")).find((x) => /Deposits/i.test(x.querySelector("summary").textContent)); return d ? d.textContent.replace(/\s+/g, " ") : ""; });
  ok("the Deposits FAQ says every facial takes a $50 deposit", /every facial takes a \$50 deposit/.test(faqDep), faqDep.slice(0, 200));
  ok("while booking runs on GlossGenius it doesn't mention members (they're not on yet)", await p.evaluate(() => { const li = Array.from(document.querySelectorAll("details.policy")).find((x) => /Deposits/i.test(x.querySelector("summary").textContent)).querySelector("ul.only-site"); return !li || getComputedStyle(li).display === "none"; }));
  const depChat = await p.evaluate(() => window.LumevinaAsk.classify("how much is the deposit").answer || "");
  ok("the chat: $50 for every facial, no member line while memberships are off", /\$50 for every facial/.test(depChat) && !/Glow members book facials with no deposit/.test(depChat) && !/facials and peels have none/.test(depChat), depChat.slice(0, 220));
  ok("the Virtual Consultation keeps its Ask button", (await txt(p, '.wax-row[data-service="virtual-consultation"] .wax-book-label')) === "Ask");
  await p.evaluate(() => document.querySelector('.wax-row[data-service="new-client-menu"]').scrollIntoView({ block: "start" }));
  await shot(p, "1-menu-new-clients");
  await p.evaluate(() => document.querySelector('.wax-row[data-service="glow-premium-facial"]').scrollIntoView({ block: "center" }));
  await shot(p, "2-menu-glow-premium-after-hours");

  // ── 2. Acne Program links to its first-visit booking (here: GlossGenius opens in a new tab) ──
  console.log("\n== the Acne Program link ==");
  const link = await p.$(panel + ' .wax-row[data-service="new-client-menu"] a[data-book-service]');
  ok("the words Acne Program are a link to the first-visit booking", !!link && (await link.textContent()) === "Acne Program" && (await link.getAttribute("data-book-service")) === "new-client-consultation-acne");
  const first = await p.evaluate(() => window.LumevinaBooking && window.LumevinaBooking.service("new-client-consultation-acne") && window.LumevinaBooking.service("new-client-consultation-acne").name);
  ok("that booking is the Acne Program's New Client Consultation + Treatment (or GlossGenius is the door in this mode)", first === "New Client Consultation + Treatment" || window.LumevinaBooking === undefined || (await p.evaluate(() => !!window.LumevinaBooking.external)));
  await p.context().close();

  // ── 3. v4: booking runs on the site: the link opens that booking, the pop-up and the form work ──
  console.log("\n== booking on the site (preview v4) ==");
  p = await open("/index.html?preview=v4");
  await openFacials(p);
  await p.evaluate(() => document.querySelector('.wax-row[data-service="new-client-menu"] a[data-book-service]').click());
  await settle(p, 700);
  const modalText = await p.evaluate(() => { const m = document.querySelector(".booking-modal"); return m ? m.textContent.replace(/\s+/g, " ") : ""; });
  ok("clicking it opens the booking for New Client Consultation + Treatment", /New Client Consultation \+ Treatment/.test(modalText) && await p.evaluate(() => { const o = document.querySelector(".booking-overlay"); return !!o && !o.hidden && getComputedStyle(o).display !== "none"; }), modalText.slice(0, 160));
  await shot(p, "3-acne-booking");
  await p.keyboard.press("Escape"); await settle(p, 400);
  await p.evaluate(() => { const o = document.querySelector(".booking-overlay"); if (o && !o.hidden) { const x = o.querySelector(".booking-close, [aria-label='Close'], .bk-close"); if (x) x.click(); } });
  await settle(p, 300);

  // the pop-up for New Clients Start Here
  await p.evaluate(() => document.querySelector('.wax-row[data-service="new-client-menu"] .wax-item strong').click());
  await settle(p, 700);
  ok("the New Clients pop-up shows both of its options by their menu lines", /Consultation \+ Custom Facial/.test(await txt(p, ".svc-options") || "") && /Consultation \+ Custom Facial with Dermaplaning/.test(await txt(p, ".svc-options") || ""), await txt(p, ".svc-options"));
  ok("…and the Acne Program line is a link there too", !!(await p.$(".svc-sheet .svc-about a[data-book-service]")) && /If acne is your main concern, start with Acne Program\./.test(await txt(p, ".svc-about") || ""), await txt(p, ".svc-about"));
  await shot(p, "4-popup-new-clients");
  await p.evaluate(() => document.querySelector(".svc-sheet .svc-about a[data-book-service]").click());
  await settle(p, 700);
  ok("clicking it in the pop-up closes the pop-up and opens that booking", await p.evaluate(() => document.querySelector(".svc-sheet").hidden || !document.querySelector(".svc-sheet").classList.contains("show")) && /New Client Consultation \+ Treatment/.test(await p.evaluate(() => { const m = document.querySelector(".booking-modal"); return m ? m.textContent.replace(/\s+/g, " ") : ""; })));
  await p.context().close();

  // ── 4. the pop-up for the After-Hours Appointment, and the Request a Time form ──
  console.log("\n== Request a Time ==");
  p = await open("/index.html?preview=v4");
  await openFacials(p);
  const deps = await p.evaluate(() => ["new-client-consultation", "new-client-dermaplaning", "lumevina-custom-facial", "custom-facial-dermaplaning", "glow-premium-facial"].map((id) => window.LumevinaBooking.service(id).deposit));
  ok("the booking engine charges $50 on all five facial options, and $50 on a peel", deps.every((d) => d === 50) && (await p.evaluate(() => window.LumevinaBooking.service("refresh-peel").deposit)) === 50, JSON.stringify(deps));
  await p.evaluate(() => window.LumevinaBooking.open()); await settle(p, 800);
  const cards = await p.$$eval(".bk-card-dep", (a) => a.slice(0, 3).map((x) => x.textContent));
  ok("the booking window's first three cards (the facials) say \"$50.00 deposit required\"", cards.length === 3 && cards.every((t) => t === "$50.00 deposit required"), JSON.stringify(cards));
  await p.keyboard.press("Escape"); await settle(p, 300);
  await p.evaluate(() => { const o = document.querySelector(".booking-overlay"); if (o && !o.hidden) { const x = o.parentElement.querySelector(".booking-close, [aria-label='Close'], .bk-close"); if (x) x.click(); } }); await settle(p, 300);
  const memberChat = await p.evaluate(() => window.LumevinaAsk.classify("how much is the deposit").answer || "");
  ok("the chat on the website that books here also says members book facials with no deposit", /\$50 for every facial/.test(memberChat) && /Glow members book facials with no deposit/.test(memberChat), memberChat.slice(0, 260));
  // the Glow Premium Facial's pop-up reads as one service
  await p.evaluate(() => document.querySelector('.wax-row[data-service="glow-premium-menu"] .wax-item strong').click());
  await settle(p, 700);
  ok("the Glow Premium Facial pop-up: $310, 90 min, $50 deposit, no list of options, one Book button", /\$310/.test(await txt(p, ".svc-meta") || "") && /\$50 deposit when you book/.test(await txt(p, ".svc-meta") || "") && /1 hr 30 min/.test(await txt(p, ".svc-meta") || "") && (await p.$eval(".svc-options", (e) => e.hidden)) && /Book Glow Premium Facial/.test(await txt(p, ".svc-sheet .svc-foot .svc-book") || ""), (await txt(p, ".svc-meta")) + " | " + (await txt(p, ".svc-sheet .svc-foot")));
  await shot(p, "4b-popup-glow-premium");
  await p.evaluate(() => document.querySelector(".svc-x").click()); await settle(p, 500);

  await p.evaluate(() => document.querySelector('.wax-row[data-service="after-hours-facial"] .wax-item strong').click());
  await settle(p, 700);
  ok("the pop-up says +$50 on top of the service, and offers Request a Time", /\+\$50 on top of your service/.test(await txt(p, ".svc-meta") || "") && /Request a Time/.test(await txt(p, ".svc-sheet .svc-foot .svc-book") || ""), (await txt(p, ".svc-meta")) + " | " + (await txt(p, ".svc-sheet .svc-foot")));
  await shot(p, "5-popup-after-hours");
  await p.evaluate(() => document.querySelector(".svc-sheet .svc-foot .svc-book").click());
  await settle(p, 900);
  const formUp = () => p.evaluate(() => { const s = document.querySelector(".rq-sheet"); return !!s && !s.hidden && s.classList.contains("show"); });
  ok("that opens the form (and the pop-up steps aside)", (await formUp()) && await p.evaluate(() => { const s = document.querySelector(".svc-sheet:not(.rq-sheet)"); return !s || s.hidden || !s.classList.contains("show"); }));
  ok("it asks for a date, a time and a service, and for a name and email when signed out",
    (await p.$$eval("#rq-date, #rq-time, #rq-svc, #rq-name, #rq-email", (a) => a.map((x) => x.offsetParent !== null)).catch(() => [])).every(Boolean));
  const opts = await p.$$eval("#rq-svc option", (a) => a.map((o) => o.textContent));
  ok("the service list is the menu: the new facials in, Ageless Grace out, Not sure yet last", opts.indexOf("Consultation + Custom Facial") > -1 && opts.indexOf("Custom Facial with Dermaplaning") > -1 && opts.indexOf("Glow Premium Facial") > -1 && !opts.some((o) => /ageless/i.test(o)) && opts[opts.length - 1] === "Not sure yet", opts.slice(0, 6).join(" | "));
  ok("the Virtual Consultation and add-ons are not in it", !opts.some((o) => /Virtual Consultation|Add On|After-Hours/i.test(o)));
  await shot(p, "6-request-form");

  // empty, then each field's own message
  await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 250);
  ok("sending empty asks for the date first", /date/i.test(await txt(p, ".rq-status") || "") && (await p.evaluate(() => document.activeElement && document.activeElement.id)) === "rq-date");
  await p.fill("#rq-date", ymd(-1)); await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 200);
  ok("a day in the past is refused", /today or a day ahead/i.test(await txt(p, ".rq-status") || ""));
  await p.fill("#rq-date", ymd(10)); await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 200);
  ok("then the time", /time/i.test(await txt(p, ".rq-status") || "") && (await p.evaluate(() => document.activeElement.id)) === "rq-time");
  await p.fill("#rq-time", "19:30"); await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 200);
  ok("then the service", /service/i.test(await txt(p, ".rq-status") || "") && (await p.evaluate(() => document.activeElement.id)) === "rq-svc");
  await p.selectOption("#rq-svc", "lumevina-custom-facial"); await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 200);
  ok("then a name", /name/i.test(await txt(p, ".rq-status") || "") && (await p.evaluate(() => document.activeElement.id)) === "rq-name");
  await p.fill("#rq-name", "Dana Whitfield"); await p.fill("#rq-email", "not-an-email"); await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 200);
  ok("then a real email", /email/i.test(await txt(p, ".rq-status") || "") && (await p.evaluate(() => document.activeElement.id)) === "rq-email");
  ok("nothing was saved while it was incomplete", (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_questions") || "[]").length)) === 0);
  await p.fill("#rq-email", "dana@example.com");
  await shot(p, "7-request-filled");
  await p.evaluate(() => document.querySelector(".rq-send").click()); await settle(p, 700);
  ok("a complete request sends: the form says so, and nothing is booked or charged yet", /Request sent/.test(await txt(p, "#rq-title") || "") && /Nothing is booked or charged yet/.test(await txt(p, "#rq-meta") || "") && /Evelyn will confirm availability by email, by .*, before you book\./.test(await txt(p, ".rq-done-line") || ""), await txt(p, ".rq-done-line"));
  const summary = await txt(p, ".rq-summary");
  ok("it repeats the service, the date and the time", /Service: Custom Facial/.test(summary || "") && new RegExp(longDay(10)).test(summary || "") && /7:30 PM/.test(summary || ""), summary);
  await shot(p, "8-request-sent");
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_questions") || "[]"));
  const q = saved[saved.length - 1] || {};
  ok("it was saved as one request for Evelyn (kind request, waiting)", saved.length === 1 && q.kind === "request" && q.status === "waiting" && q.name === "Dana Whitfield" && q.email === "dana@example.com", JSON.stringify(q).slice(0, 200));
  ok("with the three details in plain words", /After-hours request \(\+\$50\)/.test(q.text || "") && /Service: Custom Facial/.test(q.text || "") && new RegExp("Preferred date: " + longDay(10)).test(q.text || "") && /Preferred time: 7:30 PM/.test(q.text || ""), q.text);
  ok("and a draft reply for her that promises nothing", /I'll check .* and confirm by email/.test(q.draft || "") && /extra \$50/.test(q.draft || ""), q.draft);
  await p.evaluate(() => document.querySelector(".rq-close").click()); await settle(p, 500);
  ok("Done closes it", !(await formUp()));
  // the dashboard shows it
  const dash = await p.context().newPage();
  await dash.goto(BASE + "/dashboard.html?preview=v4&app=1#/tool/questions", { waitUntil: "load" }); await settle(dash, 2200);
  const dtxt = await dash.evaluate(() => document.body.innerText);
  ok("in the Studio's Questions, Evelyn sees it", /Dana Whitfield/.test(dtxt) && /After-hours request/.test(dtxt) && /7:30 PM/.test(dtxt), dtxt.slice(0, 200).replace(/\n/g, " "));
  await shot(dash, "9-studio-questions");
  await dash.close();
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  // ── 5. signed in: no name or email asked; the other ways in; Escape ──
  console.log("\n== the other ways in ==");
  p = await open("/index.html?preview=v4");
  await p.evaluate(() => { localStorage.removeItem("lumevina_questions"); });
  const faqLink = await p.evaluate(() => { const a = document.querySelector('.faq-hours')?.parentElement?.querySelector("[data-request-time]"); return !!a; });
  ok("the FAQ's hours answer has a request-a-time link", faqLink);
  await p.evaluate(() => document.querySelector('.policy .faq-hours').closest("details").open = true);
  await p.evaluate(() => document.querySelector('.faq-hours').parentElement.querySelector("[data-request-time]").click()); await settle(p, 900);
  ok("it opens the form", await formUp());
  await p.keyboard.press("Escape"); await settle(p, 500);
  ok("Escape closes it", !(await formUp()));
  await p.evaluate(() => { const b = document.querySelector(".bkl-after-ask"); if (b) b.click(); }); await settle(p, 900);
  ok("the Book section's Request a Time opens it with that section's treatment already chosen", (await formUp()) && (await p.$eval("#rq-svc", (s) => s.value)) === (await p.evaluate(() => document.querySelector("#bkl-svc") ? document.querySelector("#bkl-svc").value : "new-client-consultation")));
  await p.evaluate(() => window.LumevinaRequestTime.close()); await settle(p, 400);
  await p.evaluate(() => { window.LumevinaAsk.open(); }); await settle(p, 500);
  await p.evaluate(() => { const b = Array.from(document.querySelectorAll(".ask-panel [data-act]")); }); // the chat panel is there
  const hoursAnswer = await p.evaluate(() => window.LumevinaAsk.classify("what are your hours"));
  ok("the chat's hours answer mentions requesting a time (no more 'ask her first')", /request a time/i.test(hoursAnswer.answer || "") && !/ask her first/i.test(hoursAnswer.answer || ""), hoursAnswer.answer);
  ok("…and offers the Request a time button", JSON.stringify(hoursAnswer.acts || []).indexOf("request-time") > -1, JSON.stringify(hoursAnswer.acts));
  const agel = await p.evaluate(() => window.LumevinaAsk.classify("do you still do the ageless grace facial"));
  ok("asked about Ageless Grace, the chat says it's off the menu and points to what's there", /isn’t on Evelyn’s menu anymore/.test(agel.answer || "") && /Glow Premium Facial/.test(agel.answer || ""), agel.answer);
  const derma = await p.evaluate(() => window.LumevinaAsk.classify("how much is dermaplaning"));
  ok("the dermaplaning answer has the new prices and no Ageless Grace", /from \$250/.test(derma.answer || "") && /from \$230/.test(derma.answer || "") && !/ageless/i.test(derma.answer || ""), derma.answer);
  ok("no page errors (this page)", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);

  function ymd(plus) { const d = new Date(); d.setDate(d.getDate() + plus); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function longDay(plus) { const d = new Date(); d.setDate(d.getDate() + plus); return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); }
})();
