/* Money and Shop of the owner console in a real page: money.js and settings.js.

   node sites/core/test/console-settings.mjs              every walk
   node sites/core/test/console-settings.mjs "refund"     only the walks with this in their name

   What it shares with the walks of the other files is in console-kit.mjs. */

import assert from "node:assert/strict";
import fs from "node:fs";

import { run, walk } from "./console-kit.mjs";

const PHONE = { width: 390 };
const DESK = { width: 1440 };
const usd = (cents) => (cents < 0 ? "-" : "") + "$" + (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Opens a screen the way a link does. */
async function go(s, route) {
  await s.page.evaluate((to) => { location.hash = "#/" + to; }, route);
  await s.page.waitForTimeout(120);
  await s.quiet();
}

/* The figures of every table on the page: [{ caption, head, rows: [[text]] }] */
const tables = (s) => s.page.evaluate(() => Array.from(document.querySelectorAll(".k-table")).map((table) => ({
  caption: table.caption ? table.caption.textContent : "",
  head: Array.from(table.querySelectorAll("thead th")).map((cell) => cell.textContent),
  rows: Array.from(table.querySelectorAll("tbody tr")).map((row) => Array.from(row.children).map((cell) => cell.textContent))
})));
const cents = (text) => Math.round(Number(text.replace(/[$,]/g, "")) * 100);

/* The person at the screen becomes somebody who works here. Somebody else has to be the owner first. */
async function becomeStaff(s, resourceId) {
  const own = (await s.core("staff")).rows.find((row) => row.you);
  assert.equal((await s.core("staff.save", { email: "second@example.com", name: "Second", role: "owner" })).ok, true);
  assert.equal((await s.core("staff.save", { id: own.id, role: "staff", resourceId })).ok, true);
  await s.page.reload();
  await s.page.locator("#console[data-stage=open] .k-page").first().waitFor();
  await s.quiet();
}

/* ---------- Money ---------- */

walk("money: the sentence is the core's own, and every table adds up to it", async (t) => {
  for (const shop of ["barber", "carcare", "restaurant", "spa"]) {
    const s = await t.open({ shop, ...PHONE });
    await go(s, "money");
    const today = await s.core("money", { from: "2027-01-05", to: "2027-01-05" });
    assert.ok(today.ok);
    const say = await s.page.locator(".k-figures").textContent();
    if (today.takenCents) assert.ok(say.startsWith("Tuesday so far: " + usd(today.takenCents) + " taken."), shop + ": " + say);
    else assert.equal(say, "Nothing taken yet today.");
    await s.tap("This month");
    const month = await s.core("money", { from: "2027-01-01", to: "2027-01-05" });
    await s.sees(usd(month.takenCents));
    const seen = await tables(s);
    assert.ok(seen.some((table) => table.caption === "By day"), shop);
    assert.ok(seen.some((table) => table.caption === "How it was paid"), shop);
    for (const table of seen) {
      const total = table.rows[table.rows.length - 1];
      assert.equal(total[0], "Total");
      table.head.forEach((word, i) => {
        if (!["Taken", "Tips", "Went back"].includes(word)) return;
        const sum = table.rows.slice(0, -1).reduce((all, row) => all + cents(row[i] || "0"), 0);
        assert.equal(sum, cents(total[i]), shop + ", " + table.caption + ", " + word);
        assert.equal(cents(total[i]), { Taken: month.takenCents, Tips: month.tipsCents, "Went back": -month.refundsCents }[word]);
      });
    }
    await s.fits();
    await s.close();
  }
});

walk("money: picked dates, a wrong stretch, and a day with nothing in it", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "money");
  await s.tap("Pick dates");
  await s.fill("From", "2027-01-04");
  await s.fill("To", "2027-01-02");
  await s.tap("Show these days");
  await s.sees("The last day comes before the first one.");
  await s.fill("From", "2027-01-01");
  await s.tap("Show these days");
  await s.sees("Jan 1 to Jan 2");
  await s.fill("From", "2025-12-25");
  await s.fill("To", "2025-12-25");
  await s.tap("Show these days");
  await s.sees("Nothing was taken on");
  await s.fits();
  await s.close();
});

