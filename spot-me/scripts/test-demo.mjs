/* The demo backend (demoApi in js/api.js) in Node, with a fake localStorage: the lock-in runs through the same twin
   functions as the server (js/lockin.js), the sample people answer on their script, older demo stores upgrade, and the
   seeded sample data keeps the app's own rules (Slice LK2c).
   Run: node scripts/test-demo.mjs */
import assert from "node:assert/strict";

const ls = new Map();
globalThis.localStorage = {
  getItem: (k) => (ls.has(k) ? ls.get(k) : null),
  setItem: (k, v) => { ls.set(k, String(v)); },
  removeItem: (k) => { ls.delete(k); },
  clear: () => ls.clear(),
};
globalThis.window = { SPOTME_CONFIG: {} };   // js/config.js blank: the demo
globalThis.document = { dispatchEvent: () => true };

const mod = await import("../js/api.js");
const { api } = mod;
const { PAIR_CAP } = await import("../js/workouts.js");
const { instantIn, ymdIn, minutesIn } = await import("../js/levels.js");
assert.equal(mod.LIVE, false, "blank config is the demo");

const KEY = "spotme_demo_v1";
const db = () => JSON.parse(ls.get(KEY));
const put = (d) => ls.set(KEY, JSON.stringify(d));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Sam's seeded ask (LK7) is left out unless a check asks for it, so the older counts stay what they were
const fresh = async (name = "Chris Hall", o = {}) => {
  ls.clear(); ls.set("spotme.demo.fast", "1"); await mod.signIn("chris@example.com", name);
  if (!o.sam) { const d = db(); d.autos = (d.autos || []).filter((a) => a.do !== "ask_in"); put(d); }
  // and Sam's seeded keep offer (G7) likewise
  if (!o.samKeep) { const d = db(); d.links = (d.links || []).filter((l) => !(l.from === "h3" && l.to === "me")); put(d); }
};
const row = async (id) => (await api.board()).sessions.find((s) => s.id === id);
const lines = async () => (await api.sessions()).recent.map((r) => r.line);

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.log("  FAIL " + name + "\n       " + (e && e.stack || e).toString().split("\n").slice(0, 3).join("\n       ")); process.exitCode = 1; }
}

await test("LS e2e#4 Spot me on Maya's session sends a request; she locks me in after the delay and I'm told", async () => {
  await fresh();
  const s = await row("s1");
  assert.equal(s.instant, false, "Maya's session is a request session");
  const r = await api.join("s1", s.starts_at);
  assert.equal(r.status, "requested");
  assert.equal(r.session.my, "requested");
  assert.ok(Date.parse(r.session.closes_at) === Date.parse(s.starts_at) - 3600e3, "closes an hour before");
  assert.equal((await api.sessions()).waiting.length, 1, "listed under Waiting");
  await wait(80);
  const after = await row("s1");
  assert.equal(after.my, "locked"); assert.equal(after.joined, true);
  assert.ok(after.partners.some((p) => p.id === "me"));
  assert.ok((await lines()).some((l) => /^Maya L\. locked you in · Legs · /.test(l)), "Recently: Maya L. locked you in");
  const pulse = await api.pulse({});
  assert.ok(pulse.inbox && pulse.inbox.news >= 1, "the pulse brings the Sessions count back");
  await api.seen();
  assert.equal((await api.sessions()).news, 0, "seen clears the news");
});

await test("LS e2e#5 Rhea passes: Not this time, no asking again, and Recently says she went with someone else", async () => {
  await fresh();
  const s = await row("s4");
  assert.equal((await api.join("s4", s.starts_at)).status, "requested");
  await wait(80);
  const after = await row("s4");
  assert.equal(after.my, "declined"); assert.equal(after.can_again, false);
  assert.ok((await lines()).some((l) => /^Rhea K\. went with someone else this time\./.test(l)));
  await assert.rejects(api.join("s4", s.starts_at), /closed to you/);
});

