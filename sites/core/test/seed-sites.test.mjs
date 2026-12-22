/* The sample activity of every site that has a shop.js: what its owner would read in the console and what a visitor
   finds on the first day. seed.test.mjs looks at the rules with four test shops; this file looks at the real pages'
   shops, so that a shop whose words, times or prices do not suit the sample rows is found here.

   Run: node --test test/seed-sites.test.mjs [CORE_TEST_SHOP=timetable for one of them] */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { start } from "./harness.mjs";

await import("../engine.js");
await import(process.env.CORE_TEST_SEED || "../seed.js");
const Engine = globalThis.CoreEngine;

const DAY = 24 * 3600000;
const DATES = ["2027-01-05", "2027-01-08", "2027-02-13"]; // a Tuesday, a Friday, a Saturday in another month
const TIMES = ["09:20", "13:10", "17:40"];

/* ---------- the shops ---------- */

/* shop.js of each folder next to core/, and of the folder above. What is not there is not looked at: core/ may stand alone. */
function siteShops() {
  const sites = fileURLToPath(new URL("../../", import.meta.url));
  const folders = readdirSync(sites, { withFileTypes: true }).filter((one) => one.isDirectory() && one.name !== "core").map((one) => sites + one.name + "/");
  const out = [];
  for (const folder of folders.concat(sites + "../")) {
    if (!existsSync(folder + "shop.js")) continue;
    const page = { window: {} };
    vm.runInNewContext(readFileSync(folder + "shop.js", "utf8"), page);
    const shop = page.window.SHOP && JSON.parse(JSON.stringify(page.window.SHOP));
    if (!shop || !(shop.demo || shop.preview)) continue;
    // As Core.init does it: stand-ins for what a real shop has not said yet.
    if (shop.preview) for (const [key, value] of Object.entries(shop.sample || {})) if (shop[key] === null || shop[key] === undefined) shop[key] = value;
    out.push(shop);
  }
  return out.filter((shop) => !process.env.CORE_TEST_SHOP || shop.id === process.env.CORE_TEST_SHOP);
}

const shops = siteShops();

async function seeded(shop, date) {
  const rig = await start(shop, { at: date + " " + TIMES[1], demo: true });
  assert.equal((await globalThis.CoreSeed.fill(rig.ctx(rig.system))).filled, true);
  return rig;
}

const filled = new Map();
function lookAt(shop, date) {
  const key = shop.id + date;
  if (!filled.has(key)) filled.set(key, seeded(shop, date));
  return filled.get(key);
}

const sum = (list, pick) => list.reduce((total, one) => total + pick(one), 0);
const group = (rows, key) => rows.reduce((out, row) => (row[key] ? out.set(row[key], (out.get(row[key]) || []).concat(row)) : out), new Map());

/* ---------- the days just past ---------- */

for (const shop of shops) {
  test(shop.id + ": the last ten days were worked", async () => {
    for (const date of DATES) {
      const rig = await lookAt(shop, date);
      const { tz } = rig.config;
      const chairs = rig.config.resources.filter((one) => ["staff", "room", "table"].includes(one.kind));
      const main = rig.config.services.find((one) => !one.hidden);
      if (!main || !chairs.length || !["appointment", "table"].includes(main.mode)) continue; // a van has a day off now and then
      const visits = await rig.rows("bookings");
      const count = (day) => visits.filter((row) => Engine.time.parts(row.start_at, tz).date === day).length;
      for (let back = 1; back <= 10; back += 1) {
        const day = Engine.time.addDays(date, -back);
        if (!Engine.hoursOn(rig.config, day).length || !chairs.some((one) => !one.hours || (one.hours[new Date(day + "T12:00:00Z").getUTCDay()] || []).length)) continue;
        assert.ok(count(day) > 0, shop.id + " " + date + ": nobody came on " + day);
      }
    }
  });
}

/* ---------- a time for whoever tries it ---------- */

/* A request for the first service on the list, as a visitor would make it who changes nothing. */
function firstWish(config) {
  const service = config.services.find((one) => !one.hidden);
  if (!service) return null;
  const variants = {};
  for (const id of service.variants || []) variants[id] = config.variants.find((one) => one.id === id).choices[0].id;
  const wish = { lines: [{ id: service.id, qty: (service.qty && service.qty.min) || 1, variants }] };
  if (service.mode === "table") wish.partySize = Math.max(2, service.partyMin || 1);
  return { service, wish };
}

