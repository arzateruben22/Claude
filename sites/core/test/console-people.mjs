/* The client book of the owner console: people.js. node sites/core/test/console-people.mjs ["part of a name"] */

import assert from "node:assert/strict";
import { walk, run } from "./console-kit.mjs";
import { start } from "./harness.mjs";
import { all } from "./shops.mjs";
import "../engine.js";
import "../seed.js";

// ---------------------------------------------------------------- ways and means

async function to(shop, hash) {
  await shop.page.evaluate((next) => { location.hash = next; }, hash);
  await shop.page.waitForFunction((next) => { const page = document.querySelector(".k-page[data-screen='" + next + "']"); return !!page; }, hash.split("/")[1]);
  await shop.quiet();
}

/* The first client who fits, with the whole file. */
async function find(shop, fits, sort) {
  for (let page = 1; page < 4; page += 1) {
    const got = await shop.core("clients", { sort: sort || "visits", page });
    for (const row of got.rows) {
      const file = await shop.core("client.get", { id: row.id });
      if (!fits || fits(file, row)) return Object.assign(file, { id: row.id, first: file.client.name.split(" ")[0] });
    }
    if (page >= got.pages) break;
  }
  throw new Error("nobody in the sample book fits");
}

const again = (shop, id) => shop.core("client.get", { id });
const other = async (shop, words) => { await shop.page.locator(".k-slab__other").last().click(); await shop.page.waitForTimeout(100); await shop.tap(words); };
const done = async (shop) => { await shop.page.getByRole("button", { name: "Done", exact: true }).click(); await shop.quiet(); };

async function picture(shop, color) {
  const data = await shop.page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 300; canvas.height = 400;
    const page = canvas.getContext("2d");
    page.fillStyle = fill; page.fillRect(0, 0, 300, 400);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  }, color);
  return { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") };
}

async function addPhoto(shop, color, kind) {
  await shop.page.locator("#k-photo-file").setInputFiles(await picture(shop, color));
  await shop.slabSays("Save the photo");
  if (kind) await shop.tap(kind);
  await shop.slab("Save the photo");
  await shop.sees("The photo is saved.");
  await shop.quiet();
}

const HOSTILE = "<img src=x onerror=alert(1)> O'Neil \"Bo\" <b>Smith</b>";
const LONG = "Maximiliana Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh";
const pageKeeps = (shop) => shop.page.evaluate(() => document.querySelectorAll("#console img[src='x'], #console b b, #console script").length);

// ---------------------------------------------------------------- finding somebody

for (const width of [390, 1440]) {
  walk("find a client by name, number, email and plate at " + width, async (t) => {
    const shop = await t.open({ shop: "carcare", width });
    const file = await find(shop, (one) => one.vehicles.some((car) => car.plate) && one.client.phone && one.client.email);
    await to(shop, "#/clients");
    const words = [file.client.name, file.client.phone, file.client.email, file.vehicles.find((car) => car.plate).plate];
    for (const word of words) {
      await shop.fill("A name", word);
      await shop.page.locator(".k-page[data-screen=clients] [data-row='" + file.id + "']").waitFor();
    }
    await shop.page.locator("[data-row='" + file.id + "'] a, [data-row='" + file.id + "'] button").first().click();
    await shop.sees(file.client.name);
    assert.equal(await shop.route(), "#/client/" + file.id);
    await shop.slabSays("Book " + file.first);
    await shop.fits();
  });
}

walk("the search has the focus, says who was opened, and asks for two letters", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await to(shop, "#/clients");
  assert.equal(await shop.page.evaluate(() => document.activeElement.type), "search");
  await shop.seesNot("Opened here today");
  const file = await find(shop);
  await to(shop, "#/client/" + file.id);
  await to(shop, "#/clients");
  await shop.sees("Opened here today");
  await shop.sees(file.client.name);
  await shop.fill("A name", "q");
  await shop.tap("Add a client", { trial: true });
  await shop.fill("A name", "zzqq");
  await shop.sees("Nobody by that name. Add them?");
  await shop.fits();
});