await test("LS e2e#6 Jonah never answers: Withdraw puts Spot me back; a request whose hour comes closes and says so", async () => {
  await fresh();
  const s = await row("s5");
  await api.join("s5", s.starts_at);
  await wait(80);
  assert.equal((await row("s5")).my, "requested", "Jonah never answers");
  const w = await api.cancel("s5", { only: "requested" });
  assert.equal(w.session.my, "out"); assert.equal(w.session.can_again, true);
  assert.equal((await api.join("s5", s.starts_at)).status, "requested", "a withdrawn request can be sent again");
  // let it run out: the session now starts in 59 minutes, so the request's hour has come
  const d = db(), x = d.sessions.find((y) => y.id === "s5"), T = new Date(Date.now() + 59 * 60000);
  Object.assign(x, { starts_at: T.toISOString(), date: ymdIn(T, x.tz), start_min: minutesIn(T, x.tz) - (minutesIn(T, x.tz) % 1) });
  put(d);
  assert.ok((await lines()).some((l) => /^Jonah R\. didn't answer in time for /.test(l)), "Recently: didn't answer in time");
  assert.equal(db().partners.find((p) => p.session_id === "s5" && p.lifter_id === "me").end_code, "timeout", "the sweep wrote it");
});

await test("LS e2e#7 the Test Day still joins at once", async () => {
  await fresh();
  const s = await row("s8");
  assert.equal(s.instant, true);
  const r = await api.join("s8", s.starts_at);
  assert.equal(r.status, "locked"); assert.equal(r.session.joined, true);
});

await test("LK2c two sample people ask to join my post at a sample gym; locking one in closes the other", async () => {
  await fresh();
  const T = new Date(Math.ceil((Date.now() + 26 * 3600e3) / 3600e3) * 3600e3), tz = "UTC";   // the next whole hour, its own date (late at night it is tomorrow's)
  const date = ymdIn(T, tz), start = minutesIn(T, tz);
  const r = await api.post({ level: "intermediate", gym_id: "s0001", gym: "", date, start_min: start, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" });
  assert.equal(r.samples, true); assert.equal(r.session.instant, false);
  await wait(150);
  const box = await api.sessions();
  assert.deepEqual(box.answer.map((a) => a.from.name).sort(), ["Rhea K.", "Sam O."], "Sam and Rhea asked");
  assert.equal(box.answer[0].rivals, 1);
  assert.equal(box.todo, 3, "two requests and the seeded Dev check-in");
  assert.equal((await row(r.session.id)).requests, 2, "own card: 2 people want in");
  await api.lock(r.session.id, "h3");
  const after = await api.sessions();
  assert.equal(after.answer.length, 0, "the other request closed (filled)");
  const mine = after.locked.filter((l) => l.session.id === r.session.id);
  assert.equal(mine.length, 1); assert.equal(mine[0].people[0].name, "Sam O.");
  assert.equal(db().partners.find((p) => p.lifter_id === "h4").end_code, "filled");
});

await test("GC Δ L18 a post at a real gym gets no sample requests", async () => {
  await fresh();
  const T = new Date(Date.now() + 30 * 3600e3);
  const r = await api.post({ level: "intermediate", gym_id: "g00eh", gym: "", date: ymdIn(T, "UTC"), start_min: 18 * 60, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" });
  assert.equal(r.samples, false);
  assert.deepEqual(db().autos, []);
});

await test("GC Δ L18 a post moved from a sample gym to a real gym gets no sample requests (LK2c review)", async () => {
  await fresh(); ls.set("spotme.demo.fast", "0");   // the samples would ask after 2.5 s
  const T = new Date(Date.now() + 30 * 3600e3);
  const base = { level: "intermediate", date: ymdIn(T, "UTC"), start_min: 18 * 60, focus: "Legs", partners_wanted: 2, note: "", open_to: "everyone" };
  const p = await api.post({ ...base, gym_id: "s0001", gym: "" });
  assert.equal(db().autos.filter((a) => a.do === "request").length, 2);
  await api.edit(p.session.id, { ...base, gym_id: "g00eh", gym: "" });
  assert.deepEqual(db().autos.filter((a) => a.session_id === p.session.id && a.do === "request"), [], "the edit drops the queued asks");
  // and an ask already queued never lands on a post that is now at a real gym, whatever moved it
  const d = db(), sid = p.session.id;
  d.autos.push({ id: "ax", at: 0, do: "request", who: "h3", session_id: sid }, { id: "ay", at: 0, do: "request", who: "h4", session_id: sid });
  put(d);
  await api.board();
  assert.deepEqual(db().partners.filter((r) => r.session_id === sid), [], "no h3/h4 rows");
});

await test("LS D33 a post under 2 hours away is instant: the first Spot me gets the spot", async () => {
  await fresh();
  const d = db(); d.sessions = d.sessions.filter((x) => x.id !== "lk-dev"); d.partners = d.partners.filter((x) => x.session_id !== "lk-dev"); put(d);   // the seeded Dev session sits 25 minutes out
  const T = new Date(Date.now() + 20 * 60000), m = minutesIn(T, "UTC");   // 20 minutes: clear of the seeded Leo session (115 out)
  const r = await api.post({ level: "intermediate", gym_id: "s0002", gym: "", date: ymdIn(T, "UTC"), start_min: m - (m % 5), focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" });
  assert.equal(r.session.instant, true);
});

await test("scan#120 a banned demo member can't post or join (live refuses too)", async () => {
  await fresh();
  const d = db(); d.me.banned = true; put(d);
  const s = await row("s8");
  await assert.rejects(api.join("s8", s.starts_at), /can't post or join right now/);
  const T = new Date(Date.now() + 30 * 3600e3);
  await assert.rejects(api.post({ level: "intermediate", gym_id: "s0001", gym: "", date: ymdIn(T, "UTC"), start_min: 18 * 60, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" }), /can't post or join right now/);
});

await test("LS e2e#23 a v1 store (partners inside sessions, no v) becomes v3: the joined session reads as Locked in", async () => {
  await fresh();
  const d = db();
  // as a v1 store looked: host objects, partners arrays, no lock-in columns, the old sample gym names
  const v1 = { ...d, v: undefined, partners: undefined, notices: undefined, autos: undefined, asks: undefined };
  v1.sessions = d.sessions.map((s) => {
    const { host_id, status, cancelled_at, hidden_at, cancel_code, visibility, instant, origin, origin_id, updated_at, ...rest } = s;
    return { ...rest, gym: s.sample && s.gym_id === "s0002" ? "Iron Works, Main St" : s.gym, gym_id: undefined, gym_key: undefined,
      partners: d.partners.filter((p) => p.session_id === s.id && p.status === "locked").map((p) => (p.lifter_id === "me" ? { ...d.me } : d.members[p.lifter_id])) };
  });
  v1.sessions.find((s) => s.id === "s1").partners.push({ ...d.me });
  delete v1.v; delete v1.partners;
  put(v1);
  const s1 = await row("s1");
  assert.equal(s1.my, "locked"); assert.equal(s1.joined, true);
  const up = db();
  assert.equal(up.v, 3);
  assert.ok(up.sessions.every((s) => s.host_id && s.status === "open" && !("partners" in s)), "every session in the v3 shape");
  assert.equal(up.sessions.find((s) => s.id === "s1").gym, "Sample Fitness · Demo City", "the v<2 step still runs");
  assert.ok(up.partners.some((p) => p.session_id === "s1" && p.lifter_id === "me" && p.status === "locked"));
  const n = up.partners.length;
  await api.board();
  assert.equal(db().partners.length, n, "safe to run twice: nothing doubled");
});

await test("LS e2e#23 a v2 store becomes v3 the same way", async () => {
  await fresh();
  const d = db();
  const v2 = { ...d, v: 2 };
  v2.sessions = d.sessions.map((s) => ({ ...s, partners: d.partners.filter((p) => p.session_id === s.id).map((p) => (p.lifter_id === "me" ? { ...d.me } : d.members[p.lifter_id])) }))
    .map(({ host_id, status, visibility, instant, ...rest }) => rest);
  v2.sessions.find((s) => s.id === "s8").partners.push({ ...d.me });
  delete v2.partners;
  put(v2);
  assert.equal((await row("s8")).my, "locked");
  assert.equal(db().v, 3);
});

await test("scan#12 #44 the samples renew when none is ahead, or on a new day, and the visitor's own sessions come along", async () => {
  await fresh();
  const T = new Date(Date.now() + 20 * 864e5);
  const mine = (await api.post({ level: "intermediate", gym_id: "g00eh", gym: "", date: ymdIn(T, "UTC"), start_min: 18 * 60, focus: "Legs", partners_wanted: 1, note: "far out", open_to: "everyone" })).session;
  await api.join("s1", (await row("s1")).starts_at);
  // every sample session has gone past (a week later), the member's own session is still ahead
  const d = db(), back = (t) => new Date(Date.parse(t) - 8 * 864e5).toISOString();
  for (const s of d.sessions) if (s.sample) s.starts_at = back(s.starts_at);
  put(d);
  const board = await api.board();
  assert.ok(board.sessions.filter((s) => s.sample).length >= 6, "a fresh sample board");
  assert.ok(board.sessions.some((s) => s.id === mine.id), "my far-out session is still mine");
  const up = db();
  assert.ok(up.sessions.some((s) => s.id === "s1" && Date.parse(s.starts_at) < Date.now()), "the past sample session I was in is kept (reviews hang on it)");
  assert.ok(up.sessions.some((s) => /^s1-\d$/.test(s.id) && Date.parse(s.starts_at) > Date.now()), "and Maya's fresh one takes the next id");
  assert.ok(up.partners.some((p) => p.session_id === "s1" && p.lifter_id === "me"), "my row came along");
  assert.equal(up.me.name, "Chris Hall");
  // a new day: rebuilt around today, even with samples still ahead
  const d2 = db(); d2.seededOn = "2000-01-01"; d2.sessions.find((s) => s.id === "s4").note = "stale"; put(d2);
  await api.board();
  assert.notEqual(db().sessions.find((s) => s.id === "s4").note, "stale");
  assert.deepEqual((await api.toConfirm()).workouts.map((w) => w.id), ["w-tagme"], "Dev's tag-me workout survives the new day (LK2c review)");
  assert.equal(db().seededOn, ymdIn(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"));
});

await test("scan#22 KNOWN#17 the seeded samples keep the app's rules", async () => {
  await fresh();
  const d = db();
  const open = d.sessions.filter((s) => s.sample && Date.parse(s.starts_at) > Date.now() && s.visibility === "board");
  const hosts = open.map((s) => s.host_id);
  assert.equal(new Set(hosts).size, hosts.length, "one open board session per host");
  assert.equal(open.find((s) => s.focus === "Test day").host_id, "h7", "the Test Day has its own host");
  for (const r of d.results) if (r.confirmed_by) {
    assert.notEqual(r.confirmed_by, r.entered_by, `${r.id} confirmed by whoever entered it`);
    assert.notEqual(r.confirmed_by, r.lifter_id, `${r.id} confirmed by the lifter`);
  }
  const per = {};
  for (const w of d.workouts) for (const c of w.confirmed || []) { const k = `${c}<${w.author} ${w.done_on.slice(0, 7)}`; per[k] = (per[k] || 0) + 1; }
  assert.ok(Object.values(per).every((n) => n <= PAIR_CAP), JSON.stringify(per));
  for (const w of d.workouts) for (const t of w.with || []) {
    if (w.author === "me" || t === "me") continue;
    assert.ok(d.links.some((l) => l.status === "accepted" && ((l.from === w.author && l.to === t) || (l.from === t && l.to === w.author))), `${w.author} tags ${t} unconnected`);
  }
  // the sample-to-sample links don't hide the seeded partner and conversation with me; no cold request is seeded (G7)
  assert.equal((await api.connections()).incoming.length, 0);
});

await test("scan#12 the confirm count reads the Test Day list's 14-day window (LK2c review)", async () => {
  await fresh();
  const now = await api.toConfirm();
  assert.ok(now.results > 0, "seeded results to confirm");
  const d = db();
  for (const s of d.sessions) if (/^td-/.test(s.id)) s.starts_at = new Date(Date.parse(s.starts_at) - 16 * 864e5).toISOString();
  put(d);
  assert.equal((await api.testDays()).testDays.length, 0);
  assert.equal((await api.toConfirm()).results, 0, "no count for results no list shows");
});

await test("LS 6.2 #5 Maya's board session starts at least 210 minutes after the seed", async () => {
  await fresh();
  const s = db().sessions.find((x) => x.id === "s1");
  assert.ok(Date.parse(s.starts_at) - Date.now() >= 210 * 60000 - 5000, s.starts_at);
});

await test("LS 1.5 Delete calls the session off (it stays in the store), and the samples' asks go with it", async () => {
  await fresh();
  const T = new Date(Date.now() + 30 * 3600e3);
  const r = await api.post({ level: "intermediate", gym_id: "s0001", gym: "", date: ymdIn(T, "UTC"), start_min: 18 * 60, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" });
  await api.remove(r.session.id);
  const s = db().sessions.find((x) => x.id === r.session.id);
  assert.equal(s.status, "cancelled"); assert.equal(s.cancel_code, "host");
  assert.deepEqual(db().autos, []);
  assert.ok(!(await api.board()).sessions.some((x) => x.id === r.session.id));
  void instantIn;
});

await test("LK2d review: Can't make it inside 2 hours sends nothing late until late_ok is true; LK4 an open check-in counts in todo", async () => {
  await fresh();
  const s = await row("s8");
  await api.join("s8", s.starts_at);
  const move = (mins) => { const d = db(); const x = d.sessions.find((y) => y.id === "s8"); x.starts_at = new Date(Date.now() + mins * 60000).toISOString();
    d.partners.find((p) => p.session_id === "s8" && p.lifter_id === d.me.id).locked_at = new Date(Date.now() - 3600e3).toISOString(); put(d); };
  move(20);
  const box = await api.sessions();
  assert.ok(box.locked.some((l) => l.session.id === "s8"), "locked, inside the check-in window");
  assert.equal(box.todo, 2, "two open check-ins: this one and the seeded Dev session (LK4 draws I'm here)");
  move(60);
  await assert.rejects(api.cancel("s8", { only: "locked" }), (e) => e.code === "would_be_late");
  await assert.rejects(api.leave("s8"), (e) => e.code === "would_be_late");
  assert.equal(db().partners.find((p) => p.session_id === "s8" && p.lifter_id === db().me.id).status, "locked", "nothing written");
  await api.cancel("s8", { only: "locked", late_ok: true });
  const r = db().partners.find((p) => p.session_id === "s8" && p.lifter_id === db().me.id);
  assert.equal(r.status, "cancelled"); assert.equal(r.late_cancel, true);
});

await test("LK3 SPEC 6.2 #2 sign-in seeds a private session with Leo 115 to 120 minutes out, locked two days ago: Can't make it is late, says so first, then ends it", async () => {
  await fresh();
  const leo = db().sessions.find((x) => x.id === "lk-leo");
  assert.ok(leo, "seeded"); assert.equal(leo.visibility, "private"); assert.equal(leo.host_id, "h7");
  const mins = (Date.parse(leo.starts_at) - Date.now()) / 60000;
  assert.ok(mins > 110 && mins < 120, `${mins} minutes out`);
  const box = await api.sessions();
  const card = box.locked.find((l) => l.session.id === "lk-leo");
  assert.equal(card.people[0].name, "Leo B."); assert.equal(card.role, "partner");
  assert.ok(!(await api.board()).sessions.some((x) => x.id === "lk-leo"), "never on the board");
  await assert.rejects(api.cancel("lk-leo", { only: "locked", reason: "work" }), (e) => e.code === "would_be_late");
  assert.equal(db().partners.find((p) => p.session_id === "lk-leo").status, "locked", "nothing written unwarned");
  const r = await api.cancel("lk-leo", { only: "locked", reason: "work", late_ok: true });
  assert.equal(r.late, true);
  const row = db().partners.find((p) => p.session_id === "lk-leo");
  assert.deepEqual([row.status, row.cancel_reason, row.late_cancel], ["cancelled", "work", true]);
  assert.equal(db().sessions.find((x) => x.id === "lk-leo").cancel_code, "empty", "a private session ends with its only partner");
  await mod.signOut(); await mod.signIn("chris@example.com", "Chris Hall");
  assert.ok(db().sessions.some((x) => x.id === "lk-leo-2" && x.status === "open"), "seeded again at the next sign-in");
});

await test("LK3 scan#9 demo: a moderator bans a sample I'm locked in with: the session is off, my card goes and Recently says so", async () => {
  await fresh();
  const d0 = db(); d0.sessions.find((x) => x.id === "s3").partners_wanted = 2; put(d0);   // room for me beside Leo
  const s3 = await row("s3");
  await api.join("s3", s3.starts_at); await wait(150);
  assert.ok((await api.sessions()).locked.some((l) => l.session.id === "s3"), "Dev locked me in");
  await api.demoModerator(true);
  await api.report("session", "s3", "Unsafe or harassing", "");
  const rep = (await api.modReports()).reports.find((x) => x.kind === "session");
  await api.modResolve(rep.id, { outcome: "actioned", ban: true });
  const box = await api.sessions();
  assert.ok(!box.locked.some((l) => l.session.id === "s3"), "the card goes");
  assert.ok(box.recent.some((x) => x.kind === "session_off" && /^Powerlifting with Dev P\. · .* is off\./.test(x.line)), JSON.stringify(box.recent.map((x) => x.line)));
  assert.equal(db().sessions.find((x) => x.id === "s3").cancel_code, "account");
  assert.ok(!(await api.board()).sessions.some((x) => x.host.id === "h2"), "nothing of Dev's on the board");
});

await test("LK3 S6a S6b demo: three reports only hide (my lock stays); a moderator's hide takes it down and tells me", async () => {
  await fresh();
  const s1 = await row("s1");
  await api.join("s1", s1.starts_at); await wait(150);
  assert.ok((await api.sessions()).locked.some((l) => l.session.id === "s1"), "Maya locked me in");
  const d = db();
  for (const who of ["h3", "h4", "h5"]) d.reports.push({ id: "r-" + who, kind: "session", subject: "s1", reason: "Spam or fake", text: "", at: new Date().toISOString(), reporter: who, count: 1, status: "open" });
  d.sessions.find((x) => x.id === "s1").hidden = true; put(d);   // what the third report does
  const hid = await api.sessions();
  assert.ok(hid.locked.some((l) => l.session.id === "s1"), "hidden by reports: the card stays ".trim());
  assert.equal(db().partners.find((p) => p.session_id === "s1" && p.lifter_id === "me").status, "locked");
  await api.demoModerator(true);
  await api.modResolve("r-h3", { outcome: "actioned", hide: true });
  const box = await api.sessions();
  assert.ok(!box.locked.some((l) => l.session.id === "s1"), "taken down: the card goes");
  const mine = db().partners.find((p) => p.session_id === "s1" && p.lifter_id === "me");
  assert.deepEqual([mine.status, mine.ended_by, mine.late_cancel], ["cancelled", "system", false]);
  assert.ok(box.recent.some((x) => x.kind === "session_off" && /^Legs with Maya L\. · .* is off\./.test(x.line)));
});

await test("LK4 SPEC 6.2 #1 sign-in seeds a private session with Dev 25 to 30 minutes out with his late note; I'm here, then Dev checks in a moment later: Both here", async () => {
  await fresh();
  const dev = db().sessions.find((x) => x.id === "lk-dev"), leo = db().sessions.find((x) => x.id === "lk-leo");
  assert.ok(dev, "seeded"); assert.equal(dev.host_id, "h2"); assert.equal(dev.visibility, "private");
  const mins = (Date.parse(dev.starts_at) - Date.now()) / 60000;
  assert.ok(mins > 24 && mins <= 30, `${mins} minutes out`);
  assert.ok(Math.abs(Date.parse(leo.starts_at) - Date.parse(dev.starts_at)) >= 90 * 60000, "Dev and Leo at least 90 minutes apart");
  let box = await api.sessions();
  const card = box.locked.find((l) => l.session.id === "lk-dev");
  assert.equal(card.people[0].late, 5, "Dev is running 5 min late");
  assert.equal(card.me_here, false);
  assert.ok(box.todo >= 1);
  const p = await api.pulse({});
  assert.deepEqual([p.inbox.bar.type, p.inbox.bar.id, p.inbox.bar.with], ["checkin", "lk-dev", "Dev P."], "the now-bar");
  const r = await api.checkin("lk-dev");
  assert.deepEqual([r.ok, r.again, r.here, r.need, r.everyone], [true, false, 1, 2, false]);
  assert.equal((await api.checkin("lk-dev")).again, true, "twice is fine");
  await wait(120);
  box = await api.sessions();
  const after = box.locked.find((l) => l.session.id === "lk-dev");
  assert.deepEqual([after.me_here, after.people[0].here], [true, true], "Dev checked in after me");
  assert.ok((await lines()).includes("Dev P. is here."));
  assert.equal(box.todo, 0); assert.equal((await api.pulse({})).inbox.bar, null);
  await assert.rejects(api.late("lk-dev", 5), /checked in already/);
});

await test("LK4 running late: 7 is refused, 10 is sent and counted, three at most; the sessions read says how many are left", async () => {
  await fresh();
  await assert.rejects(api.late("lk-leo", 7), /Pick 5, 10 or 15/);
  assert.deepEqual(await api.late("lk-leo", 10), { ok: true, minutes: 10, sent: 1 });
  await api.late("lk-leo", 5); await api.late("lk-leo", 15);
  const card = (await api.sessions()).locked.find((l) => l.session.id === "lk-leo");
  assert.deepEqual([card.me_late, card.late_left], [15, 0]);
  await assert.rejects(api.late("lk-leo", 5), (e) => e.code === "enough");
  await assert.rejects(api.checkin("lk-leo"), (e) => e.code === "early" && /^Check-in opens at \d{1,2}:\d\d [AP]M\.$/.test(e.message));
});

await test("LK4 SPEC 6.3 demo time jumps rewrite starts_at, date and start_min together; the end jump opens the review (check-in closed)", async () => {
  await fresh();
  assert.equal(mod.demoJump("lk-leo", "checkin"), true);
  const leo = db().sessions.find((x) => x.id === "lk-leo");
  const T = new Date(leo.starts_at);
  assert.ok(Math.abs(T - Date.now() - 20 * 60000) < 61000, "starts in 20 minutes");
  assert.deepEqual([leo.date, leo.start_min], [ymdIn(T, leo.tz), minutesIn(T, leo.tz)]);
  assert.ok(!(await api.toReview()).items.some((i) => i.session.id === "lk-leo"));
  await assert.rejects(api.review("lk-leo", "h7", { outcome: "great" }), /once the session has started/);
  mod.demoJump("lk-leo", "end");
  const box = await api.sessions();
  assert.ok(!box.locked.some((l) => l.session.id === "lk-leo"), "the card leaves");
  const lr = (await api.toReview()).items.find((i) => i.session.id === "lk-leo");
  assert.deepEqual(lr.people.map((p) => p.id), ["h7"]);
  assert.equal(lr.session.me_here, false, "I never checked in: the row says Check-in closed (SPEC 5.4 over)");
  assert.equal(mod.demoJump("s4", "end"), false, "only my own sessions");
});

await test("LK4 the review gate in the demo: at T+5 with only me here the review waits; with both here it opens at the start", async () => {
  await fresh();
  const d = db(); const dev = d.sessions.find((x) => x.id === "lk-dev");
  const T = new Date(Date.now() - 5 * 60000); dev.starts_at = T.toISOString(); put(d);
  await api.checkin("lk-dev");
  await assert.rejects(api.review("lk-dev", "h2", { outcome: "great" }), /Reviews open 30 minutes after the start/);
  assert.ok(!(await api.toReview()).items.some((i) => i.session.id === "lk-dev"));
  await wait(120);   // Dev checks in
  assert.equal((await api.toReview()).items.find((i) => i.session.id === "lk-dev").session.me_here, true, "checked in: no Check-in closed");
  assert.deepEqual(await api.review("lk-dev", "h2", { outcome: "great" }), { ok: true, can_keep: false }, "Dev is already my partner");
});

await test("LK5 SPEC 6.2 #4 after sign-in You reads 2 of 5 (the past Test Days' check-ins); 3 once the Dev session is over with both here", async () => {
  await fresh();
  const me0 = (await api.board()).me;
  assert.deepEqual([me0.shows_up, me0.kept], [false, 2]);
  assert.ok(!("rely" in me0), "the counts stay off every answer");
  const d = db(); d.sessions.find((x) => x.id === "lk-dev").starts_at = new Date(Date.now() - 5 * 60000).toISOString(); put(d);
  await api.checkin("lk-dev"); await wait(120);   // Dev checks in
  assert.equal((await api.board()).me.kept, 2, "pending until check-in closes");
  const e = db(); e.sessions.find((x) => x.id === "lk-dev").starts_at = new Date(Date.now() - 31 * 60000).toISOString(); put(e);
  assert.equal((await api.board()).me.kept, 3);
});

await test("LK5 Maya and Dev show the badge on the board, on a request card's person and on their profiles; others don't", async () => {
  await fresh();
  assert.equal((await row("s1")).host.shows_up, true, "Maya hosts s1");
  assert.equal((await row("s2")).host.shows_up, false);
  assert.equal((await api.member("h2")).member.shows_up, true);
  assert.equal((await api.member("h5")).member.shows_up, false);
  assert.equal((await api.member("me")).member.shows_up, false);
});

await test("scan#65 scan#92 a no-show review in the demo lands in the Moderate tab with the member's Shows up record; once per member", async () => {
  await fresh();
  mod.demoJump("lk-leo", "end");
  assert.deepEqual(await api.review("lk-leo", "h7", { outcome: "no_show", note: "Never came" }), { ok: true, can_keep: false });
  await api.demoModerator(true);
  const q = (await api.modReports()).reports;
  const r = q.find((x) => x.kind === "lifter" && x.subject.member.id === "h7");
  assert.ok(r, "the no-show is in the queue");
  assert.deepEqual([r.reason, r.text, r.reporter.id], ["No-show", "Never came", "me"]);
  assert.deepEqual(r.subject.rely, { kept: 0, late: 0, no_show: 0, counted: 0 }, "neither of us checked in: nothing to count");
  assert.equal(q.filter((x) => x.kind === "lifter").length, 1, "only the no-show (no sample reports while one is open)");
});

await test("LK5 review scan#92 in the demo: a repeat no-show after the moderator dismissed the first opens the report again", async () => {
  await fresh();
  mod.demoJump("lk-leo", "end");
  await api.review("lk-leo", "h7", { outcome: "no_show", note: "first" });
  await api.demoModerator(true);
  const first = (await api.modReports()).reports.find((x) => x.kind === "lifter" && x.subject.member.id === "h7");
  assert.deepEqual(await api.modResolve(first.id, { outcome: "dismissed" }), { ok: true });
  assert.ok(!(await api.modReports()).reports.some((x) => x.kind === "lifter" && x.subject.member.id === "h7"), "closed");
  const d = db(); d.reviews = d.reviews.filter((r) => !(r.session_id === "lk-leo" && r.about === "h7")); put(d);   // as a second session with Leo
  assert.deepEqual(await api.review("lk-leo", "h7", { outcome: "no_show", note: "second" }), { ok: true, can_keep: false });
  const again = (await api.modReports()).reports.filter((x) => x.kind === "lifter" && x.subject.member.id === "h7");
  assert.deepEqual(again.map((x) => [x.reason, x.text, x.reporter.id]), [["No-show", "second", "me"]]);
  assert.equal(db().reports.filter((x) => x.kind === "lifter" && x.subject === "h7" && x.reporter === "me").length, 1, "still one per reviewer and member");
});

await test("LK5 review: a sample badge holder's Moderate record agrees with the badge (Maya: kept 5 or more, 90% or better), and a no-show here moves both", async () => {
  await fresh();
  await api.demoModerator(true);
  // Maya checked in at td-host: my no-show there contradicts her check-in, so it counts as nothing
  assert.deepEqual(await api.review("td-host", "h1", { outcome: "no_show" }), { ok: true, can_keep: false });
  const maya = (await api.modReports()).reports.find((x) => x.kind === "lifter" && x.subject.member.id === "h1");
  assert.ok(maya.subject.rely.kept >= 5 && maya.subject.rely.kept / maya.subject.rely.counted >= 0.9, JSON.stringify(maya.subject.rely));
  assert.equal(maya.subject.rely.no_show, 0);
  assert.equal((await api.member("h1")).member.shows_up, true, "and she keeps the badge");
  // Dev: exactly at the line (5 of 5); a no-show where he never checked in takes the badge away, on the card and on his profile
  mod.demoJump("lk-dev", "checkin");
  await api.checkin("lk-dev"); await wait(200);
  mod.demoJump("lk-dev", "end");
  const nb = db(); nb.checkins = nb.checkins.filter((c) => !(c.session_id === "lk-dev" && c.lifter_id === "h2")); nb.autos = (nb.autos || []).filter((a) => a.session_id !== "lk-dev"); put(nb);   // Dev never came
  assert.deepEqual(await api.review("lk-dev", "h2", { outcome: "no_show" }), { ok: true, can_keep: false });
  const dev = (await api.modReports()).reports.find((x) => x.kind === "lifter" && x.subject.member.id === "h2");
  assert.deepEqual(dev.subject.rely, { kept: 5, late: 0, no_show: 1, counted: 6 });
  assert.equal((await api.member("h2")).member.shows_up, false, "5 of 6 is under 90%");
});

await test("LK5 review: I checked in and Leo never did; my no-show gives him exactly 0 kept, 0 late, 1 no-show of 1 counted on the Moderate card", async () => {
  await fresh();
  mod.demoJump("lk-leo", "checkin");
  await api.checkin("lk-leo"); await wait(200);
  mod.demoJump("lk-leo", "end");
  const nb = db(); nb.checkins = nb.checkins.filter((c) => !(c.session_id === "lk-leo" && c.lifter_id === "h7")); nb.autos = (nb.autos || []).filter((a) => a.session_id !== "lk-leo"); put(nb);   // Leo never came
  assert.deepEqual(await api.review("lk-leo", "h7", { outcome: "no_show" }), { ok: true, can_keep: false });
  await api.demoModerator(true);
  const r = (await api.modReports()).reports.find((x) => x.kind === "lifter" && x.subject.member.id === "h7");
  assert.deepEqual(r.subject.rely, { kept: 0, late: 0, no_show: 1, counted: 1 });
});

await test("LK6 demo parity: the first run's one save, the server's prefs rule, the server's match on board rows (my partner Dev included)", async () => {
  await fresh();
  const { matchScore, matchReason } = await import("../js/levels.js");
  assert.equal((await api.board()).me.onboarded, false, "a new member hasn't done the first run");
  assert.ok((await api.board()).sessions.every((s) => s.mine || (s.match && typeof s.match.score === "number")), "every other row has a match");
  await assert.rejects(api.saveProfile({ usual_times: ["dawn"], level: "elite" }), /Pick times from the list\./);
  assert.equal(db().me.level, null, "nothing else in that save went through");
  const r = await api.saveProfile({ home_gym_id: "s0001", home_gym: "", usual_times: ["weekends", "evenings"], asks_from: "nobody", level: "intermediate", onboarded: true });
  assert.deepEqual([r.me.home_gym_key, r.me.usual_times, r.me.asks_from, r.me.level, r.me.onboarded], ["id:s0001", ["evenings", "weekends"], "nobody", "intermediate", true]);
  assert.ok(!("onboarded_at" in r.me) && !("tz" in r.me));
  const b = await api.board();
  for (const s of b.sessions.filter((x) => !x.mine)) {
    const ctx = { connected: s.host.id === "h2" };   // Dev: the demo's accepted connection
    assert.deepEqual(s.match, { score: matchScore(b.me, s, ctx), reason: matchReason(b.me, s, ctx) }, s.id);
  }
  assert.ok(b.sessions.some((s) => /^Your gym/.test(s.match && s.match.reason || "")), "a row at my sample gym says so");
  assert.ok(b.sessions.filter((s) => s.host.id === "h2").every((s) => /you're partners/i.test(s.match.reason) || s.match.reason.split(" · ").length === 3), "Dev is my partner");
});

/* ── ask to train (LK7) ── */
const askFor = (to, days, extra = {}) => {
  const T = new Date(Date.now() + days * 864e5), tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const date = ymdIn(T, tz);
  return { gym_id: "s0003", gym: "", date, start_min: 10 * 60, tz, focus: "Pull", ...extra };
};
const settled = async () => api.saveProfile({ level: "intermediate", onboarded: true });

await test("LS e2e#15 (demo) Sam's seeded ask arrives under Needs your answer at a sample gym; Lock in makes a private session with him", async () => {
  await fresh("Chris Hall", { sam: true }); await settled();
  await wait(150);
  const box = await api.sessions();
  const a = box.answer.find((x) => x.type === "ask");
  assert.ok(a, "Sam's ask is waiting"); assert.equal(a.ask.with.id, "h3"); assert.equal(a.ask.with.sample, true);
  assert.ok(a.ask.gym_id.startsWith("s0"), "at a sample gym, never a real place");
  assert.equal(box.todo, 2, "his ask and the seeded Dev check-in");
  const r = await api.askRespond(a.ask.id, true);
  assert.equal(r.session.private, true); assert.equal(r.ask.status, "accepted");
  assert.ok((await api.sessions()).locked.some((l) => l.session.id === r.session.id && l.session.host.id === "h3"), "a Locked in card with Sam");
  assert.ok(!(await api.board()).sessions.some((x) => x.id === r.session.id), "never on the board");
});

await test("LS e2e#15b (demo) Can't on Sam's ask: it leaves; he isn't told anything I can see; asking him then cools off only him", async () => {
  await fresh("Chris Hall", { sam: true }); await settled();
  await wait(150);
  const a = (await api.sessions()).answer.find((x) => x.type === "ask");
  await api.askRespond(a.ask.id, false);
  assert.ok(!(await api.sessions()).answer.some((x) => x.type === "ask"));
  assert.equal((await api.member("h3")).member.can_ask, true, "I may still ask him (only he cools off)");
});

await test("LS e2e#14 (demo) Ana: can_ask and her open session; the ask goes out at her session's sample gym; she says yes after the delay and we're locked in", async () => {
  await fresh(); await settled();
  const m = (await api.member("h6")).member;
  assert.equal(m.can_ask, true); assert.equal(m.session.id, "s6"); assert.equal(m.ask, null);
  const r = await api.ask("h6", askFor("h6", 3, { gym_id: m.session.gym_id }));
  assert.equal(r.ask.mine, true); assert.equal(r.ask.status, "pending");
  const again = (await api.member("h6")).member;
  assert.equal(again.can_ask, false); assert.equal(again.ask.id, r.ask.id, "the profile shows the ask waiting");
  assert.ok((await api.sessions()).waiting.some((w) => w.type === "ask" && w.ask.id === r.ask.id), "under Waiting");
  await wait(150);
  const box = await api.sessions();
  assert.ok(box.locked.some((l) => l.session.private && l.session.host.id === "me" && l.people.some((p) => p.id === "h6")), "locked in with Ana");
  assert.ok(box.recent.some((x) => /^Ana T\. said yes\. You're locked in · /.test(x.line)), "Recently: Ana said yes");
});

await test("GC-E18 (demo) Rhea answers Another time: her ask back arrives with my gym and focus; I answer hers with Another time and mine goes back; Jonah never answers", async () => {
  await fresh(); await settled();
  const mine = await api.ask("h4", askFor("h4", 3, { focus: "Legs" }));
  await wait(120); await api.sessions(); await wait(120);
  const box = await api.sessions();
  assert.ok(box.recent.some((x) => x.line === "Rhea K. can't do that time and asked you back."), "Recently says so");
  const back = box.answer.find((x) => x.type === "ask" && x.ask.with.id === "h4");
  assert.ok(back, "her ask is waiting"); assert.equal(back.ask.gym_id, "s0003"); assert.equal(back.ask.focus, "Legs");
  assert.ok(Date.parse(back.ask.starts_at) > Date.parse(mine.ask.starts_at), "another time");
  const r2 = await api.ask("h4", askFor("h4", 5, { focus: "Legs", instead_of: back.ask.id }));
  assert.equal(r2.ask.status, "pending", "no cool-off after Another time");
  await api.ask("h5", askFor("h5", 4));
  await wait(150);
  assert.ok((await api.sessions()).waiting.some((w) => w.type === "ask" && w.ask.with.id === "h5"), "Jonah never answers");
  await api.askWithdraw((await api.sessions()).waiting.find((w) => w.type === "ask" && w.ask.with.id === "h5").ask.id);
  assert.ok(!(await api.sessions()).waiting.some((w) => w.type === "ask" && w.ask.with.id === "h5"), "withdrawn");
});

await test("GC-S33 / L22 (demo) the same rules as the server: a typed gym she doesn't use, a new account, a Test Day, 1 hour ahead", async () => {
  await fresh();
  await api.saveProfile({ level: "intermediate" });
  assert.equal((await api.member("h6")).member.can_ask, false, "setup not done yet");
  await assert.rejects(api.ask("h6", askFor("h6", 3)), /New accounts can ask a day after joining\./);
  await settled();
  await assert.rejects(api.ask("h6", askFor("h6", 3, { gym_id: null, gym: "you looked great today, say yes" })), /Pick a gym from the list\./);
  await assert.rejects(api.ask("h6", askFor("h6", 3, { focus: "Test day" })), /Pick what you're training\./);
  await assert.rejects(api.ask("h6", { ...askFor("h6", 0), date: ymdIn(new Date(Date.now() + 3600e3), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"), start_min: minutesIn(new Date(Date.now() + 3600e3), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") - (minutesIn(new Date(Date.now() + 3600e3), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") % 5) }), /at least 2 hours/);
});


await test("G7 (demo) keep as partner, the server's rules: no cold requests; Sam's seeded offer is a Keep card; Maya keeps back, Jonah never does", async () => {
  await fresh("Chris Hall", { samKeep: true });
  // no seeded cold request any more; Sam's offer from the session we trained two days ago waits instead
  let box = await api.sessions();
  assert.ok(!box.answer.some((a) => a.type === "request_old"), "no cold request seeded");
  const sam = box.answer.find((a) => a.type === "keep");
  assert.equal(sam.from.id, "h3"); assert.equal(sam.from.sample, true); assert.equal(sam.session.focus, "Full body");
  assert.equal((await api.member("h3")).member.keep, "theirs");
  assert.ok(box.todo >= 1, "the badge counts it");
  // a stranger (no shared session: Ana's only one with me, my Test Day, called off): connect, note and all, is refused
  { const d = db(); d.sessions.find((x) => x.id === "td-host").status = "cancelled"; put(d); }
  assert.equal((await api.member("h6")).member.can_keep, false);
  await assert.rejects(api.connect("h6", "text me 714 555 0134"), /after you've trained together/);
  { const d = db(); d.sessions.find((x) => x.id === "td-host").status = "open"; put(d); }
  assert.ok(!db().links.some((l) => l.from === "me" && l.to === "h6"), "scan#14: no request, no toast-only dead end");
  // Sam: Keep → partners, Recently says so, he joins PARTNERS
  await api.respond("h3", true);
  box = await api.sessions();
  assert.ok(!box.answer.some((a) => a.type === "keep"));
  assert.ok(box.partners.some((x) => x.person.id === "h3" && !x.offered));
  assert.ok(box.recent.some((r) => r.line === "You and Sam O. are partners now."));
  assert.equal((await api.member("h3")).member.thread, "partner");
  // Maya (my Test Day two days ago): can_keep; my offer; she keeps back after the delay
  assert.equal((await api.member("h1")).member.can_keep, true);
  assert.equal((await api.keep("h1")).now, "pending");
  assert.ok((await api.sessions()).partners.some((x) => x.person.id === "h1" && x.offered), "Offered · waiting");
  await wait(150); await api.board();
  assert.equal((await api.member("h1")).member.connection, "connected");
  assert.ok((await lines()).includes("You and Maya L. are partners now."));
  // Dev is already my partner; Jonah (my Test Day two days ago) never keeps back, so the one-sided case can be seen
  assert.equal((await api.keep("h5")).now, "pending");
  await wait(150); await api.board();
  assert.equal((await api.member("h5")).member.keep, "mine", "Jonah never keeps back");
  await api.disconnect("h5");
  await assert.rejects(api.keep("h5"), /That's been answered/);
});

await test("C22 (demo) review answers can_keep: true after training, false once partners", async () => {
  await fresh();
  const s = db().sessions.find((x) => x.id === "td-host");
  const r = await api.review(s.id, "h6", { outcome: "great", tags: [], note: "" });
  assert.equal(r.can_keep, true);
  const dev = db().sessions.find((x) => x.id === "td-went");
  assert.equal((await api.review(dev.id, "h2", { outcome: "good", tags: [], note: "" })).can_keep, false, "Dev is already my partner");
});


/* ── alerts (LK8) ── */
await test("LS e2e (LK8) GC Δ L18 alerts on with a sample home gym: Kai posts there a moment later and Recently says New at …; once a day; a real home gym saves and says samples only post at sample gyms", async () => {
  await fresh(); await settled();
  let r = await api.saveProfile({ home_gym_id: "s0002", home_gym: "", alerts_on: true });
  assert.equal(r.me.alerts_on, true); assert.equal(r.note, undefined);
  assert.deepEqual([r.me.quiet_start, r.me.quiet_end, r.me.mail], [1320, 420, false], "the demo sends no email: quiet hours stay hidden");
  await wait(150); await api.board();
  const ls1 = await lines();
  assert.ok(ls1.some((l) => /^New at Sample Fitness · Demo City: Kai M\. · Upper · Tomorrow 6:00 PM/.test(l)), ls1.join(" | "));
  const kai = (await api.board()).sessions.find((s) => s.host.id === "h8");
  assert.ok(kai && kai.gym_id === "s0002" && kai.level === "intermediate", "his post is on the board, at my gym and level");
  // off and on again the same day: no second post, no second line
  await api.saveProfile({ alerts_on: false }); await api.saveProfile({ alerts_on: true });
  await wait(150); await api.board();
  assert.equal((await lines()).filter((l) => /^New at /.test(l)).length, 1, "one a day per gym");
  await assert.rejects(api.saveProfile({ quiet_start: 1500 }), /Pick a time for quiet hours\./);
  // a real gym: the switch saves, nobody posts
  await fresh(); await settled();
  r = await api.saveProfile({ home_gym_id: "g0050", home_gym: "", alerts_on: true });   // a real listed gym
  assert.deepEqual([r.me.alerts_on, r.me.home_gym_key], [true, "id:g0050"]);
  assert.equal(r.note, "Sample members only post at sample gyms in the demo.");
  await wait(150); await api.board();
  assert.ok(!(await lines()).some((l) => /^New at /.test(l)));
  // quiet hours save when the page shows them (a test flag stands in for a server with email)
  ls.set("spotme.demo.mail", "1");
  r = await api.saveProfile({ quiet_start: 1380, quiet_end: 360 });
  assert.deepEqual([r.me.quiet_start, r.me.quiet_end, r.me.mail], [1380, 360, true]);
  ls.delete("spotme.demo.mail");
});

await test("LS e2e#19 (demo half) repost: sessions().last is my newest board post (a hidden one never); repostOf posts it as a request session; then Your post is it and a second repost is refused", async () => {
  await fresh();
  const { repostOf } = await import("../js/levels.js");
  assert.equal((await api.sessions()).last, null, "no post yet: no Repost");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const day = ymdIn(new Date(Date.now() + 3 * 864e5), tz);
  const first = await api.post({ level: "intermediate", gym: "Sample Barbell Club · Demo City", gym_id: "s0001", date: day, start_min: 18 * 60, focus: "Legs", partners_wanted: 1, note: "Squats", open_to: "everyone" });
  await api.remove(first.session.id);
  const d = db(); const s = d.sessions.find((x) => x.id === first.session.id); assert.ok(s);
  const last = (await api.sessions()).last;
  assert.deepEqual([last.focus, last.gym, last.start_min, last.note], ["Legs", "Sample Barbell Club · Demo City", 18 * 60, "Squats"]);
  const input = repostOf(last, new Date(), tz);
  const r = await api.post(input);
  assert.equal(r.session.instant, false, "never instant");
  assert.equal((await api.sessions()).hosting.id, r.session.id);
  await assert.rejects(api.post(repostOf(last, new Date(), tz)), /already have an open session/);
  // a post moderators hid is never offered again
  const d2 = db(); const h = d2.sessions.find((x) => x.id === r.session.id); h.hidden = true; h.focus = "Push"; put(d2);
  assert.notEqual((await api.sessions()).last.focus, "Push");
});

await test("PHOTO (demo) the same rules as the server: no photo unless At the gym at that listed gym; a sample gym has no position; too far is refused; sample members' photos are drawn and marked Sample; three reports hide one", async () => {
  await fresh();
  const notAt = /Set your status to At the gym first/;
  await assert.rejects(api.photoAdd({ gym_id: "g00kt", lat: 33.8591, lng: -117.9205, accuracy: 10, image: { size: 1000, type: "image/jpeg" } }), notAt);
  await api.pulse({ set: "gym", gym_id: "s0001" });
  await assert.rejects(api.photoAdd({ gym_id: "s0001", lat: 1, lng: 1, accuracy: 10, image: { size: 1000, type: "image/jpeg" } }), /no map position/);
  await assert.rejects(api.photoAdd({ gym_id: "g00kt", lat: 33.8591, lng: -117.9205, accuracy: 10, image: { size: 1000, type: "image/jpeg" } }), /not the gym your status shows/);
  const d = db(); delete d.me.place_at; put(d);
  await api.pulse({ set: "gym", gym_id: "g00kt" });
  await assert.rejects(api.photoAdd({ gym_id: "g00kt", lat: 34.05, lng: -118.24, accuracy: 10, image: { size: 1000, type: "image/jpeg" } }), /You need to be at Chuze Fitness · Fullerton to add a photo\./);
  await assert.rejects(api.photoAdd({ gym_id: "g00kt", lat: 33.8591, lng: -117.9205, accuracy: 900, image: { size: 1000, type: "image/jpeg" } }), /Location too rough/);
  await assert.rejects(api.photoAdd({ gym_id: "g00kt", lat: 33.8591, lng: -117.9205, accuracy: 10, image: { size: 5e6, type: "image/jpeg" } }), /didn't come through/);
  const maya = (await api.photos("h1")).photos;
  assert.equal(maya.length, 3); assert.ok(maya.every((p) => p.sample && /^data:image\/svg\+xml/.test(p.url) && /^Photo at Sample /.test(p.alt)));
  assert.equal(maya[0].status, undefined, "another member's photos carry no status");
  for (const who of ["h2", "h3"]) { const x = db(); x.reports.push({ id: "r-" + who, kind: "photo", subject: maya[0].id, reason: "Something else", text: "", at: new Date().toISOString(), reporter: who, count: 1, status: "open" }); put(x); }
  await api.report("photo", maya[0].id, "Something else", "");
  assert.equal((await api.photos("h1")).photos.length, 2, "three reports hide it");
  await assert.rejects(api.report("photo", maya[0].id, "Something else", ""), /That photo is gone/);
});

console.log(`\n${passed} demo checks passed${process.exitCode ? ", some failed" : ""}`);