walk("money: a preview says Sample in the sentence and over every table", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE, change: (shop) => { shop.preview = true; } });
  await go(s, "money");
  assert.match(await s.page.locator(".k-figures").textContent(), /^Sample: Tuesday so far, \$/);
  for (const table of await tables(s)) assert.equal(table.head[0], "Sample", table.caption);
  await s.close();
});

walk("money on a desktop: the sentence at the left, the tables in the middle", async (t) => {
  const s = await t.open({ shop: "barber", ...DESK });
  await go(s, "money");
  await s.page.locator(".k-col--main .k-table").first().waitFor();
  assert.equal(await s.page.locator(".k-col--main .k-figures").count(), 0);
  await s.tap("This month");
  await s.page.locator(".k-col--main caption", { hasText: "By day" }).waitFor();
  await s.fits();
  await s.close();
});

walk("money: a long list of items is cut on a phone, opens whole, and adds up both ways", async (t) => {
  const s = await t.open({ site: "now-serving", ...PHONE });
  await go(s, "money");
  const day = await s.core("money", { from: "2027-01-05", to: "2027-01-05" });
  assert.ok(day.byLine.length > 12);
  const items = async () => (await tables(s)).find((table) => table.caption === "By item").rows;
  const adds = (rows) => assert.equal(rows.slice(0, -1).reduce((all, row) => all + cents(row[2]), 0), day.takenCents);
  const cut = await items();
  assert.ok(cut.some((row) => row[0] === day.byLine.length - 10 + " more"));
  adds(cut);
  await s.tap("Show all " + day.byLine.length);
  const whole = await items();
  assert.ok(whole.length > cut.length);
  adds(whole);
  await s.fits();
  await s.close();
});

/* ---------- payments and refunds ---------- */

walk("refund: a part, with a reason, one slip and one refund", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "payments");
  await s.tap("This month");
  const rows = (await s.core("payments", { from: "2027-01-01", to: "2027-01-05" })).rows;
  const row = rows.find((one) => one.leftCents > 1000 && one.who && !one.refundedCents);
  await s.page.locator("[data-row='" + row.id + "'] button").click();
  await s.quiet();
  await s.slab("Refund ");
  await s.quiet();
  // Too much, then nothing, then no reason: each said under its own box.
  await s.fill("How much goes back", String(row.leftCents / 100 + 1));
  await s.slab("Refund $");
  await s.sees("is the most.");
  await s.fill("How much goes back", "6.50");
  await s.slab("Refund $6.50");
  await s.sees("Write one line, for your own books.");
  await s.fill("Why?", "Uneven <b>left</b> side");
  await s.fits();
  await s.slab("Refund $6.50");
  await s.page.locator(".k-slip").waitFor();
  const slip = await s.slipText();
  assert.match(slip, /\$6\.50/);
  assert.match(slip, /<b>left<\/b>/);
  await s.fits();
  await s.page.waitForTimeout(700);
  await s.page.locator(".k-slip__go").dblclick();
  await s.sees("is left on this payment.");
  await s.fits();
  const after = (await s.core("payments", { from: "2027-01-01", to: "2027-01-05" })).rows.find((one) => one.id === row.id);
  assert.equal(after.refundedCents, 650);
  assert.equal(after.refunds.length, 1);
  await s.tap("Done");
  await go(s, "payment/" + row.id);
  await s.sees("Refunded $6.50 of " + usd(row.capturedCents) + ".");
  await go(s, "payments");
  await s.sees("-$6.50");
  await s.close();
});

