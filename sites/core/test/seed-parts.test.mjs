/* The sample activity is made in three parts (seed.js): what a visitor sees first, the days to come, the past. This file
   closes the page halfway, opens it twice and asks early. core-browser.mjs does the same in a real browser.

   Run: node --test test/seed-parts.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";
import { barber, restaurant, all } from "./shops.mjs";

await import("../seed.js");

const TUESDAY = "2027-01-05 13:10"; // every test shop is open
const TRADES = Object.keys(all);

const Seed = () => globalThis.CoreSeed;
const Engine = () => globalThis.CoreEngine;

async function seeded(shop) {
  const rig = await start(shop, { at: TUESDAY, demo: true });
  assert.equal((await Seed().fill(rig.ctx(rig.system))).filled, true);
  return rig;
}

/* Everything in the store, without the moment it was written. */
async function contents(rig) {
  const out = {};
  for (const table of Object.keys(globalThis.CoreTables.tables)) {
    const rows = await rig.rows(table);
    if (rows.length) out[table] = rows.map((row) => Object.assign({}, row, { updated_at: null })).sort((a, b) => (a.id < b.id ? -1 : 1));
  }
  return out;
}

test("a demo is filled a few milliseconds at a time", async () => {
  const rig = await start(barber(), { at: TUESDAY, demo: true });
  let turns = 0;
  const from = performance.now();
  let isOver = false;
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { turns += 1; if (isOver) channel.port1.close(); else channel.port2.postMessage(null); };
  channel.port2.postMessage(null);
  await Seed().fill(rig.ctx(rig.system));
  isOver = true;
  assert.ok(turns >= 5, "the page had " + turns + " turns, " + Math.round(performance.now() - from) + " ms");
  assert.equal((await rig.rows("counters", { id: "sample:filling" })).length, 0);
});

/* What a page may ask in its first second, and what comes back when all of it is there. */
function questionsOf(rig) {
  const { config } = rig;
  const today = Engine().time.today(config.tz, rig.clock.now());
  const out = [["catalog.get", {}], ["gallery.get", {}]];
  if (config.queue) out.push(["queue.get", {}]);
  for (const service of config.services.filter((one) => !one.hidden)) {
    const line = { id: service.id, qty: 1, variants: Object.fromEntries((service.variants || []).map((id) => [id, config.variants.find((one) => one.id === id).choices[0].id])) };
    const wish = { lines: [line] };
    if (service.mode === "table") wish.partySize = 2;
    if (service.address) wish.postal = "92602";
    for (let ahead = 0; ahead < 6; ahead += 1) out.push(["slots.day", Object.assign({ date: Engine().time.addDays(today, ahead) }, wish)]);
    out.push(["slots.days", Object.assign({ from: today, count: 14 }, wish)], ["slots.next", wish]);
  }
  const item = config.items.find((one) => !one.hidden && one.sell !== false && !(one.groups || []).length && !(one.variants || []).length);
  if (config.order && item) out.push(["order.times", { lines: [{ id: item.id, qty: 1 }] }], ["quote.get", { kind: "order", lines: [{ id: item.id, qty: 1 }] }]);
  return out;
}

