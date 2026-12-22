// One order in several packages, and Edit order (Dec 22 2026; functions/_shared/packages.ts, through functions/studio's own handler).
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-packages.mjs   (from lumevina/)
import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };
const net = makeNet();
const K = await import("../functions/_shared/packages.ts");
const { lookUpOrder } = await import("../functions/_shared/lookups.ts");
let passed = 0, failed = 0;
const test = async (name, fn) => { net.emails.length = 0; try { await fn(); passed++; console.log("  ✓", name); } catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.stack ?? e).split("\n").slice(0, 7).join("\n      ")); } };

const L = (id, fulfill, qty = 1, price_cents = 4000) => ({ id, name: id[0].toUpperCase() + id.slice(1), qty, price_cents, fulfill, base_cents: 5000, holiday_pct: 20 });
const addr = { name: "Bea Lane", street: "1 Sample St", apt: "", city: "Pasadena", state: "CA", zip: "91101" };
const setup = (items, over = {}, stock = {}) => {
  const o = { id: "11111111-1111-4111-8111-111111111111", ref: "LUM-11111111", status: "paid", email: "bea@example.com", name: "Bea Lane", delivery: "ship", items, gifts: [], address: addr, stripe_payment_intent: "pi_1",
    fulfill_status: "new", fulfillment: "drop", status_history: [], total_cents: 22352, shipping_cents: 631, tax_cents: 0, paid_at: "2026-12-21T00:00:00Z", created_at: "2026-12-21T00:00:00Z", ...over };
  const spa = items.filter((i) => i.fulfill === "spa");
  const db = makeDb({ orders: [o], shipments: spa.length && o.delivery === "ship" ? [{ id: "s1", order_ref: "pi_1", status: "to_ship", items: spa.map(({ id, name, qty }) => ({ id, name, qty })), charged_cents: 631, package: "mailer", weight_oz: 9 }] : [],
    products: ["cleanser", "toner", "cream", "mask"].map((id) => ({ id, name: id, stock: stock[id] ?? 5 })) });
  db.rpc = async (_n, { p_items }) => { for (const i of p_items) { const p = db.tables.products.find((x) => x.id === i.id); if (p?.stock != null) p.stock = Math.max(0, p.stock - i.qty); } return { data: [], error: null }; };
  return { db, get o() { return structuredClone(db.tables.orders[0]); }, stock: (id) => db.tables.products.find((p) => p.id === id).stock, open: () => db.tables.shipments.filter((s) => s.status === "to_ship"), sent: () => db.tables.shipments.filter((s) => s.status === "shipped") };
};
const sum = (o) => o.items.reduce((s, i) => s + i.qty * i.price_cents, 0);