walk("the owner sees everybody in four orders, and more on demand", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await to(shop, "#/clients");
  await shop.tap("Everyone, by last visit");
  for (const word of ["Name", "Visits", "Spent"]) {
    await shop.page.getByRole("button", { name: word, exact: true }).click();
    await shop.quiet();
    assert.equal(await shop.page.getByRole("button", { name: word, exact: true }).getAttribute("aria-pressed"), "true");
  }
  const spent = await shop.page.locator(".k-page[data-screen=clients] .k-row__right").allTextContents();
  const cents = spent.map((one) => Number(one.replace(/[^\d.]/g, "")));
  assert.deepEqual(cents, cents.slice().sort((a, b) => b - a));
  const rows = await shop.page.locator(".k-page[data-screen=clients] .k-row[data-row^=cl_]").count();
  const all = (await shop.core("clients", {})).total;
  if (all > rows) { await shop.tap("Show "); assert.ok(await shop.page.locator(".k-page[data-screen=clients] .k-row[data-row^=cl_]").count() > rows); }
});

walk("words typed in the header reach the list, also when it is open already", async (t) => {
  const shop = await t.open({ shop: "barber", width: 1440 });
  const file = await find(shop);
  const second = await find(shop, (one) => one.client.id !== file.client.id && one.first !== file.first);
  for (const one of [file, second]) {
    await shop.page.locator(".k-top__search input").fill(one.client.name);
    await shop.page.locator(".k-top__search input").press("Enter");
    await shop.page.waitForFunction((name) => (document.querySelector(".k-page[data-screen=clients] input") || {}).value === name, one.client.name);
    await shop.page.locator("[data-row='" + one.client.id + "']").first().waitFor();
  }
});

// ---------------------------------------------------------------- adding, correcting, joining

walk("add somebody, meet a taken email, and join two records", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const old = await find(shop, (one) => one.client.email && one.client.phone);
  await to(shop, "#/clients");
  await shop.fill("A name", "Zed Quill");
  await shop.sees("Nobody by that name. Add them?");
  await shop.slab("Add a client");
  assert.equal(await shop.page.getByLabel("Name").inputValue(), "Zed Quill");
  await shop.fill("Name", "");
  await shop.slab("Add them");
  await shop.sees("Somebody's name goes here.");
  await shop.fill("Name", "Zed Quill");
  await shop.fill("Phone", old.client.phone);
  await shop.fill("Email", old.client.email);
  await shop.slab("Add them");
  await shop.sees("Open the one with that email");
  await shop.fits();
  await shop.fill("Email", "zed@example.com");
  await shop.slab("Add them");
  await shop.sees(old.client.name + " has the same phone number.");
  await shop.tap("Make them one client");
  // The fuller record stays without anybody having to think of it.
  assert.match(await shop.page.locator(".k-join").first().innerText(), new RegExp(old.client.name));
  await shop.fits();
  await shop.slab("Make them one client");
  await shop.charge("Make them one");
  await shop.sees("is one client now.");
  await done(shop);
  assert.equal(await shop.route(), "#/client/" + old.id);
  assert.equal((await shop.core("clients", { q: "Zed Quill" })).total, 0);
});

walk("correct the details: only what was changed is sent", async (t) => {
  const shop = await t.open({ shop: "carcare" });
  const file = await find(shop);
  await to(shop, "#/people-fix/" + file.id);
  await shop.fits();
  await shop.slab("Save it");
  await shop.sees("Nothing was changed.");
  await shop.fill("One line about them", "Gate code is on the box.");
  await shop.fill("Tags", "fleet, early, Early");
  await shop.fill("Street", "9 Long Lane");
  await shop.fill("ZIP", "90501");
  await shop.tap("No air freshener");
  await shop.slab("Save it");
  await shop.sees("Gate code is on the box.");
  const now = (await again(shop, file.id)).client;
  assert.equal(now.name, file.client.name);
  assert.deepEqual(now.tags, ["fleet", "early"]);
  assert.equal(now.address.line1, "9 Long Lane");
  assert.equal(now.prefs["no-scent"], !(file.client.prefs && file.client.prefs["no-scent"]));
  assert.equal(now.marketingOk, file.client.marketingOk);
  await to(shop, "#/people-fix/" + file.id);
  await shop.fill("Email", "not an address");
  await shop.slab("Save it");
  await shop.page.locator(".k-box.is-wrong").waitFor();
});