walk("refund: less was left than the screen showed, and the slip says the new number", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  const row = (await s.core("payments", { from: "2027-01-01", to: "2027-01-05" })).rows.find((one) => one.leftCents > 1000 && !one.refundedCents);
  await go(s, "refund/" + row.id);
  await s.fill("Why?", "All of it");
  // Somebody else gives a part back while this page is open.
  assert.equal((await s.core("refund", { paymentId: row.id, amountCents: 500, reason: "First", expectCents: 500, idem: await s.page.evaluate(() => crypto.randomUUID()) })).ok, true);
  await s.slab("Refund ");
  await s.page.locator(".k-slip").waitFor();
  assert.ok((await s.slipText()).includes(usd(row.leftCents - 500)), await s.slipText());
  await s.charge();
  await s.tap("Done");
  const after = (await s.core("payments", { from: "2027-01-01", to: "2027-01-05" })).rows.find((one) => one.id === row.id);
  assert.equal(after.leftCents, 0);
  await go(s, "refund/" + row.id);
  await s.sees("Nothing is left to give back.");
  await s.close();
});

walk("a fee is given back through the slip", async (t) => {
  let done = 0;
  for (const shop of ["carcare", "spa", "barber"]) {
    const s = await t.open({ shop, ...PHONE });
    const range = { from: "2026-10-01", to: "2027-01-05" };
    let row = null;
    for (let page = 1, pages = 1; page <= pages && !row; page += 1) {
      const got = await s.core("payments", { ...range, page });
      pages = got.pages;
      row = got.rows.find((one) => ["fee_late_cancel", "fee_no_show"].includes(one.kind) && one.leftCents > 0);
    }
    if (row) {
      await go(s, "payment/" + row.id);
      await s.slab("Give back the " + usd(row.leftCents));
      await s.page.locator(".k-slip").waitFor();
      await s.fits();
      await s.charge("Give back " + usd(row.leftCents));
      await s.tap("Done");
      await s.sees("Refunded in full.");
      done += 1;
    }
    await s.close();
    if (done) break;
  }
  assert.equal(done, 1, "no shop has a fee that was paid");
});

walk("payments: the words over the list, and a payment by its own link", async (t) => {
  const s = await t.open({ shop: "spa", ...DESK });
  await go(s, "payments");
  await s.tap("This month");
  await s.tap("Refunded");
  await s.quiet();
  const gone = (await s.core("payments", { status: "refunded", from: "2027-01-01", to: "2027-01-05" })).total;
  if (!gone) await s.sees("Nothing was refunded.");
  await s.tap("At the bank");
  await s.sees("The bank isn't asking about any payment.");
  await s.tap("All");
  // From further back than a month, with nothing handed over.
  const old = (await s.core("payments", { from: "2026-10-01", to: "2026-11-15" })).rows[0];
  if (old) { await go(s, "payment/" + old.id); await s.sees(old.what); }
  await go(s, "payment/py_nothing");
  await s.sees("It isn't here any more.");
  await s.close();
});

walk("export: the file has the core's own lines", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "export");
  await s.fits();
  await s.page.waitForTimeout(750);
  const [file] = await Promise.all([s.page.waitForEvent("download"), s.slab("Download the payments")]);
  assert.match(file.suggestedFilename(), /\.csv$/);
  const text = fs.readFileSync(await file.path(), "utf8");
  const own = await s.core("export", { what: "payments", from: "2027-01-01", to: "2027-01-05" });
  assert.equal(text.replace(/^\ufeff/, ""), own.text.replace(/^\ufeff/, ""));
  await s.sees(file.suggestedFilename());
  await s.tap("Clients");
  await s.slabSays("Download the clients");
  assert.equal(await s.page.locator("input[type=date]").count(), 0);
  await s.close();
});

/* ---------- prices ---------- */

