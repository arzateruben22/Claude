/* The words of the console and of the parts, read as text: what a person reads is set with curved apostrophes
   (BUILDING.md section 4). Messages by text keep the straight ones, and none of them is written in these files.

   Run: node --test test/console-words.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CORE = fileURLToPath(new URL("../", import.meta.url));
const FILES = readdirSync(CORE + "console").filter((name) => name.endsWith(".js")).map((name) => "console/" + name).concat("parts.js");
const TEXT = /"(?:[^"\\\n]|\\.)*"/g;

/* Every "..." of the lines that are not a comment: [{ where, text }]. */
function strings(file) {
  return readFileSync(CORE + file, "utf8").split("\n").flatMap((line, at) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(line)) return [];
    return (line.match(TEXT) || []).map((text) => ({ where: file + ":" + (at + 1), text }));
  });
}

test("no straight apostrophe in a word a person reads: don’t, Ana’s, the shop’s", () => {
  const found = FILES.flatMap(strings).filter((one) => /[A-Za-z]'[A-Za-z]|^"'s\b|[a-z]'(?=[\s,.;:!?]|"$)/.test(one.text));
  assert.deepEqual(found.map((one) => one.where + " " + one.text), []);
});

test("a name gets its ’s whatever it ends in", async () => {
  for (const file of ["console/console.js", "console/people.js", "console/orders.js"]) {
    assert.match(readFileSync(CORE + file, "utf8"), /\? "’" : "’s"\)/, file);
  }
});

/* One function of console.js by its name, with lower() next to it: the file is a page's script and gives nothing out. */
function fromConsole(name) {
  const source = readFileSync(CORE + "console/console.js", "utf8");
  const cut = (one) => { const found = new RegExp("\\n  function " + one + "\\([^)]*\\) \\{\\n[\\s\\S]*?\\n  \\}\\n").exec(source); assert.ok(found, one + " is in console.js"); return found[0]; };
  return new Function(cut("lower") + cut(name) + "return " + name + ";")();
}

test("after a payment a card keeps its name, as on the button that charged it", () => {
  const paidHow = fromConsole("paidHow");
  assert.equal(paidHow("Visa ending 4242."), "Visa ending 4242.");
  assert.equal(paidHow("Mastercard ending 5969. The visit is paid."), "Mastercard ending 5969. The visit is paid.");
  assert.equal(paidHow("Cash."), "cash.");
  assert.equal(paidHow("Card reader."), "card reader.");
  assert.equal(paidHow("Gift card."), "gift card.");
});