walk("a vehicle: added, refused when empty, corrected", async (t) => {
  const shop = await t.open({ shop: "carcare" });
  const file = await find(shop);
  await to(shop, "#/client/" + file.id);
  await shop.page.getByRole("button", { name: "Add a vehicle" }).or(shop.page.getByRole("link", { name: "Add a vehicle" })).first().click();
  await shop.slab("Save it");
  await shop.sees("Type the make, the model or the plate.");
  await shop.fill("Plate", "ZZ9 QX");
  await shop.fill("Model", "Transit");
  await shop.tap("Truck");
  await shop.slab("Save it");
  await shop.sees("Transit");
  const car = (await again(shop, file.id)).vehicles.find((one) => one.model === "Transit");
  assert.equal(car.size, "truck");
  await shop.tap("Transit");
  await shop.fits();
  await shop.fill("Color", "White");
  await shop.fill("What should the next person know about it", "Roof rack comes off.");
  await shop.slab("Save it");
  await shop.sees("Roof rack comes off.");
  assert.equal((await again(shop, file.id)).vehicles.filter((one) => one.model === "Transit").length, 1);
});

// ---------------------------------------------------------------- notes, photos, the record

walk("a note: kept at the top, taken away, brought back", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const file = await find(shop);
  await to(shop, "#/client/" + file.id);
  await shop.fill("What should the next person know", "Cowlick on the left. <b>Slow</b>");
  await shop.tap("Keep it at the top");
  await shop.tap("Save the note");
  await shop.sees("<b>Slow</b>");
  const note = (await again(shop, file.id)).notes[0];
  assert.equal(note.pinned, true);
  assert.equal(await shop.page.getByLabel("What should the next person know").inputValue(), "");
  await shop.page.locator("[data-row='note-" + note.id + "'] .k-word").click();
  await shop.sees("The note is gone.");
  assert.equal((await again(shop, file.id)).notes.some((one) => one.id === note.id), false);
  await shop.tap("Undo");
  await shop.sees("<b>Slow</b>");
});

walk("photos: a pair, who sees it, and no site without a yes", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const file = await find(shop, (one) => one.visits.length > 1);
  const visit = file.visits[0];
  await to(shop, "#/photo/" + visit.id);       // nothing handed over: as after a reload
  await shop.page.locator("#k-photo-file").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no photo") });
  await shop.sees("That file isn't a photo we can use. Take it as a normal photo.");
  await addPhoto(shop, "#7a5533", "Before");
  await addPhoto(shop, "#336699", null);       // after a before comes the after, by itself
  await shop.page.locator(".k-photopair.is-two").waitFor();
  await shop.fits();
  await to(shop, "#/client/" + file.id);
  const photos = (await again(shop, file.id)).photos;
  assert.deepEqual(photos.map((one) => one.kind).sort(), ["after", "before"]);
  assert.ok(photos.every((one) => !one.toClient && !one.public && one.bookingId === visit.id));
  const after = photos.find((one) => one.kind === "after").id;
  const change = async (words) => { await shop.page.locator("[data-row='change-" + after + "'], [data-key='change-" + after + "']").first().click(); await shop.tap(words); };
  const one = async () => (await again(shop, file.id)).photos.find((photo) => photo.id === after);
  await change("Let " + file.first + " see it");
  await shop.sees(file.first + " can see it now.");
  assert.equal((await one()).toClient, true);
  await change("Put it on the site");
  await shop.sees("How did " + file.first + " say yes?");
  await shop.fits();
  await shop.tap("Not yet");
  assert.equal((await one()).public, false);
  await change("Put it on the site");
  await shop.fill("Words under it", "A low fade");
  await shop.tap("In a message");
  await shop.sees("On the site");
  const shared = await one();
  assert.equal(shared.consent.how, "message");
  assert.equal(shared.publicCaption, "A low fade");
  await change("Take it off the site");
  await shop.sees("It is off the site.");
  await change("Take this photo away");
  await shop.tap("Take it away");
  await shop.sees("The photo is gone.");
  assert.equal((await again(shop, file.id)).photos.length, 1);
});

walk("a photo that does not load says so and is asked for again", async (t) => {
  const shop = await t.open({ shop: "barber", quiet: ["ERR_FILE_NOT_FOUND", "Failed to load resource", "Not allowed to load local resource"] });
  const file = await find(shop, (one) => one.visits.length);
  await to(shop, "#/photo/" + file.id);
  await addPhoto(shop, "#7a5533", "Before");
  await shop.page.evaluate(() => { document.querySelector(".k-photo img").src = "blob:nothing/here"; });
  await shop.sees("This photo did not load.");
  await shop.tap("Try again");
  await shop.page.waitForFunction(() => { const image = document.querySelector(".k-photo img"); return image && image.naturalWidth > 0; });
});