walk("prices: put one on the site, take it back, and a wrong one", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "shop");
  await s.tap("Prices and times");
  await s.tap("Skin fade");
  await s.sees("On the site now: $45.");
  await s.fill("Price", "abc");
  await s.slab("Put this on the site");
  await s.sees("Type an amount, like 13.50.");
  await s.fill("Price", "58");
  await s.slab("Put $58 on the site");
  await s.sees("On the site now: $58.");
  const price = async () => (await s.core("catalog.get")).config.services.find((one) => one.id === "fade").priceCents;
  assert.equal(await price(), 5800);
  await s.sees("It was $45.");
  await s.sees("Bookings already made keep their price.");
  await s.tap("Undo");
  await s.quiet();
  assert.equal(await price(), 4500);
  await s.fits();
  await s.close();
});

walk("prices: a name with a tag in it is only text, and a hidden service says so", async (t) => {
  const s = await t.open({ shop: "barber", ...DESK });
  await go(s, "prices");
  await s.tap("Kids cut");
  await s.fill("Name", "Kids <img src=x onerror=alert(1)> cut");
  await s.tap("Show it on the site");
  await s.slab("Take it off the site");
  await s.sees("Kids <img src=x onerror=alert(1)> cut");
  assert.equal(await s.page.locator("img[src=x]").count(), 0);
  await s.sees("Not on the site");
  assert.equal((await s.core("catalog.get")).config.services.find((one) => one.id === "kids").hidden, true);
  await s.close();
});

/* ---------- hours and days off ---------- */

walk("hours: a split day, who is outside of it, and the week of one person", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "hours");
  await s.tap("Friday");
  await s.tap("Add a second stretch");
  const set = (which, value) => s.page.locator("[data-stretch='d5-" + which + "'] input").fill(value);
  await set("0-0", "10:00");
  await set("0-1", "12:00");
  await set("1-0", "11:00");
  await set("1-1", "19:00");
  await s.slab("Put Friday's hours on the site");
  await s.sees("This starts before the first stretch is over.");
  await set("1-0", "14:00");
  await s.slab("Put Friday's hours on the site");
  await s.sees("outside these hours");
  await s.sees(/stays? booked unless you move/);
  await s.fits();
  await s.tap("Go back, change nothing");
  assert.deepEqual((await s.core("catalog.get")).config.hours[5], [[600, 1140]]);
  await s.slab("Put Friday's hours on the site");
  await s.tap("Put these hours on the site");
  await s.sees("The new hours are on the site.");
  assert.deepEqual((await s.core("catalog.get")).config.hours[5], [[600, 720], [840, 1140]]);
  await s.tap("Undo");
  await s.quiet();
  assert.deepEqual((await s.core("catalog.get")).config.hours[5], [[600, 1140]]);
  await s.sees("10:00 AM to 7:00 PM");
  await s.seesNot("Not saved yet");
  // Ana works the shop's hours. One day changed writes her whole week out.
  await go(s, "hours/ana");
  await s.tap("Sunday");
  await s.tap("Open on Sundays");
  await s.slab("Put Sunday's hours on the site");
  await s.sees("Ana's hours are saved.");
  const own = (await s.core("catalog.get")).config.resources.find((one) => one.id === "ana").hours;
  assert.equal(Object.keys(own).length, 7);
  assert.deepEqual(own[2], [[600, 1140]]);
  assert.ok(own[0].length);
  await s.fits();
  await s.close();
});

walk("hours: other hours on one date, put on and taken off", async (t) => {
  const s = await t.open({ shop: "carcare", ...DESK });
  await go(s, "hours");
  await s.tap("Add");
  await s.tap("Put this day on the site");
  await s.sees("Pick a day.");
  await s.fill("Which day?", "2027-01-31");
  await s.tap("Put this day on the site");
  await s.sees("10:00 AM to 2:00 PM");
  assert.deepEqual((await s.core("catalog.get")).config.hoursOn["2027-01-31"], [[600, 840]]);
  await s.tap("Take off");
  await s.sees("has its usual hours again");
  assert.deepEqual((await s.core("catalog.get")).config.hoursOn, {});
  await s.close();
});

