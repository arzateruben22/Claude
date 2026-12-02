// Browser test: the policy before a cancellation or a reschedule is confirmed, and each service's own deposit and forms (Dec 2 2026).
//
//   node scripts/app-tests/policy-confirm.js [base url]        (from lumevina/, with the site served, e.g. python3 -m http.server 8765)
//
// Needs Node and `playwright` with a Chromium. Nothing here touches a real server: the site runs in its demo mode.
// What it proves:
//   1. Cancelling (My Profile) and rescheduling always show the policy first, in a few lines, with what it means for THAT appointment:
//        more than 24 hours ahead: free, the deposit carries over; less than 24 hours ahead: the 50% charge, with its exact amount
//      Keep my appointment leaves it exactly as it was; the confirm button is the only way through
//   2. The move's own window repeats it where the new time is confirmed
//   3. Each service pulls in the deposit and forms Evelyn set for it, whichever way the client gets there: the first-visit list, the
//      Book section, a Last-Minute Opening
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
const text = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, " ").trim());

(async () => {
  const browser = await chromium.launch();
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
  const newPage = async (url, init, o = {}) => {
    const ctx = await browser.newContext(o.desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } : phone);
    if (init) await ctx.addInitScript(init.fn, init.arg);
    const p = await ctx.newPage(); p.errs = [];
    p.on("pageerror", (e) => p.errs.push(String(e).slice(0, 200)));
    await p.goto(BASE + url, { waitUntil: "load" }); await settle(p, 1500);
    return p;
  };

  // two appointments this client has: one 5+ days out (not a Saturday), one in about three hours
  const far = new Date(); far.setDate(far.getDate() + 5); while (far.getDay() === 6 || far.getDay() === 0) far.setDate(far.getDate() + 1);
  const soon = new Date(Date.now() + 3 * 3600e3); soon.setMinutes(Math.floor(soon.getMinutes() / 5) * 5);
  const mkBooking = (order, d, mins) => ({ order, date: keyOf(d), time: mins, dur: 60, services: ["lumevina-custom-facial"], email: "test@example.test", name: "Test Person", deposit: 50, cancelled: false });
  const farB = mkBooking("LUM-FAR", far, 12 * 60), soonB = mkBooking("LUM-SOON", soon, soon.getHours() * 60 + soon.getMinutes());
  const seed = { fn: (a) => { try { localStorage.setItem("lumevina_account", JSON.stringify({ email: "test@example.test", name: "Test Person" })); localStorage.setItem("lumevina_bookings", JSON.stringify(a.bookings)); } catch (e) { /* private mode */ } }, arg: { bookings: [farB, soonB] } };

  console.log("== cancelling ==");
  let p = await newPage("/index.html?preview=v4", seed);
  await p.evaluate(() => window.LumevinaAccount.open()); await settle(p, 900);   // My Profile (a phone's menu tile does the same)
  const rows = await p.$$eval(".acct-booking", (a) => a.map((l) => ({ what: l.querySelector(".acct-bk-what").textContent, cancel: !!l.querySelector(".acct-bk-cancel") })));
  ok("My Profile lists both appointments, each with Cancel", rows.length === 2 && rows.every((r) => r.cancel), JSON.stringify(rows));
  const dlg = async () => p.evaluate(() => { const m = document.querySelector(".pol-modal"); return m ? { kick: m.querySelector(".pol-kick").textContent, title: m.querySelector(".pol-title").textContent, what: (m.querySelector(".pol-what") || {}).textContent || "", list: Array.from(m.querySelectorAll(".pol-list li")).map((l) => l.textContent), amount: m.querySelector(".pol-amount").textContent, go: m.querySelector(".pol-go").textContent, keep: m.querySelector(".pol-keep").textContent } : null; });
  // they are listed by time: the one in three hours first, the one days away second
  const LATE = ".acct-booking:nth-child(1) .acct-bk-cancel", FAR = ".acct-booking:nth-child(2) .acct-bk-cancel";
  await p.click(FAR); await settle(p, 300);
  let d = await dlg();
  ok("Cancel on an appointment days away shows the policy first (not just a second tap)", !!d, "no dialog");
  ok("it says cancelling is free right now", d && d.kick === "Before you cancel it" && d.title === "Cancelling is free right now", JSON.stringify(d && [d.kick, d.title]));
  ok("it shows the policy, including the 50% charge inside 24 hours", d && d.list.length === 4 && /up to 24 hours before it at no charge/.test(d.list[0]) && /Less than 24 hours before/.test(d.list[1]) && /50% of the service price is charged to your card on file/.test(d.list[1]) && /deposit you paid counts toward it/.test(d.list[1]), JSON.stringify(d && d.list));
  ok("and what it means for this one: no charge, the $50 deposit carries over", d && /No charge for this one\. Your \$50 deposit carries over to a new date this month\./.test(d.amount), d && d.amount);
  ok("the buttons are Cancel my appointment and Keep my appointment", d && d.go === "Cancel my appointment" && d.keep === "Keep my appointment", JSON.stringify(d && [d.go, d.keep]));
  await p.click(".pol-keep"); await settle(p, 300);
  ok("Keep my appointment leaves it as it was", (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings")).length)) === 2 && (await p.$$(".pol-modal")).length === 0);
  await p.click(FAR); await settle(p, 300);
  await p.keyboard.press("Escape"); await settle(p, 300);
  ok("Escape also keeps it, and leaves My Profile open behind it", (await p.$$(".pol-modal")).length === 0 && (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings")).length)) === 2 && await p.isVisible(FAR));
  await p.click(LATE); await settle(p, 300);
  d = await dlg();
  ok("Cancel on one less than 24 hours away says the charge is coming", d && d.kick === "Less than 24 hours away" && d.title === "Cancelling now has a charge", JSON.stringify(d && [d.kick, d.title]));
  ok("with the same policy lines", d && d.list.length === 4 && /50% of the service price/.test(d.list[1]));
  ok("and the exact amount: $50, which is 50% of the $200 service ($100) less the $50 deposit", d && /You'll be charged \$50 to your card on file: 50% of the \$200 service price \(\$100\), less your \$50 deposit, which is kept\./.test(d.amount), d && d.amount);
  ok("the button says what it costs", d && d.go === "Cancel and pay $50", d && d.go);
  await p.click(".pol-keep"); await settle(p, 300);
  ok("Keep leaves this one too", (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings")).length)) === 2);
  await p.click(LATE); await settle(p, 300); await p.click(".pol-go"); await settle(p, 500);
  const left = await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings")).map((b) => b.order));
  ok("confirming cancels it, and only it", JSON.stringify(left) === JSON.stringify(["LUM-FAR"]), JSON.stringify(left));
  ok("it says what happened, with the charge (the demo charges nothing real)", /As the policy says/.test(await p.$$eval('.acct-none[role="status"]', (a) => a.map((x) => x.textContent).join(" "))), await p.$$eval('.acct-none[role="status"]', (a) => a.map((x) => x.textContent).join(" ")));
  await p.click(".acct-booking .acct-bk-cancel"); await settle(p, 300); await p.click(".pol-go"); await settle(p, 500);
  ok("the one days away goes the same way, only after Cancel my appointment", (await p.evaluate(() => JSON.parse(localStorage.getItem("lumevina_bookings")).length)) === 0);
  ok("nothing in My Profile says the deposit is non-refundable any more (it carries over)", !/non-refundable/.test(fs.readFileSync(path.join(ROOT, "js", "account.js"), "utf8").split("\n").filter((l) => /Tap again/.test(l)).join(" ")));
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  console.log("== rescheduling ==");
  const oneFar = { fn: seed.fn, arg: { bookings: [farB] } }, oneSoon = { fn: seed.fn, arg: { bookings: [soonB] } };
  p = await newPage("/index.html?preview=v4", oneFar);
  await p.evaluate(() => window.LumevinaBooking.startReschedule()); await settle(p, 600);
  d = await dlg();
  ok("Move it, more than 24 hours ahead: the policy first, and that it's free", d && d.title === "Moving it is free right now" && d.list.length === 4 && /50%/.test(d.list[1]) && /No charge for this one/.test(d.amount), JSON.stringify(d));
  ok("the button carries on to the new time", d && d.go === "Continue and pick a new time", d && d.go);
  await p.click(".pol-keep"); await settle(p, 400);
  ok("Keep my appointment leaves the booking window closed and the appointment as it was", await p.evaluate(() => document.querySelector(".booking-modal").getAttribute("aria-hidden") !== "false" && JSON.parse(localStorage.getItem("lumevina_bookings")).length === 1));
  await p.evaluate(() => window.LumevinaBooking.startReschedule()); await settle(p, 500); await p.click(".pol-go"); await settle(p, 900);
  const note = await p.evaluate(() => { const n = document.querySelector(".booking-reschedule-note"); return { shown: !n.hidden, text: n.textContent.replace(/\s+/g, " ").trim(), open: document.querySelector(".booking-modal").getAttribute("aria-hidden") === "false" }; });
  ok("then the move's own window opens, and says it again: free more than 24 hours ahead, 50% inside it", note.open && note.shown && /more than 24 hours ahead is free/.test(note.text) && /less than 24 hours before, 50% of the service price/.test(note.text), note.text);
  await p.context().close();
  p = await newPage("/index.html?preview=v4", oneSoon);
  await p.evaluate(() => window.LumevinaBooking.startReschedule()); await settle(p, 600);
  d = await dlg();
  ok("Move it, less than 24 hours ahead: the charge first, with its amount", d && d.title === "Rescheduling now has a charge" && /You'll be charged \$50 to your card on file/.test(d.amount) && d.list.length === 4, JSON.stringify(d));
  ok("and that it's charged when the new time is confirmed", await p.evaluate(() => /charged once you confirm the new time/.test(document.querySelector(".pol-modal").textContent)));
  await p.context().close();

  console.log("== the live manage window (the code) ==");
  const manage = fs.readFileSync(path.join(ROOT, "js", "manage.js"), "utf8"), policy = fs.readFileSync(path.join(ROOT, "js", "policy.js"), "utf8");
  ok("Move it and Cancel it both show the policy first, late or not", /P\.confirmChange\(\{ action: "reschedule", late: late/.test(manage) && /P\.confirmChange\(\{ action: "cancel", late: late, saturday: !!v\.saturday/.test(manage) && !/P\.confirmLate/.test(manage));
  ok("a Saturday cancellation says it is a Saturday appointment, and charges", /o\.saturday \? "A Saturday appointment"/.test(policy));
  ok("the policy lines are one list for every case: 24 hours free, then 50% (a deposit counts), no-shows 50%, one move", /up to 24 hours before it at no charge/.test(policy) && /50% of the service price is charged to your card on file, and a deposit you paid counts toward it/.test(policy) && /No-shows are charged 50% of the service/.test(policy) && /moved once online/.test(policy));

  console.log("== each service's own deposit and forms ==");
  const settings = { deposits: { "new-client-consultation-acne": 75, "lumevina-custom-facial": 40 },
    forms: [{ id: "f_acne", title: "Acne history", kind: "intake", intro: "", sign: false, version: 1, questions: [{ id: "q1", type: "short", label: "How long have you had acne?", required: true }] }],
    formsFor: { "new-client-consultation-acne": ["f_acne"] } };
  const withSettings = { fn: (s) => { try { localStorage.setItem("lumevina_service_settings", JSON.stringify(s)); } catch (e) { /* private mode */ } }, arg: settings };
  p = await newPage("/index.html?preview=v4", withSettings);
  await p.evaluate(() => document.querySelector('.book-door[data-door="new"]').scrollIntoView({ block: "center" })); await settle(p, 600);
  await p.click('.book-door[data-door="new"]'); await settle(p, 800);
  await p.click('.fv-line:has-text("New Client Consultation + Treatment") .fv-book'); await settle(p, 1800);
  const card = await text(p, ".bkl-pick-meta");
  ok("from the first-visit list, the acne visit's card shows Evelyn's deposit ($75), not the menu's", /\$75 deposit/.test(card) && !/\$50 deposit/.test(card), card);
  const pickTime = async () => {
    // the first open day on the calendar, then its first time
    await p.evaluate(() => { const d = Array.from(document.querySelectorAll(".bkl-cal .cal-day:not(:disabled)")).filter((x) => !x.classList.contains("is-out"))[0]; if (d) d.click(); }); await settle(p, 500);
    await p.evaluate(() => { const t = document.querySelector(".bkl-times .slot-btn:not(:disabled)"); if (t) t.click(); }); await settle(p, 400);
    await p.click(".bkl-go"); await settle(p, 900);
  };
  await pickTime();
  ok("the booking asks that deposit: $75 due now", /Due now — deposit \$75\.00/.test(await p.$eval(".session-preview", (e) => e.innerText.replace(/\s+/g, " "))), await p.$eval(".session-preview", (e) => e.innerText.replace(/\s+/g, " ")));
  await p.fill("#bk-name", "Test Person"); await p.fill("#bk-email", "test@example.test");
  await p.click(".booking-confirm"); await settle(p, 500);
  const forms = await p.evaluate(() => { const b = document.querySelector(".booking-forms, .consent-forms, [class*=forms]"); return { text: document.querySelector(".booking-consent-view").textContent.replace(/\s+/g, " "), btn: !!document.querySelector(".booking-forms-go") }; });
  ok("the sign-off step asks for the form she set for this service, by name", /Evelyn asks for one form with this treatment: Acne history/.test(forms.text) && forms.btn, forms.text.slice(0, 220));
  await p.check(".consent-terms"); await p.fill("#bk-consent-sign", "Test Person");
  await p.click(".booking-consent-continue"); await settle(p, 300);
  ok("and won't go on until it's filled in", /fill in your form/.test(await text(p, ".booking-consent-status")) && await p.evaluate(() => document.querySelector(".booking-pay-view").hidden), await text(p, ".booking-consent-status"));
  await p.click(".booking-forms-go"); await settle(p, 600);
  await p.fill(".vf-modal textarea, .vf-modal input[type=text]", "Two years"); await p.click(".vf-modal button[type=submit]"); await settle(p, 500);
  await p.evaluate(() => { const o = document.querySelector(".vf-modal .btn"); if (o && /Done/.test(o.textContent)) o.click(); }); await settle(p, 400);
  await p.click(".booking-consent-continue"); await settle(p, 600);
  ok("once filled in, it carries on to the deposit: $75", await p.evaluate(() => !document.querySelector(".booking-pay-view").hidden && /\$75\.00/.test(document.querySelector(".booking-deposit-amt").textContent)), await p.evaluate(() => document.querySelector(".booking-deposit-amt").textContent));
  await p.context().close();
  // a Last-Minute Opening books at the service's own deposit too
  const day = new Date(); day.setDate(day.getDate() + 3); while (day.getDay() < 2) day.setDate(day.getDate() + 1);
  const opening = { fn: (a) => { try { localStorage.setItem("lumevina_service_settings", JSON.stringify(a.s)); localStorage.setItem("lumevina_flash", JSON.stringify({ on: true, banner: false, offers: [{ id: "fo1", dayKey: a.day, slot: 13 * 60 + 15, services: ["lumevina-custom-facial"], audience: "all", incentive: { type: "price", value: 185, label: "" } }] })); } catch (e) { /* private mode */ } }, arg: { s: settings, day: keyOf(day) } };
  p = await newPage("/index.html?preview=v4", opening);
  await p.click(".flash-go"); await settle(p, 900);
  const pv = await p.$eval(".session-preview", (e) => e.innerText.replace(/\s+/g, " "));
  ok("a Last-Minute Opening books at that service's deposit ($40), with the flash price", /Total \$185\.00/.test(pv) && /Due now — deposit \$40\.00/.test(pv) && /Due in person at your visit \$145\.00/.test(pv), pv);
  ok("no page errors", p.errs.length === 0, p.errs.join("; "));
  await p.context().close();

  await browser.close();
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
