/* "Is it quick?", asked in a way that a busy machine does not change.

   A limit in milliseconds fails when the tests share the processor with other work, and passes slow code on a fast
   machine. So the limit is a number of yardsticks: a fixed piece of ordinary work, done right before and right after.
   Whatever slows the machine down slows both. The best of several rounds counts.

     import { quick } from "./pace.mjs";
     const answer = await quick("a month of free times", 10, () => rig.ok("slots.days", {...}));   // 10 yardsticks at most

   The work is done at least once and up to `rounds` times, so it has to be something that can be repeated. */

import assert from "node:assert/strict";

/* Objects, text, sorting and looking things up: what the core spends its time on. About 10 ms by itself. */
function yardstick() {
  const rows = [];
  for (let i = 0; i < 6000; i += 1) rows.push({ id: "r" + ((i * 7919) % 6000), at: (i * 104729) % 100003, lines: [{ id: "cut", qty: i % 5 }] });
  const copy = JSON.parse(JSON.stringify(rows));
  copy.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const byId = new Map(copy.map((row) => [row.id, row]));
  let sum = 0;
  for (const row of rows) sum += Object.assign({}, byId.get(row.id)).lines[0].qty;
  return sum;
}

/* Processor time in ms, so that waiting for a turn does not count. */
async function spent(work) {
  const from = process.cpuUsage();
  const out = await work();
  const used = process.cpuUsage(from);
  return { out, ms: (used.user + used.system) / 1000 };
}

export async function quick(name, most, work, { rounds = 8 } = {}) {
  for (let i = 0; i < 3; i += 1) yardstick(); // the first runs are slower than the rest
  let best = null;
  let answer;
  for (let i = 0; i < rounds && (best === null || best.times > most); i += 1) {
    const before = (await spent(yardstick)).ms;
    const done = await spent(work);
    const unit = Math.max(before, (await spent(yardstick)).ms, 0.1);
    if (i === 0) answer = done.out;
    if (best === null || done.ms / unit < best.times) best = { times: done.ms / unit, ms: done.ms };
  }
  const words = name + ": " + best.ms.toFixed(1) + " ms, " + best.times.toFixed(1) + " yardsticks of " + most;
  if (process.env.CORE_TEST_PACE) console.log(words);
  assert.ok(best.times <= most, words);
  return answer;
}