walk("days off: nobody is cancelled unseen", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "days-off");
  await s.slab("Take a day off");
  await s.sees("Pick a day.");
  await s.fill("From", "2027-01-08");
  await s.slab("Close Jan 8");
  await s.sees("booked then");
  await s.fits();
  await s.tap("Keep them, just stop new ones");
  await s.sees("Closed for everyone");
  assert.ok((await s.core("catalog.get")).config.closed.includes("2027-01-08"));
  await go(s, "shop");
  await s.sees("next Jan 8");
  await go(s, "days-off");
  await s.tap("Take off");
  await s.sees("is open again");
  assert.ok(!(await s.core("catalog.get")).config.closed.includes("2027-01-08"));
  await s.close();
});

/* ---------- people ---------- */

walk("people: somebody new, a wrong email, and somebody switched off", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "staff");
  await s.slab("Add someone");
  await s.fill("Name", "Maria Guadalupe Hernandez-Ortiz");
  await s.slab("Add Maria");
  await s.sees("Type an email.");
  await s.fill("Email", "not an email");
  await s.slab("Add Maria");
  await s.page.locator(".k-box__error:not([hidden])").first().waitFor();
  await s.fill("Email", "maria@example.com");
  await s.fits();
  await s.slab("Add Maria");
  await s.sees("Maria can sign in with maria@example.com now.");
  const find = async () => (await s.core("staff")).rows.find((one) => one.email === "maria@example.com");
  assert.equal((await find()).role, "staff");
  await s.tap("Maria Guadalupe");
  await s.tap("Switch Maria off");
  await s.sees("Switching Maria off signs Maria out now.");
  await s.tap("Switch Maria off");
  await s.sees("is signed out");
  assert.equal((await find()).active, false);
  await s.tap("Maria Guadalupe");
  await s.tap("Let Maria in again");
  await s.sees("can sign in again");
  assert.equal((await find()).active, true);
  // Nobody can switch themselves off here.
  await s.page.locator(".k-row", { hasText: "This is you" }).locator("button").first().click();
  await s.seesNot(/^Switch Owner off$/);
  await s.close();
});

/* ---------- rules ---------- */

walk("rules: the customer's sentence follows the boxes, and is what the site says after", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "rules");
  const words = () => s.page.locator("[data-words]").innerText();
  assert.match(await words(), /A \$20 deposit is charged now\./);
  await s.fill("Percent of the price", "25");
  assert.match(await words(), /A \$10 deposit is charged now\./);
  await s.fill("Hours before the visit", "48");
  assert.match(await words(), /2 days before your visit/);
  await s.fill("Percent of the price", "250");
  await s.slab("Put these rules on the site");
  await s.sees("Type a number from 1 to 100.");
  await s.fits();
  await s.fill("Percent of the price", "25");
  const promised = (await words()).split(/\n+/);
  await s.slab("Put these rules on the site");
  await s.sees("The new rules are on the site.");
  const rule = (await s.core("catalog.get")).config.policy;
  assert.equal(rule.depositPercent, 25);
  assert.equal(rule.cancelHours, 48);
  const said = await s.page.evaluate(async () => { const quote = await CoreConsole.app.core.quote({ kind: "booking", lines: [{ id: "cut" }] }); return quote.policy.sentences; });
  assert.deepEqual(promised, [said.now, said.later, said.cancel]);
  await s.tap("Undo");
  await s.quiet();
  assert.equal((await s.core("catalog.get")).config.policy.depositPercent, 50);
  await s.close();
});

