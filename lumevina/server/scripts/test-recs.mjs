// Recommended for You (Dec 19 2026, Evelyn): the products she picks in a client's chart, and her note, show in their profile
// with Add to cart. Runs the real client-plans function under Node with a fake database.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-recs.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

const KEY = "test-studio-key-0123456789";
const env = { STUDIO_KEY: KEY, SUPABASE_ANON_KEY: "anon" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
await import("../functions/client-plans/index.ts");
const [fn] = handlers;
const { cleanPlan } = await import("../functions/_shared/plans.ts");

let passed = 0, failed = 0;
const test = async (name, f) => {
  try { await f(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const studio = async (body) => { const r = await fn(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": KEY }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
const client = async (token, body) => { const r = await fn(new Request("https://x.test/f", { method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
const plan = { skinType: "Oily", goal: "Clear skin", morning: [{ id: "cleanser", name: "Cleanser", how: "AM" }] };

console.log("\nRecommended for You");
await test("Evelyn saves picks and a note for a client with no skin plan yet; the client reads them (and no plan shows)", async () => {
  globalThis.__db = makeDb({ client_plans: [], clients: [], client_photos: [] }); globalThis.__users = { tok: "ana@example.com" };
  const s = await studio({ action: "recs_save", email: "Ana@Example.com", name: "Ana Ruiz", ids: ["serum", "spf", "serum"], note: "Serum at night, SPF every morning." });
  assert.equal(s.status, 200); assert.deepEqual(s.j.recs.ids, ["serum", "spf"]); assert.equal(s.j.recs.note, "Serum at night, SPF every morning.");
  const m = await client("tok", { action: "mine" });
  assert.deepEqual(m.j.plan.recs.ids, ["serum", "spf"]);
  assert.equal(m.j.plan.goal, ""); assert.equal(m.j.plan.morning.length, 0, "an empty plan otherwise (the profile shows no skin plan)");
  assert.deepEqual((await studio({ action: "recs_get", email: "ana@example.com" })).j.recs.ids, ["serum", "spf"]);
});
await test("saving with a skin plan keeps the plan; saving the skin plan later keeps the picks", async () => {
  globalThis.__db = makeDb({ client_plans: [{ email: "ana@example.com", name: "Ana Ruiz", plan: cleanPlan(plan), updated_at: "2026-12-01T00:00:00Z" }], clients: [] });
  await studio({ action: "recs_save", email: "ana@example.com", ids: ["serum"], note: "" });
  let row = globalThis.__db.tables.client_plans[0];
  assert.equal(row.plan.goal, "Clear skin"); assert.deepEqual(row.plan.recs.ids, ["serum"]);
  await studio({ action: "save", email: "ana@example.com", name: "Ana Ruiz", plan: { ...plan, goal: "Clear skin by spring" } });   // the skin plan editor (no recs in it)
  row = globalThis.__db.tables.client_plans[0];
  assert.equal(row.plan.goal, "Clear skin by spring"); assert.deepEqual(row.plan.recs.ids, ["serum"], "the picks survive the skin plan editor");
});
await test("clearing every pick and the note takes the section away (the plan stays)", async () => {
  globalThis.__db = makeDb({ client_plans: [{ email: "ana@example.com", name: "Ana", plan: cleanPlan({ ...plan, recs: { ids: ["serum"], note: "x" } }) }], clients: [] });
  const s = await studio({ action: "recs_save", email: "ana@example.com", ids: [], note: "  " });
  assert.equal(s.j.recs, null);
  const row = globalThis.__db.tables.client_plans[0];
  assert.equal(row.plan.recs, undefined); assert.equal(row.plan.goal, "Clear skin");
});
await test("a note alone is kept; odd ids are dropped; at most 12", async () => {
  globalThis.__db = makeDb({ client_plans: [], clients: [] });
  assert.equal((await studio({ action: "recs_save", email: "ana@example.com", ids: [], note: "Come see me before buying." })).j.recs.note, "Come see me before buying.");
  const many = Array.from({ length: 20 }, (_, i) => "p" + i).concat(["<script>", ""]);
  assert.deepEqual((await studio({ action: "recs_save", email: "ana@example.com", ids: many })).j.recs.ids, many.slice(0, 12));
});
await test("only Evelyn can read or change them (no studio key: refused); a client only gets their own", async () => {
  globalThis.__db = makeDb({ client_plans: [{ email: "ana@example.com", plan: cleanPlan({ recs: { ids: ["serum"] } }) }], clients: [] }); globalThis.__users = { tok2: "bo@example.com" };
  const r = await fn(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "recs_save", email: "ana@example.com", ids: ["x"] }) }));
  assert.ok(r.status >= 400);
  const g = await fn(new Request("https://x.test/f", { method: "POST", body: JSON.stringify({ action: "recs_get", email: "ana@example.com" }) }));
  assert.ok(g.status >= 400);
  assert.equal((await client("tok2", { action: "mine" })).j.plan, null, "another client sees nothing of Ana's");
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