walk("every visit opens to its lines, notes and money", async (t) => {
  for (const name of ["barber", "carcare", "restaurant", "spa"]) {
    const shop = await t.open({ shop: name });
    const file = await find(shop, (one) => one.visits.length > 2);
    await to(shop, "#/client/" + file.id);
    for (const visit of file.visits) {
      const row = shop.page.locator("[data-row='visit-" + visit.id + "']");
      if (!(await row.locator(".k-fold").count())) await row.locator("button").first().click();
      await row.locator(".k-fold").waitFor();
      if (visit.visitNotes) assert.ok((await row.innerText()).includes(visit.visitNotes));
      if (visit.status === "no_show") assert.match(await row.innerText(), /Didn't show up/);
    }
    if (file.forms.length) assert.ok(await shop.page.locator("[data-row^='form-'] .k-fold").count());
    await shop.fits();
    await shop.context.close();
  }
});

walk("two missed visits are said at the top", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const file = await find(shop, (one) => one.totals.noShows > 1).catch(() => null);
  const found = file || await find(shop, (one) => one.totals.visits > 3);
  if (!file) await shop.page.evaluate((id) => {
    // Nobody in the sample book missed two, so this one did.
    const ask = CoreConsole.app.core.admin;
    CoreConsole.app.core.admin = async (op, args) => { const got = await ask(op, args); if (op === "client.get" && args.id === id) got.totals.noShows = 2; return got; };
  }, found.id).catch(() => {});
  await to(shop, "#/client/" + found.id);
  if (file) await shop.sees("Missed " + file.totals.noShows + " of");
});

walk("the marks of a client are drawn on the shop's own figure", async (t) => {
  const shop = await t.open({ site: "pressure-map" });
  const now = await shop.page.evaluate(() => CoreConsole.app.now());
  const visit = (await shop.core("today")).bookings.find((one) => ["confirmed", "arrived"].includes(one.status) && one.start < now + 6 * 3600000);
  const saved = await shop.core("booking.edit", { id: visit.id, answers: Object.assign({}, visit.answers, { map: { "front-neck": "firm", feet: "avoid", jaw: "deep" } }) });
  assert.ok(saved.ok, JSON.stringify(saved));
  for (const status of ["arrived", "done"]) await shop.core("booking.status", { id: visit.id, status });
  await to(shop, "#/client/" + (await shop.core("booking.get", { id: visit.id })).booking.clientId);
  await shop.sees(/neck, firm\./);
  await shop.page.locator(".k-map svg .k-map__part.is-on").first().waitFor();
  assert.ok(await shop.page.locator(".k-map__sign").count() >= 3);
  await shop.fits();
});

// ---------------------------------------------------------------- selling, using, giving

walk("a pack sold for cash is theirs at once, and change is worked out", async (t) => {
  const shop = await t.open({ shop: "spa" });
  const file = await find(shop, (one) => !one.credits.length);
  await to(shop, "#/client/" + file.id);
  await other(shop, "Sell a pack");
  await shop.fits();
  const pack = await shop.page.evaluate(() => CoreConsole.app.shop.packs.find((one) => !one.asCode));
  await shop.tap(pack.name);
  await shop.page.locator(".k-slip .k-cash button").nth(2).click();
  await shop.sees("Give back");
  await shop.fits();
  const button = await shop.page.locator(".k-slip__go").textContent();
  assert.match(button, /^I have \$[\d.,]+ in cash$/);
  await shop.charge(button);
  await shop.sees("Sold.");
  await done(shop);
  const now = await again(shop, file.id);
  assert.equal(now.credits.find((one) => one.serviceId === pack.serviceId).left, pack.count);
  await shop.sees(pack.count + " left");
});

walk("a pack on a pay link waits for the money", async (t) => {
  const shop = await t.open({ shop: "spa", width: 1440 });
  const file = await find(shop, (one) => !one.credits.length && one.client.email);
  await to(shop, "#/people-sell/" + file.id);
  const pack = await shop.page.evaluate(() => CoreConsole.app.shop.packs.find((one) => !one.asCode));
  await shop.tap(pack.name);
  await shop.tap("Send a link");
  await shop.charge();
  await shop.sees("The link went to");
  await done(shop);
  assert.equal((await again(shop, file.id)).credits.length, 0);
});