/* The ZIP codes to ask with: one in each zone, because a van may go to another part of town each day. */
function placesOf(config, service) {
  if (!service.address || !config.zones.length) return [null];
  return config.zones.map((zone) => zone.zips.map((zip) => (zip.length === 5 ? zip : (zip + "001").slice(0, 3) + "01")).find((zip) => Engine.zoneFor(config, zip) === zone.id));
}

async function daysOf(rig, count) {
  const { service, wish } = firstWish(rig.config);
  const from = Engine.time.today(rig.config.tz, rig.clock.now());
  const out = [];
  for (const postal of placesOf(rig.config, service)) {
    const { days } = await rig.ok("slots.days", Object.assign({ from, count }, wish, postal ? { postal } : {}));
    days.forEach((day, i) => { if (!out[i] || (!out[i].open && day.open)) out[i] = Object.assign({ postal }, day); });
  }
  return out;
}

async function openingsOn(rig, day) {
  if (!day.open) return 0;
  const { wish } = firstWish(rig.config);
  const { slots } = await rig.ok("slots.day", Object.assign({ date: day.date, each: true }, wish, day.postal ? { postal: day.postal } : {}));
  return slots.length;
}

const isShut = (day) => ["closed", "not_that_day", "too_soon", "short_day", "out_of_area", "too_far"].includes(day.reason);

for (const shop of shops) {
  test(shop.id + ": the first thing on the list has a time today or tomorrow, three soon, and a full day further on", async (t) => {
    for (const date of DATES) {
      const rig = await lookAt(shop, date);
      const known = firstWish(rig.config);
      const opened = rig.clock.now();
      t.after(() => rig.clock.set(opened)); // the same shop is looked at by the other tests
      for (const time of TIMES) {
        rig.clock.set(date + " " + time);
        if (known) {
          const days = await daysOf(rig, Math.min(28, rig.config.booking.horizonDays));
          const at = shop.id + " " + date + " " + time;
          const lead = days.findIndex((day) => !isShut(day));
          assert.ok(lead >= 0, at + ": there is a day to book");
          const soon = days.slice(lead, lead + 2);
          assert.ok(soon.some((day) => day.open) || !soon.some((day) => day.reason === "full"), at + ": today or tomorrow, " + JSON.stringify(soon));
          const next = days.slice(lead).filter((day) => !isShut(day)).slice(0, 3);
          assert.ok(next.filter((day) => day.open).length >= Math.min(2, next.length), at + ": two of the first three days, " + JSON.stringify(next));
          let openings = 0;
          for (const day of next) openings += await openingsOn(rig, day);
          assert.ok(openings >= 3, at + ": " + openings + " openings in the first three days");
          assert.ok(days.some((day) => day.reason === "full"), at + ": a full day, " + JSON.stringify(days.map((day) => day.reason || "-")));
        } else if (shop.order) {
          const item = rig.config.items.find((one) => !one.hidden && one.sell !== false && one.priceCents > 0 && !one.days);
          const lines = [{ id: item.id, qty: (item.qty && item.qty.min) || 1, options: [].concat(...(item.groups || []).map((one) => one.options.slice(0, one.min || 0))), variants: Object.fromEntries((item.variants || []).map((id) => [id, rig.config.variants.find((one) => one.id === id).choices[0].id])) }];
          const times = await rig.call("order.times", { lines }); // closed: it brings the first times of the next opening
          const slots = times.slots || times.error.slots || [];
          assert.ok(slots.length > 3, shop.id + " " + time + ": times to pick up");
        }
      }
    }
  });
}

/* ---------- money, to the cent ---------- */