console.log("\nEdit order");
await test("all supplier → half from her shelf: count, packing list and total are right; no email", async () => {
  const t = setup([L("cleanser", "drop"), L("toner", "drop"), L("mask", "drop")]), before = sum(t.o);
  const r = await K.editOrder(t.db, t.o, { shelf: { cleanser: 1, toner: 1, mask: 0 } });
  assert.equal(r.ok, true); assert.deepEqual(t.o.items.map((i) => i.fulfill), ["spa", "spa", "drop"]);
  assert.equal(t.o.fulfillment, "mixed"); assert.equal(t.stock("cleanser"), 4); assert.equal(t.stock("mask"), 5);
  assert.equal(t.open().length, 1); assert.deepEqual(t.open()[0].items.map((i) => i.id), ["cleanser", "toner"]); assert.equal(t.open()[0].zip, "91101");
  assert.equal(sum(t.o), before); assert.equal(t.o.total_cents, 22352); assert.equal(net.emails.length, 0);
  assert.equal(t.o.items[0].holiday_pct, 20);
});
await test("and back again: the count returns and nothing is left to pack", async () => {
  const t = setup([L("cleanser", "spa"), L("mask", "drop")]);
  await K.editOrder(t.db, t.o, { shelf: { cleanser: 0 } });
  assert.equal(t.stock("cleanser"), 6); assert.equal(t.open().length, 0); assert.equal(t.o.fulfillment, "drop");
});
await test("two of one product can be split; back to one line after", async () => {
  const t = setup([L("cream", "drop", 2)]), before = sum(t.o);
  await K.editOrder(t.db, t.o, { shelf: { cream: 1 } });
  assert.deepEqual(t.o.items.map((i) => [i.fulfill, i.qty]), [["spa", 1], ["drop", 1]]); assert.equal(sum(t.o), before);
  await K.editOrder(t.db, t.o, { shelf: { cream: 2 } });
  assert.deepEqual(t.o.items.map((i) => [i.fulfill, i.qty]), [["spa", 2]]); assert.equal(t.stock("cream"), 3); assert.equal(sum(t.o), before);
});
await test("her count says 0: allowed, she's told, and undoing it doesn't invent stock", async () => {
  const t = setup([L("cleanser", "drop")], {}, { cleanser: 0 });
  const r = await K.editOrder(t.db, t.o, { shelf: { cleanser: 1 } });
  assert.deepEqual(r.short, ["Cleanser"]); assert.equal(t.stock("cleanser"), 0);
  await K.editOrder(t.db, t.o, { shelf: { cleanser: 0 } }); assert.equal(t.stock("cleanser"), 0);
});
await test("a new address reaches the order and the packing list; a bad one is refused and nothing changes", async () => {
  const t = setup([L("cleanser", "spa")]);
  assert.equal((await K.editOrder(t.db, t.o, { address: { ...addr, zip: "9110" } })).field, "zip");
  assert.equal((await K.editOrder(t.db, t.o, { address: { ...addr, state: "ZZ" } })).field, "state");
  assert.equal(t.o.address.zip, "91101");
  await K.editOrder(t.db, t.o, { address: { ...addr, street: "9 New Ave", zip: "91105" } });
  assert.equal(t.o.address.street, "9 New Ave"); assert.equal(t.open()[0].zip, "91105"); assert.equal(t.open()[0].weight_oz, 9);
});
await test("saving with nothing changed changes nothing", async () => {
  const t = setup([L("cleanser", "spa"), L("mask", "drop")]);
  const r = await K.editOrder(t.db, t.o, { shelf: { cleanser: 1, mask: 0 }, address: addr, delivery: "ship" });
  assert.deepEqual(r.changed, []); assert.equal(t.o.status_history.length, 0); assert.equal(t.stock("cleanser"), 5);
});
await test("pickup → ship it, and ship → pickup", async () => {
  const t = setup([L("cleanser", "pickup")], { delivery: "pickup", address: null, fulfill_status: "ready" });
  assert.equal((await K.editOrder(t.db, t.o, { delivery: "ship", address: {} })).reason, "address");
  await K.editOrder(t.db, t.o, { delivery: "ship", address: addr });
  assert.equal(t.o.delivery, "ship"); assert.equal(t.o.fulfill_status, "new"); assert.equal(t.open().length, 1); assert.equal(t.stock("cleanser"), 5);
  const u = setup([L("cleanser", "spa"), L("mask", "drop")]);
  await K.editOrder(u.db, u.o, { delivery: "pickup" });
  assert.equal(u.o.delivery, "pickup"); assert.deepEqual(u.o.items.map((i) => i.fulfill), ["pickup", "pickup"]); assert.equal(u.open().length, 0); assert.equal(u.stock("mask"), 4); assert.equal(u.stock("cleanser"), 5);
});
await test("a cancelled or refunded order, too many, or a sent line: refused", async () => {
  assert.equal((await K.editOrder(setup([]).db, setup([L("mask", "drop")], { status: "refunded" }).o, {})).reason, "closed");
  const t = setup([L("mask", "drop")]); assert.equal((await K.editOrder(t.db, t.o, { shelf: { mask: 2 } })).reason, "quantity");
});