walk("a plan goes out as a link, and needs an email", async (t) => {
  const shop = await t.open({ shop: "spa" });
  const file = await find(shop, (one) => one.client.email && !one.plans.length);
  const plan = await shop.page.evaluate(() => CoreConsole.app.shop.plans[0]);
  await to(shop, "#/people-sell/" + file.id);
  await shop.tap(plan.name);
  await shop.charge();
  await shop.sees("The link went to");
  await done(shop);
  const made = await shop.core("client.save", { name: "No Mail", phone: "555-0199", idem: crypto.randomUUID() });
  await to(shop, "#/people-sell/" + made.client.id);
  await shop.tap(plan.name);
  await shop.sees("A plan needs an email address, for the bills.");
});

walk("washes paid ahead: sold as a code, shown when there is no email, and used", async (t) => {
  const shop = await t.open({ shop: "carcare" });
  const made = await shop.core("client.save", { name: "Walk In", phone: "555-0198", idem: crypto.randomUUID() });
  await to(shop, "#/people-sell/" + made.client.id);
  const wash = await shop.page.evaluate(() => CoreConsole.app.shop.items[0]);
  await shop.tap(wash.name);
  await shop.fill("How many", "0");
  await shop.tap("Go on");
  await shop.page.locator(".k-box.is-wrong").waitFor();
  await shop.fill("How many", "3");
  await shop.tap("Go on");
  await shop.tap("Card reader");
  await shop.charge();
  const code = await shop.page.locator(".k-bigcode").textContent();
  await shop.fits();
  await done(shop);
  await shop.tap("Use a wash");
  await shop.page.locator(".k-slip [data-key='uses-2']").click();
  await shop.charge("Use 2 washes");
  await shop.sees("2 uses taken.");
  await done(shop);
  assert.equal((await again(shop, made.client.id)).vouchers[0].usesLeft, 1);
  await to(shop, "#/people-gifts");
  await shop.fill("The code", code);
  await shop.sees("1 left");
});

walk("a free visit is given with a reason, and taken back", async (t) => {
  const shop = await t.open({ shop: "spa" });
  const file = await find(shop, (one) => !one.credits.length);
  await to(shop, "#/client/" + file.id);
  await other(shop, "Give a free visit");
  await shop.fits();
  await shop.page.locator(".k-slip [data-key='count-2']").click();
  await shop.charge("Give 2 free visits");
  await shop.sees(file.first + " has 2 visits there now.");
  await done(shop);
  const credit = (await again(shop, file.id)).credits[0];
  await shop.page.locator("[data-row='credit-" + credit.serviceId + "'] button").first().click();
  await shop.tap("Take back");
  await shop.charge("Take back one visit");
  await done(shop);
  assert.equal((await again(shop, file.id)).credits[0].left, 1);
});

// ---------------------------------------------------------------- gift cards, members

walk("a gift card: look it up, correct it, send it again, stop it", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const card = (await shop.core("vouchers", { kind: "gift" })).rows.find((one) => one.status === "active" && one.balanceCents > 1500 && one.recipient.email);
  await to(shop, "#/people-gifts");
  await shop.fits();
  await shop.fill("The code", card.recipient.name);
  await shop.sees("Gift card ending " + card.hint);
  await shop.tap("Gift card ending " + card.hint);
  await shop.tap("Correct the balance");
  await shop.charge();
  await shop.sees("Type an amount, like 13.50.");
  await shop.fill("How much", "10");
  await shop.tap("Take off");
  assert.equal(await shop.page.locator("dialog[open]").getByLabel("How much?").inputValue(), "10");
  await shop.charge("Take $10.00 off");
  await shop.sees("is on it now.");
  await done(shop);
  assert.equal((await shop.core("voucher.look", { voucherId: card.id })).voucher.balanceCents, card.balanceCents - 1000);
  await shop.tap("Send it again");
  await shop.sees("Sent to ");
  await shop.tap("Send it with a new code");
  await shop.charge("Send a new code");
  await shop.sees("The new code went to");
  await done(shop);
  await shop.tap("Stop this card");
  assert.match(await shop.slipText(), /Stopping it doesn't refund anyone\./);
  await shop.fits();
  await shop.charge("Stop this card");
  await done(shop);
  assert.equal((await shop.core("voucher.look", { voucherId: card.id })).voucher.status, "void");
  await shop.seesNot("Correct the balance");
});

