// Spot Me: the pure helpers of the Sessions inbox (js/inbox.js). Run: node scripts/test-inbox.mjs
import assert from "node:assert/strict";

const ls = new Map();
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { ls.set(k, String(v)); }, removeItem: (k) => { ls.delete(k); }, clear: () => ls.clear() };
globalThis.window = { SPOTME_CONFIG: {} };   // js/config.js blank: the demo
globalThis.document = { dispatchEvent: () => true };
const { agoLabel, rivalsLine } = await import("../js/inbox.js");

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok  " + name); };
const NOW = Date.parse("2026-12-15T12:00:00Z");
const ago = (ms) => new Date(NOW - ms).toISOString();

test("agoLabel: just now under a minute, then min, h and d ago; a future or bad date is just now", () => {
  assert.equal(agoLabel(ago(30e3), NOW), "just now");
  assert.equal(agoLabel(ago(5 * 60e3), NOW), "5 min ago");
  assert.equal(agoLabel(ago(59 * 60e3), NOW), "59 min ago");
  assert.equal(agoLabel(ago(90 * 60e3), NOW), "1 h ago");
  assert.equal(agoLabel(ago(23 * 3600e3), NOW), "23 h ago");
  assert.equal(agoLabel(ago(3 * 864e5), NOW), "3 d ago");
  assert.equal(agoLabel(ago(-10 * 60e3), NOW), "just now");
  assert.equal(agoLabel("nope", NOW), "just now");
});

test("rivalsLine: only when more people asked than there are spots", () => {
  assert.equal(rivalsLine(2, 1), "2 people asked for 1 spot. Locking one in closes the others.");
  assert.equal(rivalsLine(3, 2), "3 people asked for 2 spots. Locking 2 in closes the others.");
  assert.equal(rivalsLine(1, 1), "");
  assert.equal(rivalsLine(2, 2), "");
  assert.equal(rivalsLine(2, 0), "");
});

console.log(`inbox: ${passed} tests passed`);
