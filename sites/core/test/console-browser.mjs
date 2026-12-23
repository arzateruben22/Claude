/* The owner console in a real page: Chromium, the shops of shops.mjs, the demo's own data on Tuesday, January 5, 2027.

   node sites/core/test/console-browser.mjs              every walk
   node sites/core/test/console-browser.mjs "tip"        only the walks with this in their name

   The walks of the other files of the console are in test/console-<file>.mjs. What they share is console-kit.mjs. */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { CORE, start } from "./harness.mjs";
import { all } from "./shops.mjs";
import { run, walk } from "./console-kit.mjs";
import "../engine.js";
import "../seed.js";
import "../console/console.js";

const { plan, palette, top, step, openings, prep, firstName, lastName, centsOf } = globalThis.CoreConsole;
const names = (made) => made.words.map((word) => word.say).join(" ");
const REST = " Clients Money Shop";

/* ---------- without a page ---------- */

walk("plan: the first words of the seven kinds of shop", async () => {
  const cut = { id: "cut", name: "Cut", minutes: 30 };
  const taco = { id: "taco", name: "Taco", priceCents: 300 };
  const order = { leadMinutes: 10 };
  const kinds = [
    [{ queue: { lanes: [{ id: "paid" }] }, items: [taco], order, services: [cut] }, "Line Codes", "line", "Scan a code"],
    [{ items: [taco], order }, "Orders Sold out", "orders", "Start {number}"],
    [{ items: [taco], order, services: [{ id: "cater", mode: "day" }] }, "Orders Sold out", "orders", "Start {number}"],
    [{ items: [taco], order, services: [{ id: "dinner", mode: "table" }] }, "Tables Orders", "tables", "Seat {party}, {count}"],
    [{ services: [{ id: "dinner", mode: "table" }] }, "Tables Calendar", "tables", "Seat {party}, {count}"],
    [{ resources: [{ id: "v", kind: "van" }], services: [cut] }, "Stops Calendar", "stops", "On my way to {who}"],
    [{ resources: [{ id: "s", kind: "session" }], services: [{ id: "s", mode: "session" }] }, "Today Calendar", null, "Check in {who}, {places}"],
    [{ resources: [{ id: "b", kind: "bay" }], services: [{ id: "p", mode: "days" }] }, "Today Calendar", null, "Check in {car}"],
    [{ resources: [{ id: "a", kind: "staff" }], services: [cut] }, "Today Calendar", null, "Check in {who}"],
    // A barber who sells a jar of clay still opens on the day.
    [{ resources: [{ id: "a", kind: "staff" }], services: [cut], items: [taco], order }, "Today Calendar", null, "Check in {who}"]
  ];
  for (const [shop, words, file, first] of kinds) {
    const made = plan(shop);
    assert.equal(names(made), words + REST);
    assert.deepEqual(made.files, file ? [file] : []);
    assert.equal(made.slab[0], first);
  }
  assert.ok(plan(globalThis.CoreEngine.normalize(all.carcare())).also.includes("today"), "a wash that also takes bookings has them one tap away");
});

walk("palette: every shop in sites/ can be read, in light and dim", async () => {
  const root = path.resolve(CORE, "..");
  const seen = [];
  for (const name of fs.readdirSync(root)) {
    const file = path.join(root, name, "shop.js");
    if (!fs.existsSync(file)) continue;
    const box = {};
    try { new Function("window", "self", "globalThis", fs.readFileSync(file, "utf8"))(box, box, box); } catch (err) { console.log("      " + name + ": shop.js could not be read: " + err.message); continue; }
    if (!box.SHOP) continue;
    const made = palette(box.SHOP.console);
    seen.push(name);
    if (made.warnings.length) console.log("      " + name + ": " + made.warnings.join(". "));
    readable(made);
  }
  console.log("      " + seen.length + " shops: " + seen.join(", "));
});

function readable(made) {
  for (const set of [made, made.dim]) {
    assert.ok(set.contrast.ink >= 7, "ink " + JSON.stringify(set));
    assert.ok(set.contrast.soft >= 4.5, "soft " + JSON.stringify(set));
    assert.ok(set.contrast.alert >= 4.5, "alert " + JSON.stringify(set));
    assert.ok(set.contrast.button >= 4.5, "button " + JSON.stringify(set));
    assert.equal(set.edge, set.contrast.edge < 3);
  }
}

walk("palette: whatever a shop gives, the page can be read", async () => {
  for (const wanted of [null, {}, { ground: "#000", ink: "#111", accent: "#222" }, { ground: "#fff", ink: "#ddd", accent: "#eee" }, { ground: "red", accent: "url(x)" }, { ground: "#FFF", ink: "#000", accent: "#777" }]) readable(palette(wanted));
  assert.equal(palette({ ground: "#223344" }).warnings.length, 1);
  assert.equal(palette({ ground: "#ffffff", ink: "#101010", accent: "#A8E6FF" }).onAccent, "#101010");
});

