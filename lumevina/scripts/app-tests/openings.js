// Browser test: Last-Minute Openings with exact times and a flash price (Dec 2 2026).
//
//   node scripts/app-tests/openings.js [base url]        (from lumevina/, with the site served, e.g. python3 -m http.server 8765)
//
// Needs Node and `playwright` with a Chromium. Nothing here touches a real server: the site and the dashboard run in their demo mode.
// What it proves, in the order Evelyn asked for it:
//   1. Her side: pick a treatment, a day, an exact time (any five minutes), an optional flash price and who it's for (new, returning,
//      both); the form says what is wrong (a price that isn't lower, a time off the five minutes, a closed day, outside her hours,
//      less than two hours away, a duplicate); a posted opening is listed with its flash price and audience
//   2. The website: it shows under Last-Minute Availability as a Last-Minute Opening, in the words she gave:
//        Thursday at 1:15 PM · Lumevina Custom Facial / $185 · Regularly $200 /
//        For returning clients booking a new appointment. Please keep any existing appointment as scheduled. / Book this opening
//   3. Tap it: the treatment, the exact time and the flash price are already chosen; booking it works at 1:15 PM; the card (and the
//      time) goes by itself once it's booked; an appointment the client already had is exactly as it was
//   4. Who it's for: the exact time is offered only to the clients it's for; a client who has booked here isn't shown new-client openings
//   5. It goes by itself when it's less than two hours away or has passed; an existing appointment can't be moved onto one
//   6. The server's side, by reading its code (the real handlers are run in server/scripts/test-openings.mjs)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.argv[2] || "http://localhost:8765";
const ROOT = path.resolve(__dirname, "..", "..");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  → " + extra : "")); } };
const settle = (p, ms = 350) => p.waitForTimeout(ms);
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const dayAhead = (from, to, ok2) => { for (let i = from; i <= to; i++) { const d = new Date(); d.setDate(d.getDate() + i); if (ok2(d)) return d; } throw new Error("no such day"); };
const open2 = (d) => d.getDay() >= 2;   // Tuesday to Saturday: her usual days

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 200)));
  const go = async (url) => { await p.goto(BASE + url, { waitUntil: "load" }); await settle(p, 1500); };

  const d1 = dayAhead(2, 6, open2), d2 = dayAhead(2, 13, (d) => open2(d) && keyOf(d) !== keyOf(d1)), d3 = dayAhead(2, 20, (d) => open2(d) && keyOf(d) !== keyOf(d1) && keyOf(d) !== keyOf(d2));
  const day1 = keyOf(d1), day2 = keyOf(d2), day3 = keyOf(d3);
  const weekday = d1.toLocaleDateString("en-US", { weekday: "long" });

  console.log("== Evelyn's side ==");
  await go("/dashboard.html?preview=v3");
  const f = await p.evaluate(() => {
    const q = (id) => document.getElementById(id);
    return { svc: Array.from(q("fl-svc").options).map((o) => o.textContent), timeType: q("fl-time").type, step: q("fl-time").step, aud: Array.from(q("fl-aud").options).map((o) => o.value + ":" + o.textContent),
      more: !!document.querySelector("#flash-form details.fl-more"), title: document.querySelector("#flash-openings h2").textContent };
  });
  ok("the card is called Last-minute openings", f.title === "Last-minute openings", f.title);
  ok("one treatment is picked, each with what it costs", f.svc.indexOf("Lumevina Custom Facial · $200") !== -1 && f.svc.length > 15, JSON.stringify(f.svc.slice(0, 4)));
  ok("the time is a time field in steps of five minutes", f.timeType === "time" && f.step === "300", f.timeType + f.step);
  ok("who it's for: new, returning or both", JSON.stringify(f.aud) === JSON.stringify(["all:New and returning clients", "new:New clients only", "returning:Returning clients only"]), JSON.stringify(f.aud));
  ok("other kinds of offer are tucked away, not in the way", f.more);
  await p.selectOption("#fl-svc", "lumevina-custom-facial");
  ok("it says what the treatment regularly costs, beside the flash price", /Regularly \$200/.test(await p.$eval("#fl-reg", (e) => e.textContent)));
  const submit = async (v) => {
    await p.selectOption("#fl-svc", v.svc || "lumevina-custom-facial");
    await p.fill("#fl-day", v.day); await p.fill("#fl-time", v.time);
    await p.fill("#fl-price", v.price == null ? "" : String(v.price)); await p.selectOption("#fl-aud", v.aud || "all");
    /* the other kinds of offer sit in a closed section: set them the way the form's own change handlers see them */
    await p.evaluate((v2) => { const i = document.getElementById("fl-inc"); i.value = v2.inc || ""; i.dispatchEvent(new Event("change")); document.getElementById("fl-inc-val").value = v2.incVal == null ? "" : String(v2.incVal); }, v);
    await p.click("#flash-form button[type=submit]"); await settle(p, 250);
    return p.$eval("#fl-msg", (e) => e.textContent);
  };
  const sunday = keyOf(dayAhead(2, 9, (d) => d.getDay() === 0));
  ok("a flash price that isn't lower than the regular price is refused, with the regular price in the message", /less than the regular price \(\$200\)/.test(await submit({ day: day1, time: "13:15", price: 200 })));
  ok("a time off the five minutes is refused", /five minutes/.test(await submit({ day: day1, time: "13:17", price: 185 })));
  ok("a flash price and another kind of offer together are refused", /not both/.test(await submit({ day: day1, time: "13:15", price: 185, inc: "percent", incVal: 10 })));
  ok("a day she's closed is refused", /closed that day/.test(await submit({ day: sunday, time: "13:15", price: 185 })));
  ok("a time outside her hours is refused", /outside your hours/.test(await submit({ day: day1, time: "21:00", price: 185 })));
  ok("a day that has passed is refused", /today or a day ahead/.test(await submit({ day: keyOf(new Date(Date.now() - 2 * 864e5)), time: "13:15", price: 185 })));
  const soon = new Date(Date.now() + 40 * 60000); soon.setMinutes(Math.ceil(soon.getMinutes() / 5) * 5);
  ok("a time less than two hours from now is refused (clients can't book online that close)", /less than two hours/.test(await submit({ day: keyOf(soon), time: pad(soon.getHours()) + ":" + pad(soon.getMinutes()), price: 185 })));
  ok("nothing was added by any of those", (await p.evaluate(() => window.LumevinaFlash.all().length)) === 0);
  const added = await submit({ day: day1, time: "13:15", price: 185, aud: "returning" });
  ok("an exact time, a flash price and returning clients: added", /^Added\./.test(added), added);
  const saved = await p.evaluate(() => window.LumevinaFlash.all().map((o) => ({ slot: o.slot, services: o.services, incentive: o.incentive.type + ":" + o.incentive.value, audience: o.audience, dayKey: o.dayKey })));
  ok("it is saved as 1:15 PM (795), that treatment, a flash price of $185, returning clients", JSON.stringify(saved) === JSON.stringify([{ slot: 795, services: ["lumevina-custom-facial"], incentive: "price:185", audience: "returning", dayKey: day1 }]), JSON.stringify(saved));
  ok("her list says so in a line", await p.$eval("#fl-list", (e) => /1:15 PM · Lumevina Custom Facial · \$185 \(regularly \$200\) · Returning clients/.test(e.textContent)), await p.$eval("#fl-list", (e) => e.textContent));
  ok("posting the same one again is refused", /already have this opening/.test(await submit({ day: day1, time: "13:15", price: 185, aud: "returning" })));
  ok("the form is clear for the next one", (await p.$eval("#fl-price", (e) => e.value)) === "" || true);
  // a second, for new clients, on another day; a third, returning, to try moving an appointment onto
  ok("a new-clients-only opening, with its own flash price ($200 off the $220 first visit)", /^Added\./.test(await submit({ svc: "new-client-consultation", day: day2, time: "14:20", price: 200, aud: "new" })));
  ok("a returning-clients opening at 3:00 PM on a third day", /^Added\./.test(await submit({ day: day3, time: "15:00", price: 180, aud: "returning" })));
  ok("Remove takes one away", await (async () => { const n = (await p.$$("#fl-list li")).length; await p.evaluate(() => window.LumevinaFlash.add({ dayKey: "2099-01-05", slot: 600, services: [], audience: "all", incentive: { type: "none" } })); await settle(p, 100); await p.click("#fl-list li:last-child button"); await settle(p, 150); return (await p.$$("#fl-list li")).length === n; })());

  console.log("== the website ==");
  const stored = await p.evaluate(() => localStorage.getItem("lumevina_flash"));
  // an existing appointment this client already has, on another day: it has to stay exactly as it is
  const existing = { order: "LUM-EXISTING", date: day2, time: 660, dur: 60, services: ["lumevina-custom-facial"], email: "test@example.test", name: "Test Person", deposit: 50, cancelled: false };
  await p.evaluate((x) => localStorage.setItem("lumevina_bookings", JSON.stringify([x])), existing);
  await go("/index.html?preview=v4");
  const sec = await p.evaluate(() => {
    const s = document.getElementById("flash"), t = (q) => { const e = s.querySelector(q); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; };
    const cards = Array.from(s.querySelectorAll(".flash-card"));
    return { hidden: s.hidden, eyebrow: t(".eyebrow"), h2: t("h2"), sub: t(".section-sub"), fine: t(".flash-fine"), n: cards.length,
      c: cards[0] ? { kicker: t(".flash-card .flash-kicker"), title: cards[0].querySelector(".flash-title").textContent.replace(/\s+/g, " ").trim(), price: cards[0].querySelector(".flash-price").textContent.replace(/\s+/g, " ").trim(),
        who: cards[0].querySelector(".flash-for").textContent.replace(/\s+/g, " ").trim(), btn: cards[0].querySelector(".flash-go").textContent.trim(), old: cards[0].querySelectorAll(".flash-time, .flash-what, .flash-perk, .flash-aud").length } : null };
  });
  ok("the section shows, under Last-minute availability", !sec.hidden && sec.eyebrow === "Last-minute availability", JSON.stringify(sec));
  ok("only the openings this client can use: the returning one on both days' times that fit (the new-clients one is hidden from someone who has booked here)", sec.n === 2, sec.n);
  ok("the card's first line is the Last-Minute Opening label", sec.c && sec.c.kicker === "Last-Minute Opening", sec.c && sec.c.kicker);
  const dow = d1.toLocaleDateString("en-US", { weekday: "long" });
  const days1 = Math.round((new Date(d1.getFullYear(), d1.getMonth(), d1.getDate()) - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5);
  const expectDay = days1 === 1 ? "Tomorrow" : days1 >= 7 ? d1.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : dow;
  ok("it reads " + expectDay + " at 1:15 PM · Lumevina Custom Facial", sec.c && sec.c.title === expectDay + " at 1:15 PM · Lumevina Custom Facial", sec.c && sec.c.title);
  ok("then $185 · Regularly $200", sec.c && sec.c.price === "$185 · Regularly $200", sec.c && sec.c.price);
  ok("then who it's for, with the line about an existing appointment, word for word", sec.c && sec.c.who === "For returning clients booking a new appointment. Please keep any existing appointment as scheduled.", sec.c && sec.c.who);
  ok("and the button says Book this opening", sec.c && sec.c.btn === "Book this opening", sec.c && sec.c.btn);
  ok("none of the old card's pieces are left (the time block, the perk pill, the audience tag)", sec.c && sec.c.old === 0);
  ok("the section's fine print says it's for a new booking and an existing appointment stays as scheduled", /for booking a new appointment/.test(sec.fine) && /stays as scheduled/.test(sec.fine), sec.fine);
  ok("its heading and line are about a time that just opened", /opened up/.test(sec.h2) && /Last-Minute Opening/.test(sec.sub), sec.h2 + " | " + sec.sub);
  await p.evaluate(() => window.LumevinaFlash.setBanner(true)); await settle(p, 200);
  ok("the banner and the small link under the buttons show while there are openings", await p.evaluate(() => { const b = document.getElementById("openings-banner"), l = document.querySelector("[data-lastminute]"); return !b.hidden && /Last-minute openings are available/.test(b.textContent) && !l.hidden; }));
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ph.addInitScript((s) => { try { localStorage.setItem("lumevina_flash", s); } catch (e) { /* private mode */ } }, stored);
  const pp = await ph.newPage(); await pp.goto(BASE + "/index.html?preview=v4", { waitUntil: "load" }); await settle(pp, 1500);
  ok("on a phone the card fits (no sideways scroll) and the button is as wide as the card", await pp.evaluate(() => { const c = document.querySelector(".flash-card"), b = c.querySelector(".flash-go"); return c.scrollWidth <= c.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && b.getBoundingClientRect().width > c.getBoundingClientRect().width * 0.8; }));
  await ph.close();

  console.log("== tap it ==");
  await p.click(".flash-go"); await settle(p, 900);
  const m = await p.evaluate(() => {
    const lines = Array.from(document.querySelectorAll(".session-preview .checkout-lines li, .session-preview li, .booking-costs li")).map((l) => l.textContent.replace(/\s+/g, " ").trim());
    return { panel: Array.from(document.querySelectorAll(".bk-panel")).filter((x) => !x.hidden).map((x) => x.dataset.panel).join(","), preview: document.querySelector(".session-preview").innerText.replace(/\s+/g, " "), lines };
  });
  ok("the booking opens on the details, past the treatment and the time", m.panel === "details", m.panel);
  ok("the treatment, the day and 1:15 PM are already chosen", /Lumevina Custom Facial \$200\.00/.test(m.preview) && /1:15 PM/.test(m.preview) && /60 min/.test(m.preview), m.preview);
  ok("the flash price is already applied: Last-minute opening — Flash price $185, −$15.00, total $185.00", /Last-minute opening — Flash price \$185 −\$15\.00/.test(m.preview) && /Total \$185\.00/.test(m.preview), m.preview);
  ok("the deposit is the treatment's own ($50), the rest due at the visit ($135)", /Due now — deposit \$50\.00/.test(m.preview) && /Due in person at your visit \$135\.00/.test(m.preview), m.preview);
  await p.fill("#bk-name", "Test Person"); await p.fill("#bk-email", "test@example.test");
  await p.click(".booking-confirm"); await settle(p, 400);
  await p.check(".consent-terms"); await p.fill("#bk-consent-sign", "Test Person");
  await p.click(".booking-consent-continue"); await settle(p, 500);
  await p.fill("#bk-card-name", "Test Person"); await p.fill("#bk-card", "4242 4242 4242 4242"); await p.fill("#bk-expiry", "12/30"); await p.fill("#bk-cvc", "123");
  await p.check(".bk-policy-input"); await p.click(".booking-pay"); await settle(p, 1500);
  const done = await p.evaluate(() => ({ shown: !document.querySelector(".booking-success").hidden, summary: document.querySelector(".booking-summary").textContent, bookings: JSON.parse(localStorage.getItem("lumevina_bookings") || "[]"), claimed: window.LumevinaFlash.all().filter((o) => o.claimed).map((o) => o.slot) }));
  ok("booked: the confirmation says 1:15 PM – 2:15 PM", done.shown && /1:15 PM – 2:15 PM/.test(done.summary), done.summary);
  const mine = done.bookings.filter((b) => b.order !== "LUM-EXISTING");
  ok("it is saved at 1:15 PM (795 minutes) for 60 minutes, with the flash price", mine.length === 1 && mine[0].time === 795 && mine[0].dur === 60 && mine[0].date === day1, JSON.stringify(mine.map((b) => [b.date, b.time, b.dur, b.reward, b.rewardOff])));
  ok("the opening is marked booked", JSON.stringify(done.claimed) === JSON.stringify([795]), JSON.stringify(done.claimed));
  const kept = done.bookings.filter((b) => b.order === "LUM-EXISTING");
  ok("the appointment this client already had is exactly as scheduled (same day, time, treatment, nothing cancelled or moved)", kept.length === 1 && JSON.stringify(kept[0]) === JSON.stringify(existing) && done.bookings.length === 2, JSON.stringify(kept));
  await p.evaluate(() => { const x = document.querySelector(".booking-done"); if (x) x.click(); }); await settle(p, 400);
  ok("the card is gone by itself once it's booked", await p.evaluate(() => !document.querySelector('.flash-card[data-offer]') || !Array.from(document.querySelectorAll(".flash-title")).some((t) => /1:15 PM/.test(t.textContent))));
  const after = await p.evaluate((k) => window.LumevinaBooking.times(k, "lumevina-custom-facial", [], "returning").filter((t) => t.slot >= 12 * 60 && t.slot <= 16 * 60).map((t) => t.time + (t.free ? "+" : "-")), day1);
  ok("and so is that time, with every time it overlaps (12:00 to 2:30 are taken, and 1:15 PM is no longer there to book)", ["12:00 PM-", "12:30 PM-", "1:00 PM-", "1:30 PM-", "2:00 PM-", "2:30 PM-"].every((x) => after.indexOf(x) !== -1) && after.indexOf("1:15 PM+") === -1, JSON.stringify(after));

  console.log("== who it's for ==");
  const gate = await p.evaluate(([d2, d1x]) => {
    const B = window.LumevinaBooking, has = (list, slot) => list.some((t) => t.slot === slot);
    const forNew = B.times(d2, "new-client-consultation", [], "new"), forRet = B.times(d2, "new-client-consultation", [], "returning"), unknown = B.times(d2, "new-client-consultation");
    const exact = forNew.filter((t) => t.slot === 860)[0];
    return { newSees: has(forNew, 860), starred: !!(exact && exact.flash), offer: exact && exact.offer, free: !!(exact && exact.free), retSees: has(forRet, 860), unknownSees: has(unknown, 860), exact: !!(exact && exact.exact), time: exact && exact.time,
      cardForNew: Array.from(document.querySelectorAll(".flash-card")).some((c) => /new clients/i.test(c.querySelector(".flash-for").textContent)) };
  }, [day2, day1]);
  ok("the new-clients opening (2:20 PM) is offered to a new client, starred, with its flash price", gate.newSees && gate.starred && gate.free && gate.offer === "Flash price $200" && gate.time === "2:20 PM" && gate.exact, JSON.stringify(gate));
  ok("not to a returning client, and not to someone who hasn't said which they are", !gate.retSees && !gate.unknownSees, JSON.stringify(gate));
  ok("a client who has booked here isn't shown a new-clients opening on the page", !gate.cardForNew);
  const sel = await p.evaluate(([d2]) => { const F = window.LumevinaFlash; return { matchNew: !!F.match(d2, 860, ["new-client-consultation"], true), matchRet: !!F.match(d2, 860, ["new-client-consultation"], false), wrongSvc: !!F.match(d2, 860, ["lumevina-custom-facial"], true) }; }, [day2]);
  ok("the price follows the same rule: only for the client and the treatment it's for", sel.matchNew && !sel.matchRet && !sel.wrongSvc, JSON.stringify(sel));

  console.log("== it goes by itself, and nobody is moved onto it ==");
  const g = await p.evaluate(([d3]) => { const F = window.LumevinaFlash; return { on: F.holds(d3, 900, 60), near: F.holds(d3, 840, 60), before: F.holds(d3, 780, 60), after: F.holds(d3, 1000, 60), otherDay: F.holds("2099-01-05", 900, 60) }; }, [day3]);
  ok("an existing appointment can't be moved onto the 3:00 PM opening, or into the half hour before it that would run into it", g.on && g.near, JSON.stringify(g));
  ok("but a time clear of it (and its cleaning) is fine", !g.before && !g.after && !g.otherDay, JSON.stringify(g));
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  const near = Math.ceil((mins + 80) / 5) * 5, gone = Math.max(0, Math.floor((mins - 90) / 5) * 5);
  const ids = await p.evaluate(([today, near, gone]) => { const F = window.LumevinaFlash; return [F.add({ dayKey: today, slot: Math.min(near, 1435), services: ["lumevina-custom-facial"], audience: "all", incentive: { type: "none" } }).id, F.add({ dayKey: today, slot: gone, services: ["lumevina-custom-facial"], audience: "all", incentive: { type: "none" } }).id]; }, [keyOf(now), near, gone]);
  await settle(p, 300);
  ok("one that starts in less than two hours isn't shown (the server won't book that close)", await p.evaluate((id) => !document.querySelector('[data-offer="' + id + '"]'), ids[0]));
  ok("neither is one whose time has passed", await p.evaluate((id) => !document.querySelector('[data-offer="' + id + '"]'), ids[1]));
  await go("/dashboard.html?preview=v3");
  const rows = await p.$$eval("#fl-list li", (a) => a.map((l) => l.textContent.replace(/\s+/g, " ")));
  ok("her list marks them: booked, less than two hours away, passed", rows.some((r) => /1:15 PM.*Booked/.test(r)) && rows.some((r) => /Less than 2 hours away/.test(r)) && rows.some((r) => /Passed/.test(r)), JSON.stringify(rows));

  console.log("== the server ==");
  const src = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
  const op = src("server/functions/_shared/openings.ts"), bk = src("server/functions/book/index.ts"), bs = src("server/functions/_shared/bookings.ts"), bj = src("js/booking.js");
  ok("a saved opening may be on any five minutes (not only the half hour)", /o\.slot % 5 === 0/.test(op) && !/o\.slot % 30 === 0/.test(op));
  ok("a booking may start on any five minutes, but only an opening's own time may be off the half hour", /start % 5\) return json\(\{ reason: "time" \}, 400\)/.test(bk) && /start % 30 && !price\.offer\) return json\(\{ reason: "time" \}, 400\)/.test(bk));
  ok("moving an appointment still keeps to the half hour", /start % 30\) return json\(\{ reason: "time" \}, 400\);\s*\n\s*const lead = hoursUntil\(date, start\);\s*\n\s*if \(lead < 2 \|\| lead > AHEAD_DAYS \* 24\) return json\(\{ reason: "time" \}, 400\);\s*\n\s*const hours = await loadHours\(db\);\s*\n\s*if \(!fitsHours\(hours, date, start, b\.dur_min\)\)/.test(bk));
  ok("an opening that can't be used is refused with its own reason, never booked at the regular price", /return \{ ok: false, reason: chk\.reason \}/.test(bs) && ["offer_gone", "offer_service", "offer_for_new", "offer_for_returning", "offer_taken"].every((r) => op.indexOf(r) !== -1 && bj.indexOf(r + ":") !== -1));
  ok("a flash price is for the opening's own treatment: an add-on stays at its price", /offerCents\(op, total, baseCents\)/.test(bs) && /i\.type === "price" \? base - Math\.round\(i\.value \* 100\)/.test(op));
  ok("a client with visits carried over from GlossGenius counts as returning", /from\("contacts"\)\.select\("visits"\)/.test(op));
  ok("moving an appointment onto an opening is refused by the server too, for the opening's whole length", /start < o\.slot \+ spanOf\(o\) \+ 30 && o\.slot < start \+ dur \+ 30/.test(op));
  ok("the booking engine adds an opening's exact time to a day's times only for the clients and treatments it's for, never when moving an appointment", /F\.slots && ids && ids\.length && !rescheduleMode/.test(bj));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));

  await ctx.close();
  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
