// Spot Me: the pure helpers of the Sessions inbox (js/inbox.js). Run: node scripts/test-inbox.mjs
import assert from "node:assert/strict";

const ls = new Map();
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { ls.set(k, String(v)); }, removeItem: (k) => { ls.delete(k); }, clear: () => ls.clear() };
globalThis.window = { SPOTME_CONFIG: {} };   // js/config.js blank: the demo
globalThis.document = { dispatchEvent: () => true };
const { agoLabel, rivalsLine, offWords, andList } = await import("../js/inbox.js");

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

test("LK3 offWords: Delete / Call it off says who is told (nobody, people waiting, someone locked in) and when it's inside 2 hours; the demo says what happens instead", () => {
  const far = new Date(NOW + 3 * 864e5).toISOString(), soon = new Date(NOW + 100 * 60e3).toISOString();
  assert.deepEqual(offWords({ startsAt: far, now: NOW, live: true }), { title: "Delete this session?", body: "It comes off the board straight away." });
  assert.deepEqual(offWords({ waiting: 2, startsAt: far, now: NOW, live: true }), { title: "Delete this session?", body: "2 people are waiting. They'll be told it's off." });
  assert.equal(offWords({ waiting: 1, startsAt: far, now: NOW, live: true }).body, "1 person is waiting. They'll be told it's off.");
  assert.deepEqual(offWords({ locked: ["Sam O."], waiting: 1, startsAt: far, now: NOW, live: true }), { title: "Call it off?", body: "Sam O. is locked in and will be told now." });
  assert.equal(offWords({ locked: ["Sam O.", "Dev P."], startsAt: soon, now: NOW, live: true }).body, "Sam O. and Dev P. are locked in and will all be told now. It's less than 2 hours away.");
  assert.equal(offWords({ locked: ["Sam O."], startsAt: far, now: NOW, live: false }).body, "Sam O. is locked in. The session comes off for everyone.");
  assert.equal(andList(["A", "B", "C"]), "A, B and C"); assert.equal(andList(["A"]), "A"); assert.equal(andList([]), "");
});

console.log(`inbox: ${passed} tests passed`);
