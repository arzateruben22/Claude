// Spot Me: the pure helpers of the Sessions inbox (js/inbox.js). Run: node scripts/test-inbox.mjs
import assert from "node:assert/strict";

const ls = new Map();
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { ls.set(k, String(v)); }, removeItem: (k) => { ls.delete(k); }, clear: () => ls.clear() };
globalThis.window = { SPOTME_CONFIG: {} };   // js/config.js blank: the demo
globalThis.document = { dispatchEvent: () => true };
const { agoLabel, rivalsLine, offWords, andList } = await import("../js/inbox.js");
const { gateModel, plateOf, gateLabel } = await import("../js/gate.js");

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

/* slice GF: the gate on the Locked in card (js/gate.js), its model and its plate */
const at = (min) => new Date(NOW + min * 60e3).toISOString();
const entry = (o = {}) => ({ role: "partner", me_here: false, me_late: null,
  session: { id: "s1", starts_at: at(25), partners_wanted: 1, host: { id: "dev" } },
  people: [{ id: "dev", name: "Dev P.", here: false, late: 5 }], ...o });

test("BL-GF gateModel: one stream per person; each state from the entry (me locked, the host late and marked host)", () => {
  const m = gateModel(entry(), "checkin", [], "Chris Hall");
  assert.deepEqual(m.me, { name: "Chris Hall", state: "locked", late: null });
  assert.deepEqual(m.right, [{ id: "dev", name: "Dev P.", state: "late", late: 5, host: true }]);
  assert.equal(m.more, 0);
  assert.equal(m.opens, NOW - 5 * 60e3); assert.equal(m.closes, NOW + 55 * 60e3);
  assert.equal(gateModel(entry({ me_here: true, people: [{ id: "dev", name: "Dev P.", here: true, late: 5 }] }), "both").right[0].state, "here", "here wins over late");
  assert.equal(gateModel(entry({ me_late: 10 }), "checkin").me.state, "late");
  assert.equal(gateModel(entry({ me_late: 10, me_here: true }), "here").me.state, "here");
  assert.equal(gateModel(entry(), "checkin").me.name, "You", "no name: You");
});

test("BL-GF gateModel: a host's open seats are dashed rounds, a request waiting on the post is a requested seat; past 4 rounds the rest is +N", () => {
  const host = (pw, ppl, asking = []) => gateModel(entry({ role: "host", session: { id: "s9", starts_at: at(300), partners_wanted: pw, host: { id: "me" } }, people: ppl }), "ahead", asking);
  const maya = { id: "maya", name: "Maya L.", here: false, late: null };
  let m = host(3, [maya], [{ type: "request", from: { id: "ana", name: "Ana T." } }]);
  assert.deepEqual(m.right.map((p) => p.state), ["locked", "requested", "open"]);
  assert.equal(m.right[0].host, false, "on my own post nobody else is the host");
  assert.equal(m.right[1].name, "Ana T.");
  m = host(8, [maya]);
  assert.deepEqual(m.right.map((p) => p.state), ["locked", "open", "open"]); assert.equal(m.more, 5, "8 rounds: 3 drawn, +5");
  m = host(4, [maya]); assert.equal(m.right.length, 4); assert.equal(m.more, 0, "exactly 4 fit");
  assert.deepEqual(gateModel(entry(), "ahead", [{ type: "request", from: { id: "x", name: "X" } }]).right.map((p) => p.state), ["late"], "a partner's card never shows requests");
});

test("BL-GF plateOf: 28 min / 1 h 05 / 2 d 4 h to go; the ring fills across the 60-minute check-in window; now; ago; a tick when everyone is here", () => {
  const m = (min, phase = "ahead") => gateModel(entry({ session: { id: "s1", starts_at: at(min), partners_wanted: 1, host: { id: "dev" } } }), phase);
  assert.deepEqual(plateOf(m(28.5, "checkin"), NOW), { count: "28 min", unit: "to go", ring: 1.5 / 60, open: true, done: false });
  assert.deepEqual(plateOf(m(65), NOW), { count: "1 h 05", unit: "to go", ring: 0, open: false, done: false });
  assert.equal(plateOf(m(2 * 1440 + 4 * 60 + 10), NOW).count, "2 d 4 h");
  assert.equal(plateOf(m(0.4, "checkin"), NOW).count, "now"); assert.equal(plateOf(m(0.4, "checkin"), NOW).unit, "");
  assert.ok(Math.abs(plateOf(m(0, "checkin"), NOW).ring - 0.5) < 1e-9, "half full at the start");
  assert.deepEqual(plateOf(m(-8, "checkin"), NOW), { count: "8 min", unit: "ago", ring: 38 / 60, open: true, done: false });
  assert.deepEqual(plateOf(m(-8, "both"), NOW), { count: "", unit: "All here", ring: 1, open: true, done: true });
  assert.equal(plateOf(m(31), NOW).ring, 0, "not open yet");
});

test("BL-GF gateLabel: the scene as one sentence for a screen reader (who, each state, the countdown)", () => {
  assert.equal(gateLabel(gateModel(entry(), "checkin"), NOW), "You: locked in. Dev P. (host): running 5 min late. Starts in 25 min.");
  const host = gateModel(entry({ role: "host", session: { id: "s9", starts_at: at(-3), partners_wanted: 2, host: { id: "me" } }, me_here: true, people: [{ id: "m", name: "Maya L.", here: true }] }), "here");
  assert.equal(gateLabel(host, NOW), "You: here. Maya L.: here. An open seat. Started 3 min ago.");
  assert.equal(gateLabel(gateModel(entry({ me_here: true, people: [{ id: "dev", name: "Dev P.", here: true }] }), "both"), NOW), "You: here. Dev P. (host): here. Everyone's here.");
});

console.log(`inbox: ${passed} tests passed`);