walk("rules: another kind of rule, and a service with a rule of its own", async (t) => {
  for (const [shop, own] of [["restaurant", "dinner"], ["carcare", null], ["spa", "session"]]) {
    const s = await t.open({ shop, ...PHONE });
    await go(s, "rules");
    await s.seesNot("Fill in the numbers to see the words.");
    await s.tap("All of it");
    await s.slab("Put these rules on the site");
    await s.sees("The new rules are on the site.");
    assert.equal((await s.core("catalog.get")).config.policy.type, "prepay");
    await s.tap("Undo");
    await s.quiet();
    if (own) {
      await go(s, "rules/" + own);
      await s.seesNot("Fill in the numbers to see the words.");
      await s.fill("Hours before the visit", "30");
      await s.slab("Put this rule on the site");
      await s.sees("The new rules are on the site.");
      assert.equal((await s.core("catalog.get")).config.services.find((one) => one.id === own).policy.cancelHours, 30);
    }
    await s.fits();
    await s.close();
  }
});

/* ---------- codes, photos, messages, the rest ---------- */

walk("discount codes: a new one, a wrong one, one taken away and put back, and a deal", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  const codes = async () => (await s.core("catalog.get")).config.codes;
  await go(s, "discounts");
  await s.tap("Add a code");
  await s.fill("The word they type", "FIRST10");
  await s.slab("Add FIRST10");
  await s.sees("There is a code like that already.");
  await s.fill("The word they type", "slow15");
  await s.fill("Percent off", "15");
  await s.fits();
  await s.slab("Add SLOW15");
  await s.sees("SLOW15 works now.");
  assert.equal((await codes()).find((one) => one.code === "SLOW15").percent, 15);
  await s.tap("SLOW15");
  await s.tap("An amount");
  await s.fill("How much comes off", "7.50");
  await s.slab("Save SLOW15");
  await s.sees("$7.50 off everything");
  assert.equal((await codes()).find((one) => one.code === "SLOW15").cents, 750);
  const before = await codes();
  await s.tap("FIRST10");
  await s.tap("Take this code away");
  await s.sees("doesn't work anymore");
  await s.tap("Undo");
  await s.quiet();
  assert.equal((await codes()).length, before.length);
  await s.page.getByRole("button", { name: "Add a deal" }).click();
  await s.fill("What the customer sees", "Slow Tuesdays");
  for (const day of ["Monday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) await s.page.locator("label", { hasText: new RegExp("^" + day + "$") }).click();
  await s.page.locator("[data-name=from]").fill("10:00");
  await s.slab("Add Slow Tuesdays");
  await s.sees("Fill in both times, or neither.");
  await s.page.locator("[data-name=to]").fill("12:00");
  await s.slab("Add Slow Tuesdays");
  await s.sees("Tuesday, 10:00 AM to 12:00 PM");
  assert.deepEqual((await s.core("catalog.get")).config.deals[0].days, [2]);
  await s.fits();
  await s.close();
});

walk("messages, what is connected, who did what, photos: each says how it is", async (t) => {
  for (const shop of ["barber", "carcare", "restaurant", "spa"]) {
    const s = await t.open({ shop, ...PHONE });
    await go(s, "messages");
    const first = (await s.core("messages")).rows[0];
    await s.page.locator("[data-row='" + first.id + "'] button").first().click();
    await s.sees(first.text.split("\n")[0]);
    await s.fits();
    await go(s, "connected");
    await s.sees("Payments: a demo. Nothing is charged.");
    await s.sees("Reminders and holds were last checked");
    await s.fits();
    await go(s, "photos");
    await s.sees("A photo goes on the site from the client's own page");
    await s.core("catalog.save", { set: { closed: ["2027-02-01"] } });
    await go(s, "audit");
    await s.sees("Mon, Feb 1: closed");
    // One step is one row, though the core writes two.
    assert.equal(await s.page.getByText("changed prices or settings").count(), 1);
    await s.fits();
    await s.close();
  }
});

walk("shop: the rows say how things stand, and the demo starts over", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await go(s, "shop");
  for (const words of ["today 10 to 7", "50% to hold, 24 hours to cancel", "2 on", "Who did what", "This phone", "Close the shop for a day"]) await s.sees(words);
  await s.core("catalog.save", { set: { "services.fade.priceCents": 9900 } });
  await s.tap("Start the demo over");
  await s.sees("This puts the sample clients back and removes what you added.");
  await s.tap("Start the demo over");
  await s.sees("The demo is as it was at the start.");
  assert.equal((await s.core("catalog.get")).config.services.find((one) => one.id === "fade").priceCents, 4500);
  await s.close();
});