walk("top: who stands at the top of the day", async () => {
  const at = 1000 * 60000;
  const row = (id, status, from, minutes, resourceId) => ({ id, status, start: at + from * 60000, end: at + (from + minutes) * 60000, resourceId: resourceId || "ana" });
  const day = (...bookings) => ({ bookings });
  assert.deepEqual(top(day(), null, at), { ids: [], chosen: null });
  assert.deepEqual(top(day(row("a", "done", -60, 30), row("b", "confirmed", 16, 30), row("c", "confirmed", 60, 30)), null, at), { ids: ["b"], chosen: "b" });
  assert.deepEqual(top(day(row("a", "arrived", -30, 60), row("b", "confirmed", 11, 30)), null, at), { ids: ["a"], chosen: "a" });
  assert.deepEqual(top(day(row("a", "arrived", -30, 60), row("b", "confirmed", 10, 30)), null, at), { ids: ["a", "b"], chosen: "a" });
  assert.deepEqual(top(day(row("a", "arrived", 0, 60), row("b", "arrived", 45, 30)), null, at), { ids: ["a", "b"], chosen: "a" });
  assert.deepEqual(top(day(row("a", "arrived", 0, 60, "ben"), row("b", "confirmed", 45, 30)), "ana", at), { ids: ["b"], chosen: "b" });
});

walk("step: what the slab says next", async () => {
  const shop = { resources: [{ id: "van", kind: "van" }, { id: "ana", kind: "staff" }] };
  const says = (row, told) => step(shop, { name: "Danny Orozco", resourceId: "ana", lines: [{ qty: 1 }], ...row }, { told }).say;
  assert.equal(says({ status: "confirmed" }), "Check in Danny");
  assert.equal(says({ status: "arrived", dueCents: 3250 }), "Check out Danny, $32.50");
  assert.equal(says({ status: "arrived", dueCents: 0 }), "Finish Danny");
  assert.equal(says({ status: "done", dueCents: 0 }), "Book Danny again");
  assert.equal(says({ status: "confirmed", mode: "table", name: "Ana Rivera", partySize: 4 }), "Seat Rivera, 4");
  assert.equal(says({ status: "arrived", mode: "table", resourceName: "Table 6" }), "Table 6 is clear");
  assert.equal(says({ status: "confirmed", resourceId: "van", name: "Kim Lee" }), "On my way to Kim");
  assert.equal(says({ status: "confirmed", resourceId: "van" }, ["on_the_way"]), "I’m here");
  assert.equal(says({ status: "confirmed", mode: "session", name: "Araceli", lines: [{ qty: 2 }] }), "Check in Araceli, 2 places");
  assert.equal(says({ status: "confirmed", mode: "days", vehicle: { model: "Tacoma" } }), "Check in the Tacoma");
  assert.equal(says({ status: "arrived", mode: "days", name: "Victor D", dueCents: 75000 }), "Tell Victor it’s ready");
  assert.equal(says({ status: "arrived", mode: "days", name: "Victor D", dueCents: 75000 }, ["ready"]), "Check out Victor, $750.00");
  assert.equal(says({ status: "confirmed", name: "Sample client 1" }), "Check in client 1");
  assert.equal(says({ status: "confirmed", name: "" }), "Check in the walk-in");
  assert.equal(step(shop, { status: "cancelled" }), null);
});

walk("names, amounts, openings and what to prepare", async () => {
  assert.equal(firstName("Maria Guadalupe Hernandez-Ortiz"), "Maria");
  assert.equal(lastName("Kofi R."), "Kofi R.");
  assert.equal(lastName("Prince"), "Prince");
  assert.deepEqual(["13", "13.5", "$1,300.00", "-5", "", "abc", "1.234"].map(centsOf), [1300, 1350, 130000, -500, null, null, null]);
  const at = (minutes) => minutes * 60000;
  const calendar = { resources: [{ id: "ana", kind: "staff", name: "Ana", days: [{ date: "d", open: [{ start: at(600), end: at(720) }] }] }], bookings: [{ resourceId: "ana", start: at(630), end: at(660), status: "confirmed" }], blocks: [{ resourceId: "ana", start: at(700), end: at(720) }] };
  assert.deepEqual(openings(calendar, "d", at(607), 20).map((one) => [one.start / 60000, one.minutes]), [[610, 20], [660, 40]]);
  const shop = { items: [{ id: "plate", prep: [{ id: "tri-tip", name: "tri-tip", unit: "lb", each: 0.1, round: 0.1 }] }] };
  assert.equal(prep(shop, [], [{ status: "received", lines: [{ id: "plate", qty: 57 }] }])[0].amount.toFixed(1), "5.7");
});

/* ---------- a day at the shop ---------- */