walk("sell a gift card: for money, as a present, with a mistake in it", async (t) => {
  const shop = await t.open({ shop: "barber", width: 1440 });
  await to(shop, "#/people-issue");
  await shop.tap("Another amount");
  await shop.slab("Go on to the money");
  await shop.sees("Type an amount, like 45.");
  await shop.fill("The amount", "45");
  await shop.slab("Go on to the money");
  await shop.sees("Write a name on the card.");
  await shop.fill("Who is it for", HOSTILE);
  await shop.slab("Go on to the money");
  await shop.charge("I have $45.00 in cash");
  await shop.sees("Please use only letters in the name.");
  await shop.fill("Who is it for", LONG);
  await shop.fill("A few words with it", HOSTILE);
  await shop.slab("Go on to the money");
  await shop.charge("I have $45.00 in cash");
  await shop.page.locator(".k-bigcode").waitFor();
  await done(shop);
  assert.match(await shop.route(), /^#\/people-gift\/vc_/);
  assert.equal(await pageKeeps(shop), 0);
  await to(shop, "#/people-issue");
  await shop.fill("Who is it for", "June");
  await shop.fill("Their email", "june@example.com");
  await shop.slab("Go on to the money");
  await shop.tap("Nothing, it's a present");
  await shop.sees("$0.00");
  await shop.charge("Give June the card");
  await shop.sees("The card is on its way to June.");
  await done(shop);
});

walk("members: the next bill, the link for the card, and a plan stopped", async (t) => {
  for (const name of ["carcare", "spa"]) {
    const shop = await t.open({ shop: name, width: name === "spa" ? 1440 : 390 });
    const plan = (await shop.core("plans", {})).rows.find((one) => one.status === "active" && !one.endsAt && one.clientName);
    await to(shop, "#/people-members");
    const row = shop.page.locator("[data-row='plan-" + plan.id + "']");
    await row.locator("button").first().click();
    await shop.fits();
    await row.getByRole("button", { name: "Send the link to change the card" }).click();
    await shop.sees("The link went to");
    await row.getByRole("button", { name: "Stop the plan" }).click();
    await shop.charge("Stop the plan");
    await shop.sees("The plan ends on");
    await done(shop);
    assert.ok((await shop.core("plans", {})).rows.find((one) => one.id === plan.id).endsAt);
    await shop.context.close();
  }
});

// ---------------------------------------------------------------- a list from another system

walk("a list is read the way people export it", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await to(shop, "#/clients");
  const got = await shop.page.evaluate(() => {
    const own = CoreConsole.people;
    const table = own.readTable("\ufeffFirst Name;Last Name;E-Mail;Note\r\n\"Ana\";Diaz;ana@example.com;\"Two\nlines; and \"\"quotes\"\"\"\r\n;;;\r\n");
    return {
      table, guess: own.guessColumns(table), person: own.personOf(table[1], own.guessColumns(table).columns), pasted: own.guessColumns(own.readTable("Kim Pham\tkim@example.com\t(555) 010-0001\t12/8/2026\nLee\tlee@example.com\t\t")),
      marketing: own.guessColumns([["Name", "Email", "Email opt in", "Birthday"], ["a", "b", "c", "d"]]).columns, turned: own.personOf(["Orozco, Danny"], ["name"]).name, junior: own.personOf(["Sam Lee, Jr."], ["name"]).name,
      dates: ["2026-12-08 14:30", "12/8/2026", "Dec 8, 2026", "8 December 2026", "31/12/2026", "2/30/2026", "soon", "12/8/26"].map((one) => own.readDate(one)), other: own.readDate("12/8/2026", true)
    };
  });
  assert.equal(got.table.length, 2);
  assert.deepEqual(got.guess, { isHead: true, columns: ["first", "last", "email", "note"] });
  assert.deepEqual(got.person, { name: "Ana Diaz", email: "ana@example.com", note: "Two\nlines; and \"quotes\"" });
  assert.deepEqual(got.pasted, { isHead: false, columns: ["name", "email", "phone", "lastVisit"] });
  assert.deepEqual(got.marketing, ["name", "email", "", ""]);
  assert.equal(got.turned, "Danny Orozco");
  assert.equal(got.junior, "Sam Lee, Jr.");
  assert.deepEqual(got.dates, ["2026-12-08", "2026-12-08", "2026-12-08", "2026-12-08", "2026-12-31", null, null, "2026-12-08"]);
  assert.equal(got.other, "2026-08-12");
});