for (const shop of shops) {
  test(shop.id + ": every sample row is paid as the shop's own terms say", async () => {
    for (const date of DATES) {
      const rig = await lookAt(shop, date);
      const { config } = rig;
      const now = rig.clock.now();
      const payments = await rig.rows("payments");
      const good = payments.filter((row) => row.status === "succeeded" && row.mode !== "setup");
      const [byBooking, byOrder, byPurchase] = [group(payments, "booking_id"), group(payments, "order_id"), group(payments, "purchase_id")];
      const taken = (rows) => sum(rows.filter((row) => row.status === "succeeded"), (row) => row.captured_cents - row.tip_cents);
      for (const row of await rig.rows("bookings")) {
        const mine = byBooking.get(row.id) || [];
        const at = shop.id + " " + date + " " + row.ref + " " + row.lines[0].id + " " + row.status + ": ";
        const { quote } = row;
        const request = { kind: "booking", lines: row.lines, partySize: row.party_size, slot: { start: row.start_at, resourceId: row.resource_id }, postal: row.address ? row.address.postal : undefined };
        const terms = Engine.quote(config, request, { nowMs: row.created_at });
        assert.ok(terms.ok, at + JSON.stringify(terms.error));
        const isPrepaid = terms.policy.type === "prepay";
        const extras = sum(row.extras || [], (one) => one.cents * one.qty);
        if (row.source === "site" && !quote.creditCents) assert.equal(quote.policy.type, terms.policy.type, at + "the shop's own terms");
        if (!quote.creditCents) assert.equal(quote.totalCents, terms.totalCents, at + "the shop's own price");
        if (isPrepaid && !quote.creditCents) assert.equal(quote.dueNowCents, quote.totalCents, at + "all of it when booking");
        // What was due when it was booked was paid then.
        const first = mine.filter((one) => ["deposit", "prepay"].includes(one.kind));
        assert.equal(sum(first, (one) => one.captured_cents), quote.dueNowCents, at + "paid when booking");
        for (const one of first) assert.ok(one.settled_at <= row.start_at, at + "before the visit");
        const due = Engine.due(row, mine).dueCents;
        if (!quote.totalCents && row.status !== "no_show") assert.ok(taken(mine) === 0 && !extras && due === 0, at + "nothing is paid for a visit that is free");
        if (row.status === "done") {
          assert.equal(due, 0, at + "nothing is owed");
          assert.equal(taken(mine), quote.totalCents + extras - (quote.creditCents || 0), at + "what was paid");
        } else if (["confirmed", "arrived"].includes(row.status)) {
          const balance = sum(mine.filter((one) => one.kind === "balance"), (one) => one.captured_cents);
          assert.equal(balance > 0, !!quote.balanceAt && quote.balanceAt <= now && quote.dueLaterCents > 0, at + "the rest is charged when it says so");
          assert.equal(due, quote.dueLaterCents - balance, at + "what is still to pay");
          if (isPrepaid) assert.equal(due, 0, at + "a shop that is paid when booking has nothing to collect");
        } else {
          const kept = taken(mine) - sum(mine, (one) => one.refunded_cents);
          assert.equal(kept, quote.outcome ? quote.outcome.feeCents : quote.policy.noShowFeeCents, at + "what the shop keeps");
        }
      }
      for (const row of await rig.rows("orders")) {
        const mine = byOrder.get(row.id) || [];
        const again = Engine.quote(config, { kind: "order", lines: row.lines, tipCents: row.quote.tipCents || undefined }, { nowMs: row.created_at });
        assert.equal(again.totalCents, row.quote.totalCents, row.id + " costs what the shop asks");
        assert.equal(sum(mine, (one) => one.captured_cents), row.quote.totalCents, row.id + " is paid");
        assert.equal(Engine.due(row, mine).dueCents, 0, row.id + " owes nothing");
      }
      for (const row of await rig.rows("purchases")) {
        const mine = (byPurchase.get(row.id) || []).slice().sort((a, b) => a.settled_at - b.settled_at);
        assert.equal(mine[0].captured_cents, row.quote.totalCents, row.id + " is paid");
        const plan = row.kind === "plan" ? config.plans.find((one) => one.id === row.detail.planId) : null;
        if (!plan) assert.equal(mine.length, 1);
        else mine.slice(1).forEach((one, i) => { assert.equal(one.captured_cents, plan.priceCents); if (plan.interval === "month") assert.equal(one.settled_at, mine[0].settled_at + (i + 1) * 30 * DAY); });
      }
      for (const row of good) assert.ok(row.settled_at <= now, "no payment tomorrow");
      await rig.check();
    }
  });
}

/* ---------- words ---------- */