/* The sample day may change, so the walks look for somebody who fits: here, something due, and a card on file. */
async function ready(shop) {
  const today = await shop.core("today");
  const open = today.bookings.filter((row) => ["arrived", "confirmed"].includes(row.status) && row.dueCents > 0).sort((a, b) => a.start - b.start || 0);
  for (const row of open.sort((a, b) => (b.status === "arrived") - (a.status === "arrived"))) {
    const found = await bill(shop, row.id);
    if (!found.card || !found.card.mayCharge) continue;
    if (row.status === "confirmed") await shop.core("booking.status", { id: row.id, status: "arrived" });
    await shop.page.evaluate((id) => CoreConsole.app.go("visit", id), row.id);
    await shop.quiet();
    const brand = found.card.brand[0].toUpperCase() + found.card.brand.slice(1);
    return { id: row.id, name: row.name, first: firstName(row.name), staff: row.resourceName, due: found.dueCents, card: brand + " " + found.card.last4, paidBefore: found.paid.length };
  }
  throw new Error("nobody in the sample day has a card on file and something due");
}
const cash = (cents) => "$" + (cents / 100).toFixed(2);
const bill = async (shop, id) => shop.core("checkout.get", { bookingId: id });

walk("sign in: the wrong PIN, then the right one", async (t) => {
  const shop = await t.open({ shop: "barber", signIn: false });
  await shop.fits();
  await shop.page.locator("#k-pin").fill("1111");
  await shop.page.getByRole("button", { name: "Open the console" }).click();
  await shop.sees("That’s not the PIN. It’s 2468.");
  await shop.signIn("2468");
  const slab = await shop.page.locator(".k-slab__go").innerText();
  assert.equal(await shop.page.title(), "Today, Test Barbers");
  await shop.page.reload();
  await shop.quiet();
  await shop.slabSays(slab);
});

walk("check someone in, undo it, and the slab rests in between", async (t) => {
  const shop = await t.open({ shop: "spa" });
  const today = await shop.core("today");
  // Whoever is here already is finished, so that the slab is about the next one.
  for (const row of today.bookings.filter((one) => one.status === "arrived")) await shop.core("booking.status", { id: row.id, status: "done" });
  await shop.page.evaluate(() => CoreConsole.app.reload(true));
  const now = await shop.page.evaluate(() => CoreConsole.app.now());
  const next = today.bookings.filter((one) => one.status === "confirmed" && one.end > now).sort((a, b) => a.start - b.start)[0];
  const who = firstName(next.name);
  await shop.slabSays("Check in " + who);
  await shop.page.waitForTimeout(750);
  // A double tap checks in and does not check out.
  await shop.page.locator(".k-slab__go").dblclick();
  await shop.sees(who + " is checked in.");
  await shop.slabSays((next.dueCents ? "Check out " : "Finish ") + who);
  assert.match(await shop.route(), /today/);
  await shop.tap("Undo");
  await shop.slabSays("Check in " + who);
  assert.equal((await shop.core("today")).bookings.find((row) => row.id === next.id).status, "confirmed");
  await shop.slab("Check in " + who);
  await shop.slabSays((next.dueCents ? "Check out " : "Finish ") + who);
  await shop.tap("Other");
  await shop.tap("Undo check-in");
  await shop.slabSays("Check in " + who);
});

walk("check out with the card on file, three taps", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.sees("How are they paying?");
  await shop.tap("on file");
  const slip = await shop.slipText();
  for (const words of ["Charge " + who.name, cash(due), "Demo. Nothing will be charged."]) assert.ok(slip.includes(words), slip);
  const place = await shop.page.evaluate(() => { const box = document.querySelector(".k-slip__back").getBoundingClientRect(); return [box.top, box.bottom]; });
  assert.deepEqual(place.map(Math.round), [700, 772], "Go back stands where the slab was");
  await shop.charge("Charge " + who.card + " " + cash(due));
  await shop.sees(/^Paid\./);
  await shop.fits();
  const after = await bill(shop, id);
  assert.deepEqual([after.dueCents, after.paid.length, after.status], [0, who.paidBefore + 1, "done"]);
  await shop.tap("Done");
  await shop.slabSays("Book " + first + " again");
});

walk("a double tap on the way to a charge moves no money", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.quiet();
  const row = shop.page.locator(".k-row__hit", { hasText: "on file" });
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  for (let i = 0; i < 5; i += 1) { await shop.page.mouse.click(box.x + 100, box.y + box.height / 2); await shop.page.waitForTimeout(60); }
  assert.equal((await bill(shop, id)).dueCents, due);
  if (await shop.page.locator("dialog[open]").count()) await shop.tap("Go back, charge nothing");
  // And straight on the button that charges, the moment it is there.
  await shop.page.evaluate(() => {
    new MutationObserver((_, watcher) => { const go = document.querySelector(".k-slip__go"); if (!go) return; watcher.disconnect(); for (const ms of [0, 50, 200, 450]) setTimeout(() => go.click(), ms); }).observe(document.getElementById("console"), { childList: true, subtree: true });
  });
  await row.click();
  await shop.page.waitForTimeout(700);
  assert.equal((await bill(shop, id)).dueCents, due);
  await shop.tap("Go back, charge nothing");
  assert.equal((await bill(shop, id)).paid.length, who.paidBefore);
});

walk("pressing the charge button twice charges once", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("on file");
  await shop.page.locator(".k-slip__go").waitFor();
  await shop.page.waitForTimeout(700);
  await shop.page.evaluate(() => { const button = document.querySelector(".k-slip__go"); button.click(); button.click(); button.click(); });
  await shop.sees(/^Paid\./);
  const after = await bill(shop, id);
  assert.equal(after.paid.length, who.paidBefore + 1);
  assert.equal(after.dueCents, 0);
});