test("nothing answers from a half-filled shop: early answers are the ones that stay", async () => {
  for (const trade of TRADES) {
    const rig = await start(all[trade](), { at: TUESDAY, demo: true });
    const visitor = rig.ctx({ kind: "public" });
    const asked = [];
    let early = 0; // answered while there was more to come
    let wasEmpty = null;
    const isFilling = async () => (await rig.rows("counters", { id: "sample:filling" })).length > 0;
    await Seed().fill(rig.ctx(rig.system), {
      onFirst: () => {
        wasEmpty = rig.rows("clients").then((rows) => rows.length === 0);
        for (const [op, args] of questionsOf(rig)) {
          asked.push((async () => {
            const isWhole = await Seed().wait(visitor, op, args);
            assert.equal(isWhole, !(await isFilling()), op);
            if (!isWhole) early += 1;
            return [op, args, await rig.call(op, args)];
          })());
        }
        // Whoever signs in, or books, reads or changes what comes last.
        asked.push((async () => {
          assert.equal(await Seed().wait(rig.ctx(rig.system), "admin.today", {}), true);
          assert.equal(await isFilling(), false);
        })(), (async () => {
          assert.equal(await Seed().wait(visitor, "book.start", {}), true);
          assert.equal(await isFilling(), false);
        })());
      }
    });
    assert.equal(await wasEmpty, true, trade + ": the first part is not all of it");
    for (const answer of await Promise.all(asked)) {
      if (!answer) continue;
      const [op, args, before] = answer;
      assert.deepEqual(before, await rig.call(op, args), trade + ": " + op + " " + JSON.stringify(args));
    }
    assert.ok(early > 2, trade + ": " + early + " answers did not have to wait for the past");
    await rig.check();
  }
});

test("a page that is closed while its demo is filled: the next one finishes it, and it is the same demo", async () => {
  // Closed before the first part is written, or in the middle of writing one.
  const cuts = [["barber", 0, false], ["barber", 1, true], ["barber", 2, true], ["restaurant", 2, false]];
  const wholes = { barber: await contents(await seeded(barber())), restaurant: await contents(await seeded(restaurant())) };
  for (const [trade, parts, isMidway] of cuts) {
    const whole = wholes[trade];
    const cut = await start(all[trade](), { at: TUESDAY, demo: true });
    const ctx = cut.ctx(cut.system);
    let writes = 0;
    const never = new Promise(() => {});
    await new Promise((closed) => {
      const half = (fn) => cut.store.tx(async (tx) => { await fn(tx); throw new Error("closed"); }).catch(closed); // the browser forgets it
      ctx.store = Object.assign({}, cut.store, {
        tx: (fn) => {
          writes += 1;
          if (writes <= parts) return cut.store.tx(fn);
          if (isMidway) half(fn);
          else closed();
          return never;
        }
      });
      Seed().fill(ctx).catch(() => {});
    });
    assert.equal((await cut.rows("counters", { id: "sample:filling" }))[0].value, parts);
    cut.clock.forward("5m"); // it is opened again a little later
    assert.equal(await Seed().wait(cut.ctx(cut.system), "admin.today", {}), true);
    const now = await contents(cut);
    assert.deepEqual(Object.keys(now), Object.keys(whole));
    const names = (rows) => rows.map((row) => row.id); // staff: the test's own owner is there too, with a number by chance
    for (const table of Object.keys(whole).filter((name) => name !== "counters" && name !== "staff")) assert.deepEqual(names(now[table]), names(whole[table]), trade + " " + parts + " " + table);
    await cut.ok("sys.sweep", {}, cut.system);
    await cut.check();
  }
});

test("started again while it is still being filled: the first one stops, and the shop is there once", async () => {
  const rig = await start(barber(), { at: TUESDAY, demo: true });
  const old = rig.ctx(rig.system);
  old.store = Object.assign({}, rig.store); // another tab has its own
  let second = null;
  const first = await Seed().fill(old, {
    onFirst: () => {
      second = (async () => {
        await rig.store.reset();
        rig.clock.forward("3h");
        return Seed().fill(rig.ctx(rig.system));
      })();
    }
  });
  assert.equal(first.filled, false);
  assert.equal((await second).filled, true);
  const other = await start(barber(), { at: TUESDAY, demo: true });
  other.clock.forward("3h");
  await Seed().fill(other.ctx(other.system));
  assert.deepEqual((await rig.rows("bookings")).map((row) => row.id).sort(), (await other.rows("bookings")).map((row) => row.id).sort());
  assert.equal((await rig.rows("counters", { id: "sample:filling" })).length, 0);
  await rig.check();
});
