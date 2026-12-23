// The Pirate Ship file copies Pirate Ship's own example spreadsheet (Dec 23 2026): names, order, pounds, no blank columns or rows.
//   node server/scripts/test-pirateship.mjs   (from lumevina/)
import assert from "node:assert/strict"; import fs from "node:fs"; import vm from "node:vm";
globalThis.window = {}; globalThis.document = {}; globalThis.localStorage = { getItem: () => null, setItem() {} };
vm.runInThisContext(fs.readFileSync("js/shipping.js", "utf8")); const S = window.LumevinaShip;
const THEIRS = ["Email", "Name", "Company", "Address", "Address Line 2", "City", "State", "Zipcode", "Country", "Order ID", "Order Items", "Pounds", "Length", "Width", "Height"];
const r = (o = {}) => ({ id: "x", order: "LUM-1", name: "Sample Client", address: { street: "1 Sample St", apt: "", city: "Pasadena", state: "CA", zip: "91101" }, items: [{ name: "Cleanser", qty: 1 }], pack: "mailer", oz: 10, ...o });
const parse = (t) => t.split("\r\n").map((l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1]).slice(0, l.match(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g).length - 1));
const check = (list) => { const g = parse(S.csv(list)), h = g[0]; assert.deepEqual(h, THEIRS.filter((c) => h.includes(c)), "their names, their order"); assert.equal(g.length, list.length + 1); g.forEach((x) => assert.equal(x.length, h.length)); h.forEach((_, k) => assert.ok(g.slice(1).some((x) => x[k] !== ""), h[k] + " is blank")); return { h, rows: g.slice(1).map((x) => Object.fromEntries(h.map((c, k) => [c, x[k]]))) }; };
let a = check([r()]); assert.ok(!a.h.includes("Address Line 2")); assert.equal(a.rows[0].Pounds, "0.625"); assert.ok(!S.csv([r()]).endsWith("\n"));
a = check([r(), r({ pack: "medium", oz: 34, address: { street: "2 Oak Ave, Bldg B", apt: "Apt 4", city: "Newport", state: "RI", zip: "02840" }, items: [{ name: "Toner", qty: 2 }, { name: "Mask", qty: 1 }] })]);
assert.equal(a.rows[1]["Address Line 2"], "Apt 4"); assert.equal(a.rows[1].Zipcode, "02840"); assert.equal(a.rows[1].Address, '"2 Oak Ave, Bldg B"'); assert.equal(a.rows[1]["Order Items"], '"2 x Toner, Mask"');
assert.deepEqual([a.rows[1].Length, a.rows[1].Width, a.rows[1].Height, a.rows[1].Pounds], ["8", "8", "6", "2.125"]); assert.ok(/^[\x00-\x7F]*$/.test(S.csv([r()])));
console.log("1 passed, 0 failed\n\n" + S.csv([r()]));