walk("cash, with a tip typed in and change", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("Type it in");
  await shop.fill("Tip", "abc");
  await shop.tap("Add this tip");
  await shop.sees("Type an amount, like 13.50.");
  await shop.fill("Tip", "4.50");
  await shop.tap("Add this tip");
  await shop.sees("$4.50");
  await shop.tap("Cash");
  const all = due + 450;
  // A twenty more than they need, in whole notes.
  const given = Math.ceil(all / 2000) * 2000;
  await shop.tap("$" + given / 100);
  await shop.sees("Give back " + cash(given - all));
  await shop.charge("I have " + cash(all) + " in cash");
  await shop.sees("Paid. " + cash(all));
  const after = await bill(shop, id);
  assert.deepEqual([after.dueCents, after.paid.at(-1).tipCents, after.paid.at(-1).mode], [0, 450, "cash"]);
});

walk("split: part in cash, the rest on the reader", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("Split it");
  await shop.fill("How much now?", "900");
  await shop.tap("Pay this part");
  await shop.sees("That’s all of it. " + cash(due) + " is due.");
  await shop.fill("How much now?", "5");
  await shop.tap("Pay this part");
  await shop.tap("Cash");
  await shop.charge("I have $5.00 in cash");
  await shop.tap("Done");
  await shop.sees(cash(due - 500) + " due");
  await shop.tap("Card reader");
  await shop.charge("The reader took " + cash(due - 500));
  await shop.sees(/^Paid\./);
  assert.equal((await bill(shop, id)).dueCents, 0);
});

walk("a card that is not on file any more charges nothing and says what to do", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await forgetCards(shop);
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("on file");
  await shop.charge();
  await shop.sees(/Nothing was charged/);
  await shop.fits();
  const after = await bill(shop, id);
  assert.equal(after.dueCents, due);
  await shop.tap("Go back");
  await shop.sees("How are they paying?");
});

/* What is sample never goes to the payment service. With the flag gone the demo's stand-in for it is asked, and it
   knows none of these cards. */
async function forgetCards(shop) {
  const changed = await shop.page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => /:v\d+$/.test(name));
    const text = localStorage.getItem(key);
    localStorage.setItem(key, text.replaceAll('"sample":true', '"sample":false'));
    return text.includes('"sample":true');
  });
  assert.ok(changed, "the demo's rows were not found in this page's storage");
  await shop.page.reload();
  await shop.quiet();
}

walk("add something and take it off again", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("Add something");
  await shop.tap("Beard trim");
  const beard = (await bill(shop, id)).dueCents - due;
  assert.ok(beard > 0);
  await shop.sees(cash(due + beard) + " due");
  await shop.tap("Add something");
  await shop.tap("Something else");
  await shop.fill("What is it?", "<b>Clay</b>");
  await shop.fill("How much?", "18");
  await shop.tap("Put it on the bill");
  await shop.sees("Please use only letters in the name.");
  await shop.fill("What is it?", "Clay & comb");
  await shop.tap("Put it on the bill");
  await shop.sees("Clay & comb");
  await shop.sees(cash(due + beard + 1800) + " due");
  await shop.tap("Take off");
  await shop.sees(cash(due + 1800) + " due");
  assert.equal((await bill(shop, id)).dueCents, due + 1800);
});

walk("the tip screen: handed over, and no way around it", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("Ask " + first);
  await shop.sees("Add a tip for " + who.staff + "?");
  await shop.fits();
  const others = (await shop.core("today")).bookings.map((row) => row.name).filter((name) => name && name !== who.name);
  const nothing = async () => { const text = await shop.text(); for (const word of others.concat("Clients", "Money", "Today")) assert.ok(!text.includes(word), "the customer can read " + word); };
  await nothing();
  await shop.page.goBack();
  await shop.page.waitForTimeout(200);
  await shop.sees("Add a tip for " + who.staff + "?");
  await nothing();
  await shop.tap("18%");
  await shop.sees("Thanks. Hand the phone back to " + who.staff + ".");
  await shop.page.reload();
  await shop.sees(first + " left an 18% tip. Nothing is charged yet.");
  await nothing();
  await shop.page.evaluate(() => { location.hash = "#/clients"; });
  await shop.page.waitForTimeout(200);
  await nothing();
  await shop.page.goBack();
  await shop.page.waitForTimeout(200);
  await nothing();
  const tip = (await bill(shop, id)).tips.find((one) => one.percent === 18).cents;
  await digits(shop, "1111");
  await shop.sees("Not those. 4 tries left.");
  await digits(shop, "2468");
  await shop.sees("Check out " + first);
  await shop.sees(cash(tip) + ", 18%");
  assert.equal((await bill(shop, id)).dueCents, due, "nothing was charged");
  await shop.page.reload();
  await shop.quiet();
  await shop.sees(cash(tip) + ", 18%");
  await shop.tap("on file");
  await shop.charge("Charge " + who.card + " " + cash(due + tip));
  await shop.sees("Paid. " + cash(due + tip));
  assert.equal((await bill(shop, id)).paid.at(-1).tipCents, tip);
});