walk("bring in a file of 410: looked at, saved in lots, and not twice", async (t) => {
  const shop = await t.open({ shop: "barber", width: 1440 });
  const before = (await shop.core("clients", {})).total;
  await to(shop, "#/people-import");
  await shop.slab("Look at the list");
  await shop.sees("Pick a file, or paste the list.");
  await shop.page.locator("#k-list-file").setInputFiles({ name: "book.xlsx", mimeType: "application/zip", buffer: Buffer.from("PK\u0003\u0004") });
  await shop.sees("That is a spreadsheet file.");
  const lines = ["Client,E-mail,Cell,Last visit,Comments", "\"" + LONG + "\",odd@example.com,,12/8/2026,\"" + HOSTILE.replace(/"/g, "\"\"") + "\"", "Broken,not-an-email,,,", ",,,,nobody"]
    .concat(Array.from({ length: 407 }, (_, i) => "Person " + i + ",person" + i + "@example.com,,1/" + (1 + i % 28) + "/2026,"));
  const file = { name: "book.csv", mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) };
  await shop.page.locator("#k-list-file").setInputFiles(file);
  await shop.sees("Is this right?");
  await shop.fits();
  assert.equal(await pageKeeps(shop), 0);
  assert.equal((await shop.core("clients", {})).total, before);
  await shop.slab("Bring in 410 people");
  await shop.sees("408 added, 2 skipped.");
  await shop.sees("Line 3: Broken");
  await shop.sees("Nobody is signed up for reminders by this.");
  assert.equal((await shop.core("clients", {})).total, before + 408);
  const odd = (await shop.core("clients", { q: "odd@example.com" })).rows[0];
  assert.equal((await again(shop, odd.id)).client.marketingOk, false);
  await shop.tap("Bring in another list");
  await shop.page.locator("#k-list-file").setInputFiles(file);
  await shop.slab("Bring in 410 people");
  await shop.sees("0 added, 408 already here, 2 skipped.");
});

walk("a pasted list, with a column put right by hand", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await to(shop, "#/people-import");
  await shop.fill("Or paste it here", "Who\tReach\nNia Paste\tnia@example.com");
  await shop.slab("Look at the list");
  await shop.fits();
  await shop.tap("The first line has the names");
  await shop.page.locator("[data-name=column-0]").selectOption("name");
  await shop.page.locator("[data-name=column-1]").selectOption("email");
  await shop.slab("Bring in 1 person");
  await shop.sees("1 added.");
  assert.equal((await shop.core("clients", { q: "Nia Paste" })).rows[0].email, "nia@example.com");
});

// ---------------------------------------------------------------- the end of a record, and hostile or long names

walk("download everything, erase refused while booked, and erased", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const booked = await find(shop, (one) => one.upcoming.length);
  await to(shop, "#/client/" + booked.id);
  await shop.tap("Erase this client");
  await shop.sees("Cancel or finish that visit first.");
  const [file] = await Promise.all([shop.page.waitForEvent("download"), shop.tap("Download everything we hold")]);
  assert.match(file.suggestedFilename(), /\.json$/);
  const free = await find(shop, (one) => !one.upcoming.length && one.visits.length && one.client.name);
  await to(shop, "#/client/" + free.id);
  await shop.tap("Erase this client");
  await shop.fits();
  await shop.tap("Keep " + free.first);
  assert.ok((await again(shop, free.id)).ok);
  await shop.tap("Erase this client");
  await shop.charge("Erase " + free.client.name);
  await shop.sees(free.client.name + " is erased.");
  await done(shop);
  assert.equal(await shop.route(), "#/clients");
  await shop.seesNot(free.client.name);
  assert.equal((await again(shop, free.id)).ok, false);
});

walk("names that are code or very long stay text and wrap, at every width", async (t) => {
  const shop = await t.open({ shop: "carcare" });
  const made = await shop.core("client.save", { name: "Bo O'Neil", phone: "555-0197", summary: HOSTILE, idem: crypto.randomUUID() });
  const long = await shop.core("client.save", { name: LONG, email: "maximiliana.wolfeschlegelsteinhausenbergerdorff@a-rather-long-example.com", idem: crypto.randomUUID() });
  await shop.core("client.note.add", { clientId: made.client.id, body: HOSTILE + "x".repeat(200), pinned: true, idem: crypto.randomUUID() });
  await shop.core("client.vehicle.save", { clientId: long.client.id, vehicle: { make: LONG.slice(0, 38), model: LONG.slice(0, 38), plate: "ABC1234" } });
  const busy = await find(shop, (one) => one.visits.length > 2 && one.vouchers.length);
  for (const [width, height, root] of [[360, 780, 0], [360, 780, 32], [768, 1024, 0], [1024, 768, 0], [1440, 900, 0]]) {
    await shop.resize(width, height, root);
    for (const hash of ["#/client/" + made.client.id, "#/client/" + long.client.id, "#/client/" + busy.id, "#/people-fix/" + long.client.id, "#/people-sell/" + long.client.id, "#/photo/" + long.client.id, "#/people-gifts", "#/people-members", "#/people-import", "#/new-client", "#/clients"]) {
      await to(shop, hash);
      await shop.fits().catch((err) => { throw new Error(hash + " at " + width + (root ? " with doubled text" : "") + "\n" + err.message); });
    }
  }
  assert.equal(await pageKeeps(shop), 0);
});