const WORDS_OF_ANOTHER_TRADE = {
  spa: /fade|clippers|windshield|kitchen/i, barber: /massage|windshield|kitchen/i, carcare: /massage|haircut|kitchen/i, restaurant: /massage|haircut|windshield/i
};

/* What a field may hold. A site can only be sure of its own list. */
function checkAnswer(field, value, at) {
  if (field.type === "number") {
    assert.ok(Number.isFinite(value), at);
    if (/µm|micron/i.test(field.label)) assert.ok(value >= 60 && value <= 600, at + " is a paint reading: " + value);
    if (Number.isFinite(field.min)) assert.ok(value >= field.min, at);
    if (Number.isFinite(field.max)) assert.ok(value <= field.max, at);
  } else if (field.type === "choice") {
    assert.ok((field.choices || []).some((one) => (one.id || one) === value), at + " is one of the choices: " + value);
  } else if (field.type === "check") assert.equal(typeof value, "boolean", at);
  else if (field.type === "map") assert.equal(typeof value, "object", at);
  else {
    assert.equal(typeof value, "string", at);
    assert.ok(value.trim().length > 0 && value.length <= 500, at);
    if (/,/.test(field.label.split(/[?.]/)[0])) assert.ok(!/^(None|Lavender|Latex)$/.test(value), at + " asks about more than an allergy: " + value);
  }
}

for (const shop of shops) {
  test(shop.id + ": the client book reads as if this shop had written it", async () => {
    const rig = await lookAt(shop, DATES[0]);
    const { config } = rig;
    const { answers, words } = config.seed;
    const forms = new Map(config.forms.map((form) => [form.id, form.fields]));
    const known = new Set([].concat(config.visitFields, ...config.services.map((one) => one.questions || []), ...forms.values()).map((field) => field.id));
    for (const id of Object.keys(answers || {})) assert.ok(known.has(id), "seed.answers." + id + " is a field of this shop");
    for (const list of Object.values(answers || {}).concat(words ? [words] : [])) {
      if (!Array.isArray(list)) for (const id of Object.keys(list)) assert.ok(id === "*" || id === "orders" || config.index.services[id], id + " is a service of this shop");
    }
    const seen = new Set();
    for (const row of await rig.rows("bookings")) {
      const service = config.index.services[row.lines[0].id];
      const check = (fields, given) => {
        for (const [id, value] of Object.entries(given || {})) {
          const field = fields.find((one) => one.id === id);
          assert.ok(field, id);
          seen.add(id);
          checkAnswer(field, value, shop.id + " " + service.id + " " + id);
        }
      };
      check(config.visitFields, row.visit_data);
      check(service.questions || [], row.answers);
      if (row.address) {
        assert.doesNotMatch(row.address.city || "", /\d|,|\band\b|within|miles|county/i, "a delivery zone is not a town");
        const zone = Engine.zoneFor(config, row.address.postal);
        assert.ok(!config.zones.length || (row.zone ? zone === row.zone : zone), "the shop goes to this ZIP");
      }
    }
    const texts = [].concat((await rig.rows("bookings")).map((row) => [row.note, row.visit_notes, JSON.stringify(row.visit_data)]), (await rig.rows("client_notes")).map((row) => row.body), (await rig.rows("orders")).map((row) => row.note)).flat().filter(Boolean);
    const wrong = WORDS_OF_ANOTHER_TRADE[shop.trade];
    for (const text of texts) assert.doesNotMatch(text, wrong, shop.id);
    if (!shop.preview && config.visitFields.length) for (const field of config.visitFields) if (field.type !== "map") assert.ok(seen.has(field.id), shop.id + " has sample answers for " + field.id);
  });
}

test("a line with lanes: one car where people paid ahead, three or four where they did not", async () => {
  for (const shop of shops.filter((one) => one.queue && one.queue.lanes && one.queue.lanes.length > 1 && !(one.seed && one.seed.line))) {
    for (const date of DATES) {
      const rig = await lookAt(shop, date);
      const { entries } = (await rig.store.get("shops", rig.config.id)).live_queue;
      const cars = shop.queue.lanes.map((lane) => entries.filter((entry) => entry.lane === lane.id && entry.status !== "ready").length);
      assert.equal(cars[0], 1, shop.id);
      for (const count of cars.slice(1)) assert.ok(count === 3 || count === 4, shop.id + " " + cars);
    }
  }
});