async function digits(shop, text) {
  for (const digit of text) await shop.page.locator(".k-key").filter({ hasText: digit }).click();
}

walk("five wrong tries sign the person out", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await shop.page.evaluate(() => CoreConsole.app.lock());
  for (let i = 0; i < 5; i += 1) { await digits(shop, "9999"); await shop.page.waitForTimeout(80); }
  await shop.sees("Who’s working?");
  assert.equal(await shop.page.evaluate(() => CoreConsole.app.core.staff.signedIn()), false);
});

walk("a hold: take part of it, or let it go", async (t) => {
  const shop = await t.open({ shop: "restaurant" });
  const row = (await shop.core("today")).bookings.find((one) => one.heldCents > 0 && one.status === "confirmed");
  await shop.page.evaluate((id) => CoreConsole.app.go("checkout", id), row.id);
  await shop.quiet();
  await shop.tap("Let go of the hold");
  await shop.charge("Let go of $" + (row.heldCents / 100).toFixed(2));
  await shop.sees(/hold was let go/);
  assert.equal((await bill(shop, row.id)).heldCents, 0);
  await shop.tap("Done");
  const next = (await shop.core("today")).bookings.find((one) => one.heldCents > 0 && one.status === "confirmed" && one.id !== row.id);
  await shop.page.evaluate((id) => CoreConsole.app.go("checkout", id), next.id);
  await shop.quiet();
  await shop.tap("Add something");
  await shop.tap("Something else");
  await shop.fill("What is it?", "Wine");
  await shop.fill("How much?", "30");
  await shop.tap("Put it on the bill");
  await shop.tap(/^From the/);
  const due = (await bill(shop, next.id)).dueCents;
  await shop.charge("Take $" + (Math.min(due, next.heldCents) / 100).toFixed(2) + " from the hold");
  await shop.sees(/^Paid\./);
  assert.equal((await bill(shop, next.id)).dueCents, Math.max(0, due - next.heldCents));
});

walk("a stop: Directions under the address, Other beside the slab", async (t) => {
  const shop = await t.open({ shop: "carcare", change: (one) => { one.seed = { ...one.seed, busy: 0.9, skip: ["full"] }; } }); // short jobs, so that somebody is still to come today
  const row = (await shop.core("today")).bookings.find((one) => one.status === "confirmed" && one.address);
  await shop.page.evaluate((id) => CoreConsole.app.go("visit", id), row.id);
  await shop.quiet();
  await shop.sees("Directions");
  await shop.tap("Other");
  await shop.sees("Running late");
});

walk("cancel late: the fee, and the way without one", async (t) => {
  const shop = await t.open({ shop: "barber" });
  // Somebody whose deposit the shop keeps, all of it.
  let row = null;
  let fee = 0;
  for (const one of (await shop.core("today")).bookings.filter((each) => each.status === "confirmed")) {
    const outcome = (await shop.core("booking.get", { id: one.id })).outcomes.cancelByClient;
    if (outcome.feeCents > 0 && outcome.fromDepositCents === outcome.feeCents && !outcome.refundCents) { row = one; fee = outcome.feeCents; break; }
  }
  assert.ok(row, "nobody in the sample day has a deposit to lose");
  const first = firstName(row.name);
  await shop.page.evaluate((id) => CoreConsole.app.go("visit", id), row.id);
  await shop.quiet();
  await shop.sees("The bill");
  await shop.tap("Other");
  await shop.sees("The shop keeps " + cash(fee) + ".");
  await shop.tap(first + " cancels");
  await shop.sees("Cancel " + first + (first.endsWith("s") ? "’" : "’s") + " visit. The shop keeps");
  await shop.fits();
  await shop.tap("Let the fee go");
  await shop.sees("You’re letting the fee go this time.");
  await shop.charge("Cancel and return " + cash(fee));
  await shop.sees(/^Canceled\./);
  const after = await shop.core("booking.get", { id: row.id });
  assert.equal(after.booking.status, "cancelled");
  assert.equal(after.payments.find((one) => one.kind === "deposit").refundedCents, fee);
});

walk("didn't show up: offered ten minutes after the start and not before", async (t) => {
  const shop = await t.open({ shop: "barber", at: "2027-01-05T14:14" });
  const row = (await shop.core("today")).bookings.find((one) => one.status === "confirmed");
  await shop.tap(row.name);
  await shop.tap("Other");
  await shop.seesNot("Didn’t show up");
  await shop.page.keyboard.press("Escape");
  const late = await t.open({ shop: "barber", at: row.start ? await shop.page.evaluate((ms) => { const one = CoreConsole.app.core.time.parts(ms); return one.date + "T" + String(Math.floor(one.minutes / 60)).padStart(2, "0") + ":" + String(one.minutes % 60).padStart(2, "0"); }, row.start + 12 * 60000) : null });
  const missing = (await late.core("today")).bookings.find((one) => one.status === "confirmed" && one.lateMinutes >= 10);
  if (!missing) return;
  await late.page.evaluate((id) => CoreConsole.app.go("visit", id), missing.id);
  await late.quiet();
  await late.tap("Other");
  await late.tap("Didn’t show up");
  await late.sees(/didn’t show up/);
  await late.fits();
  await late.tap("Mark it, charge nothing");
  await late.charge();
  await late.sees(/^Marked\./);
  assert.equal((await late.core("booking.get", { id: missing.id })).booking.status, "no_show");
});