console.log("\nPackages");
await test("shelf first, supplier later: two emails, each its own items and number; shipped only at the end", async () => {
  const t = setup([L("cleanser", "spa"), L("toner", "spa"), L("mask", "drop")]);
  let r = await K.sendPackage(t.db, t.o, ["spa:cleanser", "spa:toner"], "9400111", "USPS");
  assert.equal(r.part, true); assert.equal(r.emailed, true); assert.equal(t.o.fulfill_status, "new"); assert.equal(t.sent().length, 1); assert.equal(t.open().length, 0);
  assert.match(net.emails[0].subject, /^Part of your order/); assert.match(net.emails[0].text, /In this package: 1 × Cleanser 1 × Toner/); assert.match(net.emails[0].text, /Still on its way.*1 × Mask/);
  assert.equal((await K.sendPackage(t.db, t.o, ["spa:cleanser"], "9400111", "USPS")).reason, "nothing");   // tapped twice
  const mid = await lookUpOrder(t.db, "bea@example.com", {}); assert.match(mid.orders[0].where, /1 package sent.*Still to come.*Mask/); assert.equal(mid.links.length, 1);
  r = await K.sendPackage(t.db, t.o, ["drop:mask"], "1Z999", "UPS");
  assert.equal(r.part, false); assert.equal(t.o.fulfill_status, "shipped"); assert.match(net.emails[1].subject, /^The rest of your order/); assert.match(net.emails[1].html, /ups\.com/); assert.doesNotMatch(net.emails[1].text, /Cleanser/);
  const end = await lookUpOrder(t.db, "bea@example.com", {}); assert.equal(end.links.length, 2); assert.match(end.links[1].url, /1Z999/);
  assert.equal(t.sent()[0].tracking, "9400111");
});
await test("only some of the shelf items in a box: the rest stay on the packing list", async () => {
  const t = setup([L("cleanser", "spa"), L("toner", "spa")]);
  await K.sendPackage(t.db, t.o, ["spa:toner"], "9400222", "USPS");
  assert.deepEqual(t.sent()[0].items.map((i) => i.id), ["toner"]); assert.deepEqual(t.open()[0].items.map((i) => i.id), ["cleanser"]); assert.equal(t.open()[0].charged_cents, 0);
});
await test("one package: the same plain email as always", async () => {
  const t = setup([L("cleanser", "spa")]); await K.sendPackage(t.db, t.o, null, "9400333", "USPS");
  assert.equal(net.emails[0].subject, "Your order LUM-11111111 has shipped"); assert.doesNotMatch(net.emails[0].text, /In this package/); assert.equal(t.o.tracking, "9400333");
});
await test("wrong number: fixed on that package only, and emailed unless she says no", async () => {
  const t = setup([L("cleanser", "spa"), L("mask", "drop")]);
  await K.sendPackage(t.db, t.o, ["spa:cleanser"], "9400111", "USPS"); await K.sendPackage(t.db, t.o, ["drop:mask"], "1Z999", "UPS");
  const p = K.packagesOf(t.o).find((x) => x.tracking === "9400111").p; net.emails.length = 0;
  await K.fixPackage(t.db, t.o, p, "9400999", "USPS", true);
  assert.deepEqual(K.packagesOf(t.o).map((x) => x.tracking).sort(), ["1Z999", "9400999"]); assert.equal(t.sent()[0].tracking, "9400999"); assert.match(net.emails[0].subject, /^New tracking/); assert.equal(t.o.fulfill_status, "shipped");
  await K.fixPackage(t.db, t.o, p, "9400998", "USPS", false); assert.equal(net.emails.length, 1);
});
await test("not sent yet: that package waits again, the other stays sent, the packing list has it back", async () => {
  const t = setup([L("cleanser", "spa"), L("toner", "spa"), L("mask", "drop")]);
  await K.sendPackage(t.db, t.o, ["spa:cleanser"], "9400111", "USPS"); await K.sendPackage(t.db, t.o, ["drop:mask"], "1Z999", "UPS"); net.emails.length = 0;
  await K.undoPackage(t.db, t.o, K.packagesOf(t.o)[0].p);
  assert.equal(t.open().length, 1); assert.deepEqual(t.open()[0].items.map((i) => i.id), ["cleanser", "toner"]); assert.equal(t.sent().length, 0);
  assert.equal(K.packagesOf(t.o).length, 1); assert.equal(t.o.fulfill_status, "new"); assert.equal(net.emails.length, 0);
});
await test("ordered from one supplier, not the others", async () => {
  const t = setup([L("cleanser", "drop"), L("mask", "drop")]);
  await K.markStep(t.db, t.o, ["drop:mask"], "ordered"); assert.equal(t.o.fulfill_status, "new"); assert.equal(t.o.items[1].step, "ordered");
  await K.markStep(t.db, t.o, ["drop:cleanser"], "ordered"); assert.equal(t.o.fulfill_status, "ordered"); assert.equal(net.emails.length, 0);
});
await test("an order sent before this change reads as one package, and can be corrected", async () => {
  const t = setup([L("cleanser", "drop"), L("mask", "drop")], { fulfill_status: "shipped", tracking: "9400OLD", carrier: "USPS", status_history: [{ status: "shipped", at: "2026-12-21T01:00:00Z" }] });
  assert.equal(K.packagesOf(t.o).length, 1); await K.undoPackage(t.db, t.o, "1"); assert.equal(t.o.fulfill_status, "new"); assert.equal(t.o.tracking, null);
});
await test("one step back, quietly", async () => {
  for (const [a, b] of [["picked_up", "ready"], ["ready", "new"], ["cancelled", "new"]]) { const t = setup([L("cleanser", "pickup")], { delivery: "pickup", fulfill_status: a }); await K.stepBack(t.db, t.o); assert.equal(t.o.fulfill_status, b); }
  const t = setup([L("cleanser", "spa")]); await K.sendPackage(t.db, t.o, null, "9", "USPS"); t.db.tables.orders[0].fulfill_status = "delivered"; await K.stepBack(t.db, t.o); assert.equal(t.o.fulfill_status, "shipped");
});
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