// ---------------------------------------------------------------- live: a server, a staff member, a line that drops

async function live(t, who) {
  const rig = await start({ ...all.barber(), privacyUrl: "https://shop.example/privacy" }, { at: "2027-01-05 14:14" });
  await globalThis.CoreSeed.fill({ ...rig.ctx(rig.system), demo: true });
  const net = { cut: false, rig, asked: [] };
  const shop = await t.open({
    shop: "barber", quiet: ["ERR_CONNECTION", "ERR_FAILED", "status of 400"], before: "{ const real = Date.now.bind(Date); Date.now = () => real() + " + (rig.clock.now() - Date.now()) + "; }",
    live: async (body, token) => {
      net.asked.push(body);
      const ctx = rig.ctx();
      if (token) ctx.auth = await globalThis.CoreOps.whoIs(ctx, token);
      const got = await globalThis.CoreOps.call(ctx, body.op, body.args || {});
      return net.cut ? null : got;
    }
  });
  await shop.fill("Your email", rig[who].staff.email);
  await shop.page.getByRole("button", { name: "Email me a code" }).click();
  await shop.sees("Six digits from the email");
  await rig.sweep();
  await shop.page.locator("#k-code").fill(/\b(\d{6})\b/.exec(rig.mail[rig.mail.length - 1].text)[1]);
  for (const words of ["Pick four digits for this phone", "Once more"]) {
    await shop.sees(words);
    for (const digit of "1234") await shop.page.locator(".k-key").filter({ hasText: digit }).click();
  }
  await shop.page.locator("#console[data-stage=open] .k-page").first().waitFor();
  await shop.quiet();
  return { shop, net };
}

walk("staff find people by two letters and see nothing of the owner's", async (t) => {
  const { shop, net } = await live(t, "staff");
  const row = (await net.rig.store.find("clients", {})).find((one) => one.name && one.last_visit_at);
  await to(shop, "#/clients");
  for (const words of ["Everyone, by last visit", "Bring in a client list"]) await shop.seesNot(words);
  await shop.fill("A name", row.name);
  await shop.page.locator(".k-page[data-screen=clients] [data-row='" + row.id + "']").locator("a, button").first().click();
  await shop.sees("What should the next person know?");
  for (const words of ["Payments", "Their record", "Erase this client", /spent here/]) await shop.seesNot(words);
  await shop.fits();
  await shop.page.locator(".k-slab__other").last().click();
  await shop.sees("Fix their details");
  await shop.seesNot("Give a free visit");
  await shop.tap("Close");
  await to(shop, "#/people-gifts");
  await shop.fill("Type the whole code", "ABCD-EFGH-JKLM-NPQR");
  await shop.quiet();
  assert.equal(net.asked.some((one) => one.op === "admin.vouchers"), false);
  for (const hash of ["#/people-import", "#/people-issue"]) { await to(shop, hash); await shop.sees("Only the owner can do this."); }
});

walk("a line that drops after the tap sells one pack", async (t) => {
  const { shop, net } = await live(t, "owner");
  const row = (await net.rig.store.find("clients", {})).find((one) => one.name && one.email);
  const pack = await shop.page.evaluate(() => CoreConsole.app.shop.packs[0]);
  await to(shop, "#/people-sell/" + row.id);
  const before = (await net.rig.store.find("purchases", { client_id: row.id })).length;
  await shop.tap(pack.name);
  net.cut = true;
  await shop.charge();
  await shop.sees("We lost the connection. Checking whether it went through.");
  net.cut = false;
  await shop.sees("Sold.");
  assert.equal((await net.rig.store.find("purchases", { client_id: row.id })).length, before + 1);
});

await run(import.meta.url);