walk("a refund starts at the payment", async (t) => {
  const shop = await t.open({ shop: "barber" });
  let paid = null;
  for (const row of (await shop.core("today")).bookings) {
    if ((await shop.core("booking.get", { id: row.id })).payments.some((one) => one.capturedCents > one.refundedCents)) { paid = row; break; }
  }
  assert.ok(paid, "nobody in the sample day has paid anything");
  await shop.page.evaluate((id) => CoreConsole.app.go("visit", id), paid.id);
  await shop.quiet();
  await shop.tap("Refund");
  assert.match(await shop.route(), /^#\/refund\/py_/);
});

walk("the amount changed in another tab: the new amount and no charge", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const who = await ready(shop);
  const { id, first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("on file");
  await shop.page.locator(".k-slip__go").waitFor();
  const other = await shop.context.newPage();
  await other.goto(shop.url);
  await other.waitForFunction(() => window.CoreConsole && CoreConsole.app);
  const said = await other.evaluate(async (bookingId) => {
    const { core } = CoreConsole.app;
    const pin = await core.staff.pin({ pin: "2468" });
    return pin.ok ? core.admin("checkout.extra", { bookingId, id: "beard", qty: 1, idem: core.idem() }) : pin;
  }, id);
  assert.ok(said.ok, "the other tab: " + JSON.stringify(said.error));
  // A browser may show one tab what the other wrote a few milliseconds late (store-local.js).
  let now = due;
  for (let i = 0; i < 40 && now === due; i++) { now = (await bill(shop, id)).dueCents; if (now === due) await shop.page.waitForTimeout(50); }
  assert.ok(now > due);
  await shop.charge("Charge " + who.card + " " + cash(due));
  await shop.sees("The amount changed. It is now " + cash(now) + ".");
  assert.equal((await bill(shop, id)).dueCents, now);
  await shop.charge("Charge " + who.card + " " + cash(now));
  await shop.sees("Paid. " + cash(now));
});

walk("Back closes a slip, then a list, then the visit, then the day", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const { first, due } = await ready(shop);
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("Cash");
  await shop.page.goBack();
  await shop.page.waitForTimeout(150);
  assert.equal(await shop.page.locator("dialog[open]").count(), 0);
  assert.match(await shop.route(), /checkout/);
  await shop.page.goBack();
  await shop.quiet();
  assert.match(await shop.route(), /visit/);
  await shop.page.goBack();
  await shop.quiet();
  assert.match(await shop.route(), /today/);
  await shop.tap("Other");
  await shop.page.goBack();
  await shop.page.waitForTimeout(150);
  assert.equal(await shop.page.locator("dialog[open]").count(), 0);
  assert.match(await shop.route(), /today/);
});

walk("the day has not moved when a visit is closed again", async (t) => {
  const shop = await t.open({ shop: "barber", height: 560 });
  await shop.page.evaluate(() => scrollTo(0, 180));
  await shop.page.waitForTimeout(100);
  await shop.page.evaluate(() => {
    const seen = Array.from(document.querySelectorAll(".k-page--today .k-row__hit")).filter((node) => { const box = node.getBoundingClientRect(); return box.top > 60 && box.bottom < innerHeight - 180; });
    seen[0].click();
  });
  await shop.quiet();
  await shop.page.goBack();
  await shop.quiet();
  assert.equal(await shop.page.evaluate(() => Math.round(scrollY)), 180);
});

walk("a name, a note and a price typed as code show as typed", async (t) => {
  const evil = "<b>Zoe</b><img src=x onerror=alert(1)>";
  const shop = await t.open({ shop: "barber", at: "2027-01-05T09:05" });
  const row = (await shop.core("today")).bookings.find((one) => one.status === "confirmed");
  const got = await shop.core("booking.edit", { id: row.id, note: evil, contact: { name: "Zoe &lt;b&gt; Bold", email: "zoe@example.com" } });
  assert.ok(got.ok, JSON.stringify(got.error));
  await shop.page.evaluate((id) => CoreConsole.app.go("visit", id), row.id);
  await shop.quiet();
  await shop.sees("They wrote: " + evil);
  await shop.sees("Zoe &lt;b&gt; Bold");
  assert.equal(await shop.page.locator("#console img").count(), 0);
  await shop.page.evaluate(() => CoreConsole.app.go("today"));
  await shop.quiet();
  await shop.fits();
});