walk("the names other files link to open the right screen", async (t) => {
  const s = await t.open({ shop: "carcare", ...PHONE });
  for (const [name, words] of [["gifts", null], ["members", "Members"], ["import", "Bring in a client list"], ["station", "A counter or kitchen screen"]]) {
    await go(s, name);
    await s.page.waitForTimeout(200);
    await s.quiet();
    if (words) await s.sees(words);
    assert.ok((await s.page.locator(".k-page h1").count()) > 0, name);
  }
  await s.close();
});

/* ---------- somebody who works here ---------- */

walk("staff: their own tips and days off, and nothing of the owner's", async (t) => {
  const s = await t.open({ shop: "barber", ...PHONE });
  await becomeStaff(s, "ana");
  await go(s, "shop");
  const rows = await s.page.locator(".k-row__name").allTextContents();
  assert.deepEqual(rows, ["My visits and tips", "My days off", "This phone"]);
  assert.equal(await s.page.locator(".k-words a", { hasText: "Money" }).count(), 0);
  await s.tap("My visits and tips");
  const mine = await s.core("money.mine", { from: "2027-01-04", to: "2027-01-05" });
  await s.sees("This week: " + mine.visits + " visit");
  await s.sees(usd(mine.tipsCents));
  await s.fits();
  for (const name of ["money", "payments", "prices", "rules", "staff", "audit"]) {
    await go(s, name);
    await s.sees("Only the owner can do this.");
  }
  await go(s, "my-days-off");
  await s.slab("Take a day off");
  await s.sees("Pick a day.");
  // Somebody is booked that Friday, so the day is not theirs to take.
  await s.fill("Which day?", "2027-01-08");
  await s.slab("Take Jan 8 off");
  await s.sees("Ask the owner to move or cancel these.");
  await s.fits();
  await s.tap("Go back");
  let free = null;
  for (let day = 12; day < 31 && !free; day += 1) {
    const date = "2027-01-" + day;
    const got = await s.core("calendar", { from: date, to: date, resourceId: "ana" });
    if (got.resources[0].days[0].open.length && !got.bookings.some((one) => ["pending", "confirmed"].includes(one.status))) free = date;
  }
  free = free || "2027-02-05";
  await s.fill("Which day?", free);
  await s.slab("Take ");
  await s.sees("You are off");
  await s.tap("Take off");
  await s.sees("is open for bookings again");
  await s.close();
});

/* ---------- every screen, every shop, every size ---------- */

const SCREENS = ["money", "payments", "export", "prices", "shop", "hours", "days-off", "staff", "rules", "discounts", "photos", "messages", "connected", "audit"];
for (const shop of ["barber", "carcare", "restaurant", "spa"]) {
  walk("every screen fits: " + shop, async (t) => {
    const wrong = [];
    const s = await t.open({ shop, ...PHONE, change: (own) => { own.name = "Maria Guadalupe Hernandez-Ortiz and Daughters"; if (own.services && own.services[0]) own.services[0].name = "Skin fade with a hot towel, a beard trim and Supercalifragilisticexpialidocious oil"; } });
    for (const [width, height, root] of [[360, 800, 0], [360, 800, 32], [768, 1024, 0], [1024, 768, 0], [1440, 900, 0]]) {
      await s.resize(width, height, root);
      for (const name of SCREENS) {
        await go(s, name);
        try { await s.fits(); } catch (err) { wrong.push(name + " at " + width + (root ? " with large text" : "") + ": " + Array.from(err.actual || [err.message]).join(" / ")); }
      }
    }
    assert.deepEqual(wrong, []);
    await s.close();
  });
}

await run(import.meta.url);
