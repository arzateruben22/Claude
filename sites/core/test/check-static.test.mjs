/* The static checker, checked: one good site passes, and each fault put into it is reported.
   node --test sites/core/test/check-static.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const TOOL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "tools", "check-static.mjs");

const SHOP = `window.SHOP = {
  id: "sample", name: "Sample Barbers", trade: "barber", demo: true, tz: "America/Los_Angeles",
  phoneLabel: "(555) 010-0100", address: { line1: "1 Sample Street", city: "Torrance", region: "CA", postal: "90501" },
  hours: { 0: null, 2: ["10:00", "19:00"], 5: [["11:00", "14:30"], ["17:00", "22:00"]] },
  services: [
    { id: "skin-fade", name: "Skin fade", minutes: 45, priceCents: 4500 },
    { id: "line-up", name: "Line up", minutes: 15, priceCents: 1550 },
    { id: "secret", name: "Not shown", minutes: 15, priceCents: 9900, hidden: true }
  ],
  packs: [{ id: "five", name: "Five cuts", priceCents: 20000, serviceId: "skin-fade", count: 5 }]
};
`;
const INDEX = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Sample Barbers</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<link rel="stylesheet" href="style.css"></head><body>
<p>Demo site: sample prices, hours and address</p>
<ul><li>Skin <b>fade</b> <span>$45</span></li><li>Line up $15.50</li><li>Five cuts $200</li></ul>
<table><tr><th>Tuesday</th><td>10 AM to 7 PM</td></tr><tr><th>Friday</th><td>11 AM to 2:30 PM, 5 PM to 10 PM</td></tr></table>
<p>1 Sample Street, Torrance. (555) 010-0100</p>
<script defer src="shop.js"></script><script defer src="app.js"></script></body></html>
`;
const ACCOUNT = `<!DOCTYPE html><html lang="en"><head><title>Your booking</title><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"></head><body><p>Demo site</p></body></html>`;
const APP = `(function () { var el = document.createElement("p"); el.textContent = SHOP.name; el.innerHTML = ""; /* x.innerHTML = value */ })();\n`;
const GOOD = { "shop.js": SHOP, "index.html": INDEX, "account.html": ACCOUNT, "app.js": APP, "style.css": "body { color: #111 }", "README.md": "Sample" };

function run(change) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "static-"));
  try {
    const files = { ...GOOD, ...change };
    for (const [name, body] of Object.entries(files)) if (body !== null) fs.writeFileSync(path.join(dir, name), body);
    const r = spawnSync(process.execPath, [TOOL, dir], { encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("a good site passes", () => {
  const r = run({});
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS/);
});

const faults = [
  ["a price that differs", { "index.html": INDEX.replace("$45", "$48") }, /missing 1 price\(s\).*Skin fade \$45/],
  ["a price that is only part of another number", { "index.html": INDEX.replace("$45", "$450") }, /missing 1 price\(s\)/],
  ["a missing name", { "index.html": INDEX.replace("Line up", "Shape up") }, /missing 1 of 3 names.*Line up/],
  ["a pack that is not on the page", { "index.html": INDEX.replace("Five cuts $200", "") }, /Five cuts/],
  ["hours that differ", { "index.html": INDEX.replace("2:30 PM", "3 PM") }, /missing opening hours.*14:30/],
  ["facts that only a script adds", { "index.html": INDEX.replace("Line up $15.50", "").replace("</body>", "<script>var a = 'Line up $15.50'</script></body>") }, /Line up/],
  ["a missing address", { "index.html": INDEX.replace("1 Sample Street", "Downtown") }, /missing the address/],
  ["noindex without nofollow", { "account.html": ACCOUNT.replace("noindex, nofollow", "noindex") }, /account\.html: needs <meta name="robots"/],
  ["no referrer rule on a page for emailed links", { "account.html": ACCOUNT.replace(/<meta name="referrer"[^>]*>/, "") }, /no-referrer/],
  ["a demo that does not say so", { "account.html": ACCOUNT.replace("Demo site", "Welcome") }, /does not say it is a demo/],
  ["a script from another host", { "index.html": INDEX.replace("</body>", "<script src=\"https://cdn.example.com/x.js\"></script></body>") }, /loads from another host/],
  ["a font from another host", { "style.css": "@import url(https://fonts.example.com/css);" }, /style\.css: loads from another host/],
  ["a card field", { "account.html": ACCOUNT.replace("</body>", "<input autocomplete=\"cc-number\"></body>") }, /draws a card field/],
  ["a value put on the page as HTML", { "app.js": "var el; el.innerHTML = '<b>' + name + '</b>';" }, /app\.js:1: puts a value on the page as HTML/],
  ["a template literal with a value", { "app.js": "var el;\nel.innerHTML = `<b>${name}</b>`;" }, /app\.js:2: puts a value/],
  ["insertAdjacentHTML", { "app.js": "el.insertAdjacentHTML('beforeend', row)" }, /puts a value on the page as HTML/],
  ["a secret key", { "app.js": "var k = '" + "sk_" + "test_" + "abcdefghijklmnop1234" + "';" }, /Stripe secret key/],
  ["a project address", { "app.js": "var u = 'https://" + "abcdefghijklmnopqrst" + ".supabase.co';" }, /Supabase project address/],
  ["a page that stops zooming", { "index.html": INDEX.replace("initial-scale=1", "initial-scale=1, maximum-scale=1") }, /stops people from zooming/],
  ["a new tab without noopener", { "index.html": INDEX.replace("</body>", "<a href=\"https://example.com\" target=\"_blank\">Map</a></body>") }, /noopener/],
  ["a shop file that is not on window", { "shop.js": SHOP.replace("window.SHOP =", "const SHOP =") }, /does not set window\.SHOP/],
  ["a shop file with a syntax error", { "shop.js": "window.SHOP = {" }, /shop\.js does not run/]
];
for (const [name, change, expected] of faults) {
  test("reports " + name, () => {
    const r = run(change);
    assert.equal(r.code, 1, "should fail: " + r.out);
    assert.match(r.out, expected);
  });
}