walk("a counter screen: two words, no names of the day, no money, and it survives a reload", async (t) => {
  const shop = await t.open({ shop: "restaurant", width: 1024, height: 768 });
  await shop.page.evaluate(() => CoreConsole.app.go("phone"));
  await shop.quiet();
  await shop.tap("Make this a counter or kitchen screen");
  await shop.fill("What do we call it?", "Kitchen");
  await shop.tap("Open it for 16 hours");
  const closed = async () => {
    await shop.page.waitForFunction(() => CoreConsole.app.me && CoreConsole.app.me.role === "station");
    await shop.quiet();
    const text = await shop.text();
    assert.ok(text.includes("Orders") && text.includes("Sold out"), text);
    for (const word of ["Clients", "Money", "Today", "Pham"]) assert.ok(!text.includes(word), "the counter can read " + word);
  };
  await closed();
  await shop.page.evaluate(() => { location.hash = "#/money"; });
  await shop.page.waitForTimeout(200);
  await closed();
  await shop.page.reload();
  await closed();
  await shop.fits();
});

walk("the keyboard: N, the arrows, Enter, Escape, and Tab to the slab", async (t) => {
  const shop = await t.open({ shop: "barber", width: 1440 });
  await shop.page.keyboard.press("n");
  await shop.quiet();
  assert.match(await shop.route(), /visit/);
  await shop.page.keyboard.press("ArrowDown");
  await shop.page.keyboard.press("ArrowDown");
  await shop.page.keyboard.press("Enter");
  await shop.quiet();
  await shop.page.keyboard.press("Escape");
  await shop.quiet();
  await shop.page.keyboard.press("/");
  assert.equal(await shop.page.evaluate(() => document.activeElement.type), "search");
});

for (const kind of ["barber", "carcare", "restaurant", "spa"]) {
  walk("sizes: " + kind + ", six widths, doubled text and a phone on its side", async (t) => {
    const shop = await t.open({ shop: kind });
    const row = (await shop.core("today")).bookings.find((one) => ["confirmed", "arrived"].includes(one.status));
    for (const [width, height, root] of [[360, 664], [390, 844], [768, 1024], [1024, 768], [1180, 820], [1440, 900], [360, 800, 32], [844, 390]]) {
      await shop.resize(width, height, root);
      for (const screen of ["today", "visit", "checkout", "fix", "needs", "phone"]) {
        await shop.page.evaluate(([name, id]) => CoreConsole.app.go(name, id), [screen, ["visit", "checkout", "fix"].includes(screen) ? row.id : null]);
        await shop.quiet();
        try { await shop.fits(); } catch (err) { throw new Error([width, root ? "doubled" : "", screen].join(" ") + ": " + err.message); }
      }
    }
  });
}

/* ---------- live: a server that can be cut off ---------- */

/* The real operations behind a small api, and a page whose clock is the server's. cut: "before" loses the request,
   "after" does the work and loses the answer. */
async function live(t, spec) {
  const rig = await start({ ...all.barber(), privacyUrl: "https://shop.example/privacy" }, { at: "2027-01-05 14:14" });
  await globalThis.CoreSeed.fill({ ...rig.ctx(rig.system), demo: true });
  const net = { cut: null, slow: 0, asked: [], rig };
  const api = async (body, token) => {
    net.asked.push(body);
    const cut = net.cut;
    if (cut === "before") return null;
    const ctx = rig.ctx();
    if (token) ctx.auth = await globalThis.CoreOps.whoIs(ctx, token);
    const got = await globalThis.CoreOps.call(ctx, body.op, body.args || {});
    if (net.slow) await new Promise((resolve) => setTimeout(resolve, net.slow));
    return cut === "after" ? null : got;
  };
  const ahead = rig.clock.now() - Date.now();
  const shop = await t.open({ shop: "barber", live: api, quiet: ["ERR_CONNECTION", "ERR_FAILED", "status of 400"], ...spec,
    before: "{ const real = Date.now.bind(Date); Date.now = () => real() + " + ahead + "; }" });
  return { shop, net };
}

async function signInByEmail(shop, net, who) {
  const { rig } = net;
  const email = rig[who || "owner"].staff.email;
  await shop.fill("Your email", email);
  await shop.page.getByRole("button", { name: "Email me a code" }).click();
  await shop.sees("Six digits from the email");
  await shop.fits();
  await rig.sweep();
  const code = /\b(\d{6})\b/.exec(rig.mail[rig.mail.length - 1].text)[1];
  await shop.page.locator("#k-code").fill(code);
  await shop.sees("Pick four digits for this phone");
  await digits(shop, "1234");
  await shop.sees("Once more");
  await digits(shop, "4321");
  await shop.sees("They aren’t the same. Start over.");
  await digits(shop, "1234");
  await shop.sees("Once more");
  await digits(shop, "1234");
  await shop.page.locator("#console[data-stage=open] .k-page").first().waitFor({ timeout: 20000 });
  await shop.quiet();
}

const charges = (net) => net.rig.store.find("payments", { kind: "balance" }).then((rows) => rows.filter((row) => row.created_at >= net.rig.clock.now() - 60000 && row.status === "succeeded"));

walk("a showcase's address: a demo opens signed in on the screen it names, and a real shop asks as ever", async (t) => {
  const demo = await t.open({ shop: "barber", signIn: false, path: "&demo=in#/people-gifts" });
  await demo.page.locator("#console[data-stage=open] .k-page").first().waitFor({ timeout: 20000 });
  await demo.sees("Gift cards");
  assert.equal(await demo.page.locator("#k-pin").count(), 0);
  const { shop, net } = await live(t, { path: "?demo=in" });
  await shop.sees("Your email");
  assert.equal(await shop.page.locator("#console[data-stage=open]").count(), 0);
  assert.equal(net.asked.filter((body) => body.op === "staff.pin").length, 0);
});

walk("live: a code by email, four digits, and a connection that drops after the tap charges once", async (t) => {
  const { shop, net } = await live(t);
  await signInByEmail(shop, net);
  const who = await ready(shop);
  const { first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("on file");
  net.cut = "after";
  await shop.charge("Charge " + who.card + " " + cash(due));
  await shop.sees("We lost the connection. Checking whether it went through.");
  assert.equal(await shop.page.locator(".k-slip__go").count(), 0, "no second try is offered");
  await shop.page.waitForTimeout(2500);
  net.cut = null;
  await shop.sees(/^Paid\./);
  assert.equal((await charges(net)).length, 1);
  const pays = net.asked.filter((body) => body.op === "admin.checkout.pay");
  assert.ok(pays.length >= 2);
  assert.equal(new Set(pays.map((body) => body.args.idem)).size, 1, "always the same request");
  assert.equal(await shop.page.evaluate(() => sessionStorage.getItem("core:test-barber:console:pending")), null);
});

walk("live: a declined card charges nothing, says so, and the reader still can", async (t) => {
  const { shop, net } = await live(t);
  await signInByEmail(shop, net);
  const who = await ready(shop);
  // The same person with a card the bank says no to.
  const { store, gateway } = net.rig;
  const booking = await store.update("bookings", who.id, { sample: false });
  const { customerId } = await gateway.customer({ client: await store.get("clients", booking.client_id) });
  await store.update("clients", booking.client_id, { sample: false, customer_id: customerId });
  const pm = await gateway.saveCard(customerId, "declined");
  for (const card of await store.find("cards", { client_id: booking.client_id })) await store.update("cards", card.id, { pm });
  await shop.slab("Check out " + who.first + ", " + cash(who.due));
  await shop.tap("on file");
  await shop.charge("Charge " + who.card + " " + cash(who.due));
  await shop.sees(/declined|said no/);
  await shop.fits();
  assert.equal((await charges(net)).length, 0);
  assert.equal((await bill(shop, who.id)).dueCents, who.due);
  await shop.tap("Go back");
  await shop.tap("Card reader");
  await shop.charge("The reader took " + cash(who.due));
  await shop.sees(/^Paid\./);
  assert.equal((await bill(shop, who.id)).dueCents, 0);
});

walk("live: closed between the tap and the answer, the page finishes the checking and not the charging", async (t) => {
  const { shop, net } = await live(t);
  await signInByEmail(shop, net);
  const who = await ready(shop);
  const { first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.tap("on file");
  net.cut = "after";
  await shop.charge();
  await shop.sees("We lost the connection.");
  net.cut = null;
  await shop.page.reload();
  await shop.sees(/^(Paid|It went through)\b/);
  assert.equal((await charges(net)).length, 1);
});

walk("live: no connection. Everything can be read and nothing can be charged", async (t) => {
  const { shop, net } = await live(t);
  await signInByEmail(shop, net);
  const who = await ready(shop);
  net.cut = "before";
  await shop.page.evaluate(() => CoreConsole.app.reload(true));
  await shop.sees(/^No connection since 2:1\d\sPM\. You can read what’s here\. Nothing can be changed or charged\./);
  await shop.page.evaluate(() => CoreConsole.app.go("today"));
  await shop.quiet();
  await shop.sees(who.first);
  // The way to the money ends in a sentence, not in a slip.
  await shop.page.evaluate((id) => CoreConsole.app.go("checkout", id), who.id);
  await shop.quiet();
  assert.equal(await shop.page.locator(".k-slip").count(), 0);
  await shop.seesNot("How are they paying?");
  await shop.fits();
  net.cut = null;
  await shop.page.evaluate(() => CoreConsole.app.ask("today"));
  await shop.seesNot(/^No connection since/);
});

walk("live: the session ends by itself, and signing in again comes back to the same place", async (t) => {
  const { shop, net } = await live(t);
  await signInByEmail(shop, net);
  const who = await ready(shop);
  const { first, due } = who;
  await shop.slab("Check out " + first + ", " + cash(due));
  await shop.sees("How are they paying?");
  const place = await shop.route();
  for (const row of await net.rig.store.find("sessions", { kind: "staff" })) await net.rig.store.remove("sessions", row.id);
  await shop.page.evaluate(() => CoreConsole.app.reload(true));
  await shop.sees("You were away for a while. Sign in to pick up where you were.");
  await shop.seesNot(who.name);
  assert.equal(await shop.route(), place);
});

await run(import.meta.url);
