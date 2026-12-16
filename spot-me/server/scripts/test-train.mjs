// Spot Me server tests for the training side: the real `spotme-train` function under Node, with the fake
// database and email service from test-policy/. Who can see what is the point of most of these.
//
//   npm test

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { todayIn, addDays, FEED } from "../functions/_shared/workouts.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const net = makeNet();

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", M = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const users = {
  "tok-a": { id: A, email: "alex@example.com", user_metadata: { name: "Alex Rivera" } },
  "tok-b": { id: B, email: "bea@example.com", user_metadata: { name: "Bea Chen" } },
  "tok-c": { id: C, email: "cal@example.com", user_metadata: { name: "Cal Ford" } },
  "tok-m": { id: M, email: "mod@example.com", user_metadata: { name: "Mo D" } },
};
const L = (id, email, name, extra = {}) => ({ id, email, display_name: name, level: "intermediate", sex: "male", stats: { unit: "kg", weight_kg: 80, bench: 100 }, contact: "", email_ok: true, banned_at: null, role: "member", ...extra });
globalThis.__db = makeDb({
  lifters: [L(A, "alex@example.com", "Alex Rivera"), L(B, "bea@example.com", "Bea Chen", { sex: "female", stats: { weight_kg: 60 } }), L(C, "cal@example.com", "Cal Ford"), L(M, "mod@example.com", "Mo D", { role: "moderator" })],
  lift_connections: [{ requester_id: A, addressee_id: B, status: "accepted", note: "" }],
}, users);
const db = globalThis.__db;

await import("../functions/spotme-train/index.ts");
const [train] = handlers;
const call = async (action, body = {}, tok) => {
  const res = await train(new Request("https://x/functions/v1/spotme-train", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  return { status: res.status, ...(await res.json()) };
};
const today = todayIn("UTC");
const lift = (kg, reps = 5, extra = {}) => ({ done_on: today, tz: "UTC", visibility: "everyone", lifts: [{ ex: "bench", sets: [{ reps, kg }, { reps, kg }] }], ...extra });
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

let w1, w2, bRun;
await test("log: checked on the server, saved, and a new best raises the profile stat", async () => {
  assert.equal((await call("log_workout", { workout: lift(100) })).status, 401);
  assert.match((await call("log_workout", { workout: { done_on: today, lifts: [] } }, "tok-a")).message, /at least one lift/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { done_on: addDays(today, 2) }) }, "tok-a")).message, /hasn't happened/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { notes: "text me 818 555 0134" }) }, "tok-a")).message, /Contact details/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { with: [C] }) }, "tok-a")).message, /connected/);
  const r = await call("log_workout", { workout: lift(100, 5, { with: [B], title: "Bench day" }) }, "tok-a");
  assert.equal(r.status, 200); w1 = r.workout.id;
  assert.equal(r.workout.title, "Bench day"); assert.deepEqual(r.workout.with.map((p) => p.name), ["Bea C."]);
  assert.deepEqual(r.prs, [], "a first try isn't a record");
  assert.equal(r.stats.bench, 116.7, "5 x 100 kg is about 116.7 kg one-rep max, more than the 100 on the profile");
  assert.equal(db.tables.lifters.find((l) => l.id === A).stats.bench, 116.7);
  assert.equal(db.tables.workouts[0].volume_kg, 1000);
  const r2 = await call("log_workout", { workout: lift(105, 5, { visibility: "connections" }) }, "tok-a");
  w2 = r2.workout.id;
  assert.equal(r2.prs.length, 1); assert.equal(r2.prs[0].type, "e1rm"); assert.equal(r2.prs[0].prev, 116.7);
});

await test("feed: public for everyone, connections-only for connections, only-me for the owner", async () => {
  const w3 = (await call("log_workout", { workout: lift(60, 5, { visibility: "only_me" }) }, "tok-a")).workout.id;
  const ids = async (tok, scope = "all") => (await call("feed", { scope }, tok)).workouts.map((w) => w.id);
  assert.deepEqual((await ids()).sort(), [w1], "visitor: the public one");
  assert.deepEqual((await ids("tok-c")).sort(), [w1], "stranger: the public one");
  assert.deepEqual((await ids("tok-b")).sort(), [w1, w2].sort(), "connection: public + connections");
  assert.deepEqual((await ids("tok-a")).sort(), [w1, w2, w3].sort(), "owner: everything");
  assert.deepEqual(await ids("tok-c", "connections"), [], "no connections, empty");
  assert.deepEqual((await call("member_workouts", { id: A }, "tok-c")).workouts.map((w) => w.id), [w1]);
  assert.equal((await call("comments", { id: w2 }, "tok-c")).status, 404, "can't read comments on what you can't see");
  assert.ok(!JSON.stringify(await call("feed", {}, "tok-c")).includes("@example.com"), "no emails in the feed");
});

await test("feed pages: a cursor walks the feed once with no repeat and no gap, the server caps the page, and private workouts stay hidden on every page", async () => {
  const main = globalThis.__db, D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  users["tok-d"] = { id: D, email: "dee@example.com", user_metadata: { name: "Dee Stone" } };
  // 240 workouts on their own database. Three share each instant (only the id tells them apart, and ids don't follow the order
  // they were added in); the day each was done runs the other way, so nothing but created_at + id can be putting them in order.
  // Dee is banned, and 100-129 are one long run of hers. Every fifth is connections-only, every fifth only-me, every eleventh hidden.
  const t0 = Date.parse("2026-12-10T12:00:00.000Z"), N = 240;
  const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const rows = Array.from({ length: N }, (_, i) => ({
    id: uuid((i * 77) % N), lifter_id: i >= 100 && i < 130 ? D : [A, B, C, D][i % 4], title: `W${i}`, kind: "lift", done_on: addDays("2026-12-01", i % 9), tz: "UTC",
    visibility: ["everyone", "everyone", "everyone", "connections", "only_me"][i % 5], hidden_at: i % 11 === 0 ? "2026-12-10T13:00:00.000Z" : null,
    lifts: [{ ex: "bench", sets: [{ reps: 5, kg: 60 }] }], cardio: [], with_ids: [], prs: [], flags: [], created_at: new Date(t0 - Math.floor(i / 3) * 60000).toISOString(),
  }));
  const fresh = () => makeDb({
    lifters: [L(A, "alex@example.com", "Alex Rivera"), L(B, "bea@example.com", "Bea Chen"), L(C, "cal@example.com", "Cal Ford"), L(D, "dee@example.com", "Dee Stone", { banned_at: "2026-12-09T00:00:00.000Z" })],
    lift_connections: [{ requester_id: A, addressee_id: B, status: "accepted", note: "" }, { requester_id: D, addressee_id: C, status: "accepted", note: "" }],
    workouts: rows,
  }, users);
  globalThis.__db = fresh();
  try {
    const friends = { [A]: [B], [B]: [A], [C]: [D], [D]: [C] };
    const feedOrder = (a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? 1 : -1);
    // what the viewer may see, worked out here from the rules (not by the function): theirs always; other people's when it isn't
    // hidden, its author isn't banned, and it's shared with everyone, or with connections and they are one
    const may = (me) => (w) => w.lifter_id === me || (!w.hidden_at && w.lifter_id !== D && (w.visibility === "everyone" || (w.visibility === "connections" && (friends[me] || []).includes(w.lifter_id))));
    const expected = (me, scope = "all") => rows.filter(may(me)).filter((w) => scope === "all" || w.lifter_id === me || (scope === "connections" && (friends[me] || []).includes(w.lifter_id))).sort(feedOrder).map((w) => w.id);
    const walk = async (tok, limit, scope) => {
      const pages = []; let before;
      do {
        const r = await call("feed", { scope, limit, before }, tok);
        assert.equal(r.status, 200); assert.ok(r.workouts.length <= limit, "never more than was asked for");
        pages.push(r.workouts.map((w) => w.id)); before = r.next;
        assert.ok(pages.length <= N, "the walk ends");
      } while (before);
      return pages;
    };
    const viewers = [[undefined, null, "a visitor"], ["tok-c", C, "a stranger"], ["tok-b", B, "a connection"], ["tok-a", A, "the owner"], ["tok-d", D, "a banned member, who still reads"]];
    for (const [tok, me, who] of viewers) {
      const want = expected(me), pages = await walk(tok, 7);
      assert.deepEqual(pages.flat(), want, `${who}: every workout they may see, once, newest first`);
      assert.ok(pages.length > 2 && pages.slice(0, -1).every((p) => p.length === 7), `${who}: full pages until the last`);
      assert.ok(pages.at(-1).length > 0, `${who}: no empty page at the end`);
    }
    assert.equal(new Set(expected(A)).size, 240 - rows.filter((w) => !may(A)(w)).length);   // the ids are all different, so "once" above means something
    // page 2 of ten for the stranger: its stretch of the table holds connections-only, only-me, hidden and banned members'
    // workouts of other people, and none of them come out
    const all = [...rows].sort(feedOrder), wantC = expected(C), page2 = (await walk("tok-c", 10))[1];
    const at = (id) => all.findIndex((w) => w.id === id), stretch = all.slice(at(wantC[9]) + 1, at(wantC[19]) + 1), kept = new Set(page2);
    for (const [what, is] of [["connections-only", (w) => w.visibility === "connections" && [A, B].includes(w.lifter_id)], ["only-me", (w) => w.visibility === "only_me" && w.lifter_id !== C], ["hidden", (w) => w.hidden_at && w.lifter_id !== C], ["a banned member's", (w) => w.lifter_id === D]]) {
      const there = stretch.filter(is); assert.ok(there.length, `page 2's stretch should hold a ${what} workout`);
      assert.ok(there.every((w) => !kept.has(w.id)), `a ${what} workout showed on page 2`);
    }
    assert.deepEqual(page2, wantC.slice(10, 20));
    // the scopes page the same way
    assert.deepEqual((await walk("tok-a", 6, "mine")).flat(), expected(A, "mine")); assert.deepEqual((await walk("tok-b", 9, "connections")).flat(), expected(B, "connections"));
    assert.deepEqual(await call("feed", { scope: "mine", limit: 5 }), { status: 200, workouts: [], next: null }, "a visitor has no feed of their own");
    // a tiny page across Dee's long run: pages may come back short, the walk still loses nothing
    assert.deepEqual((await walk("tok-b", 1)).flat(), expected(B));
    // the cap, and the default
    const big = await call("feed", { limit: 500 }, "tok-b");
    assert.equal(big.workouts.length, FEED.max, "a page is never bigger than the cap"); assert.ok(big.next, "and says there's more");
    assert.deepEqual(big.workouts.map((w) => w.id), expected(B).slice(0, FEED.max));
    for (const limit of [undefined, 0, -3, "lots"]) assert.equal((await call("feed", { limit }, "tok-b")).workouts.length, FEED.page, `limit ${limit}`);
    // the last page says it is the last
    const want = expected(null), edge = rows.find((w) => w.id === want.at(-8));
    const last = await call("feed", { limit: 7, before: { at: edge.created_at, id: edge.id } });
    assert.deepEqual(last.workouts.map((w) => w.id), want.slice(-7)); assert.equal(last.next, null, "no more after the last full page");
    // a workout logged between two pages lands above page one: page 2 is what it would have been
    const first = await call("feed", { limit: 7 }, "tok-c");
    const fresher = await call("log_workout", { workout: lift(70, 5, { title: "Just now" }) }, "tok-b");
    assert.equal(fresher.status, 200);
    assert.deepEqual((await call("feed", { limit: 7, before: first.next }, "tok-c")).workouts.map((w) => w.id), wantC.slice(7, 14));
    assert.equal((await call("feed", { limit: 7 }, "tok-c")).workouts[0].id, fresher.workout.id, "and a new first page starts with it");
    // a cursor is a timestamp and an id, nothing else
    for (const before of ["2026-12-10T12:00:00.000Z", { at: "yesterday", id: rows[0].id }, { at: rows[0].created_at, id: "w12" }, { at: `${rows[0].created_at}",visibility.eq.only_me`, id: rows[0].id }, { id: rows[0].id }, 7])
      assert.equal((await call("feed", { before }, "tok-c")).status, 400, JSON.stringify(before));
    assert.ok(!JSON.stringify(await call("feed", { limit: 40 }, "tok-c")).includes("@example.com"), "no emails on any page");
  } finally { globalThis.__db = main; }
});

await test("spots: once per person, not on your own, only on what you can see", async () => {
  assert.equal((await call("spot", { id: w1, on: true }, "tok-a")).status, 400);
  assert.equal((await call("spot", { id: w2, on: true }, "tok-c")).status, 404);
  assert.deepEqual(await call("spot", { id: w1, on: true }, "tok-c"), { status: 200, spots: 1, spotted: true });
  assert.equal((await call("spot", { id: w1, on: true }, "tok-c")).spots, 1, "a second tap doesn't count twice");
  assert.equal((await call("spot", { id: w1, on: true }, "tok-b")).spots, 2);
  assert.equal((await call("spot", { id: w1, on: false }, "tok-b")).spots, 1);
  const f = (await call("feed", {}, "tok-c")).workouts.find((w) => w.id === w1);
  assert.equal(f.spotted, true); assert.equal(f.spots, 1);
});

await test("comments: the owner is emailed once a day per workout; delete by author or owner", async () => {
  net.emails.length = 0;
  assert.match((await call("comment", { id: w1, body: "   " }, "tok-c")).message, /Write something/);
  assert.equal((await call("comment", { id: w1, body: "Strong!" }, "tok-c")).status, 200);
  assert.equal((await call("comment", { id: w1, body: "Again" }, "tok-b")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "alex@example.com"); assert.match(net.emails[0].subject, /Cal F\. commented/);
  const cs = (await call("comments", { id: w1 }, "tok-c")).comments;
  assert.equal(cs.length, 2); assert.equal(cs[0].mine, true); assert.equal(cs[1].can_delete, false);
  assert.equal((await call("delete_comment", { id: cs[1].id }, "tok-c")).status, 403);
  assert.equal((await call("delete_comment", { id: cs[1].id }, "tok-a")).status, 200, "the workout's owner can tidy their comments");
  assert.equal((await call("feed", {}, "tok-c")).workouts.find((w) => w.id === w1).comments, 1);
});

await test("GC-S30 comment with a phone number is refused; GC-L8 partner messages stay unfiltered", async () => {
  const before = db.tables.workout_comments.length;
  for (const body of ["text me 714 555 0134", "ig: cal.lifts", "cal at gmail dot com", "dm ​@cal_ford"]) {
    const r = await call("comment", { id: w1, body }, "tok-c");
    assert.equal(r.status, 400, body); assert.match(r.message, /^Take out ".+"\. Contact details stay out of comments\.$/);
  }
  assert.equal(db.tables.workout_comments.length, before, "nothing saved");
  assert.equal((await call("comment", { id: w1, body: "5x5 @100kg next week, 135 185 225 275 warmups" }, "tok-c")).status, 200, "lifting notation is fine");
  const m = await call("send", { id: B, body: "My number is 714 555 0134" }, "tok-a");
  assert.equal(m.status, 200, "connections can swap numbers in messages");
  db.tables.lift_messages = db.tables.lift_messages.filter((x) => x.id !== m.message.id);   // the messages test below starts clean
  db.tables.sent_messages = db.tables.sent_messages.filter((x) => x.kind !== "message_nudge");
});

await test("leaderboards: verified week needs a partner's confirmation; consistency and connections are self-reported", async () => {
  bRun = (await call("log_workout", { workout: { done_on: today, tz: "UTC", visibility: "everyone", cardio: [{ ex: "run", km: 5, sec: 1500 }] } }, "tok-b")).workout.id;
  const board = async (kind, opts = {}, tok) => (await call("leaderboard", { kind, tz: "UTC", ...opts }, tok)).rows.map((r) => [r.member.name, r.value]);
  assert.deepEqual(await board("week"), [], "nothing confirmed yet");
  assert.deepEqual((await board("consistency")).sort(), [["Alex R.", 1], ["Bea C.", 1]]);
  assert.deepEqual(await board("consistency", { sex: "female" }), [], "scan#21 the Women's board lists only members who opted in");
  db.tables.lifters.find((l) => l.id === B).show_on_sex_boards = true;
  assert.deepEqual(await board("consistency", { sex: "female" }), [["Bea C.", 1]]);
  db.tables.lifters.find((l) => l.id === B).show_on_sex_boards = false;
  // Bea was tagged on Alex's bench day: she confirms
  assert.equal((await call("confirm_workout", { id: w1 }, "tok-c")).status, 403, "only a tagged partner");
  const r = await call("confirm_workout", { id: w1 }, "tok-b");
  assert.equal(r.workout.verified, true); assert.deepEqual(r.workout.confirmed_by.map((p) => p.name), ["Bea C."]);
  assert.deepEqual(await board("week"), [["Alex R.", 13]], "1000 kg / 80 kg bodyweight, confirmed and public");
  assert.deepEqual(await board("week", { metric: "count" }), [["Alex R.", 1]]);
  assert.deepEqual((await board("connections", { metric: "count" }, "tok-a")).sort(), [["Alex R.", 2], ["Bea C.", 1]], "you + connections: connections-only workouts count, only-me ones never");
  assert.deepEqual(await board("connections", {}, undefined), [], "needs a sign-in");
  assert.ok((await board("week", {}, "tok-c")).some(([n, v]) => n === "Cal F." && v === 0), "you're shown even at zero");
});

await test("confirmations: tagged + connected only, and one partner confirms at most 4 workouts a month for the same person", async () => {
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await call("log_workout", { workout: lift(60, 5, { with: [B], done_on: addDays(today, -i) }) }, "tok-a")).workout.id);
  assert.equal((await call("to_confirm", {}, "tok-b")).workouts.length, 5);
  const sameMonth = (await Promise.all(ids.map(async (id) => db.tables.workouts.find((w) => w.id === id)))).filter((w) => w.done_on.slice(0, 7) === today.slice(0, 7));
  // w1 (confirmed above) already counts for this month
  let okCount = 0, capped = 0;
  for (const w of sameMonth) { const r = await call("confirm_workout", { id: w.id }, "tok-b"); if (r.status === 200) okCount++; else { capped++; assert.match(r.message, /limit keeps the boards honest/); } }
  assert.equal(okCount, Math.min(sameMonth.length, 3), "4 a month, including the one from before");
  assert.equal(capped, Math.max(0, sameMonth.length - 3));
  assert.equal((await call("confirm_workout", { id: w1 }, "tok-b")).status, 200, "confirming again is harmless");
});

await test("flags: far past elite, or a jump of more than 10%, stays off the boards until confirmed or cleared", async () => {
  const big = await call("log_workout", { workout: lift(200, 5, { title: "Huge bench" }) }, "tok-c");   // 233 kg est. at 80 kg bodyweight
  assert.equal(big.workout.flags[0].why, "above_elite");
  const jump = await call("log_workout", { workout: lift(115, 5) }, "tok-a");   // 134 est. vs 122.5 best: +9.4%, fine
  assert.deepEqual(jump.workout.flags, []);
  const jump2 = await call("log_workout", { workout: lift(130, 5) }, "tok-a");  // 151.7 vs 134.2: +13%
  assert.equal(jump2.workout.flags[0].why, "jump");
  const before = (await call("leaderboard", { kind: "consistency", tz: "UTC" })).rows.find((r) => r.member.name === "Cal F.");
  assert.equal(before, undefined, "Cal's only workout is flagged, so he isn't on the board");
  assert.deepEqual((await call("feed", {}, "tok-b")).workouts.find((w) => w.id === big.workout.id).flags, [], "flags are only shown to the owner and moderators");
  assert.equal((await call("mod_flags", {}, "tok-a")).status, 403);
  const q = await call("mod_flags", {}, "tok-m");
  assert.ok(q.workouts.some((w) => w.id === big.workout.id)); assert.ok(q.workouts.some((w) => w.id === jump2.workout.id));
  await call("mod_clear", { type: "workout", id: big.workout.id, ok: true }, "tok-m");
  assert.equal((await call("leaderboard", { kind: "consistency", tz: "UTC" })).rows.find((r) => r.member.name === "Cal F.").value, 1, "cleared: it counts");
  assert.ok(!(await call("mod_flags", {}, "tok-m")).workouts.some((w) => w.id === big.workout.id));
});

await test("Test Day: the host records, another attendee confirms, then it's on Verified maxes", async () => {
  const sid = "22222222-2222-4222-8222-222222222222";
  db.tables.lift_sessions = [...(db.tables.lift_sessions || []), { id: sid, host_id: C, status: "open", focus: "Test day", gym: "Forge", level: "advanced", date: addDays(today, -1), start_min: 600, tz: "America/Los_Angeles", starts_at: new Date(Date.now() - 864e5).toISOString(), partners_wanted: 8 }];
  // raw rows skip the mock's defaults: they say "locked" as lift_join would have written them (lockedIds reads status)
  db.tables.lift_partners = [...(db.tables.lift_partners || []), { session_id: sid, lifter_id: A, status: "locked", locked_at: new Date().toISOString() }, { session_id: sid, lifter_id: M, status: "locked", locked_at: new Date().toISOString() }];
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180, bodyweight_kg: 81 }, "tok-a")).status, 403, "only the host records");
  assert.match((await call("record_result", { session_id: sid, lifter_id: B, event: "squat", value: 100, bodyweight_kg: 60 }, "tok-c")).message, /was at this Test Day/);
  assert.match((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180 }, "tok-c")).message, /weigh-in/);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 175, bodyweight_kg: 81 }, "tok-c")).status, 200);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180, bodyweight_kg: 81 }, "tok-c")).status, 200, "a correction replaces the unconfirmed one");
  assert.equal((await call("record_result", { session_id: sid, lifter_id: C, event: "deadlift", value: 230, bodyweight_kg: 80 }, "tok-c")).status, 200, "the host can record their own");
  assert.equal((await call("record_result", { session_id: sid, lifter_id: M, event: "bench", value: 260, bodyweight_kg: 80 }, "tok-c")).status, 200);
  const td = (await call("test_days", {}, "tok-a")).testDays[0];
  assert.equal(td.attendees.length, 3); assert.equal(td.results.length, 3);
  assert.deepEqual([td.date, td.start_min, td.tz], [addDays(today, -1), 600, "America/Los_Angeles"], "the gym's day, time and zone, so the page can print it in gym time");
  const squat = td.results.find((r) => r.event === "squat"), dl = td.results.find((r) => r.event === "deadlift"), bench = td.results.find((r) => r.event === "bench");
  assert.equal(squat.value, 180); assert.equal(squat.can_confirm, false, "not your own");
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-a")).status, 403);
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-c")).status, 403, "not the one who entered it");
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-b")).status, 403, "not someone who wasn't there");
  assert.equal((await call("to_confirm", {}, "tok-m")).results, 2);
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-m")).status, "confirmed");
  assert.equal((await call("confirm_result", { id: dl.id }, "tok-a")).status, "confirmed");
  assert.equal((await call("confirm_result", { id: bench.id }, "tok-a")).status, "flagged", "260 kg bench at 80 kg: a moderator looks first");
  assert.equal(db.tables.lifters.find((l) => l.id === A).stats.squat, 180, "a witnessed max raises the stats");
  const maxes = await call("leaderboard", { kind: "maxes", event: "squat", tz: "UTC" });
  assert.deepEqual(maxes.rows.map((r) => [r.member.name, r.kg, r.ratio]), [["Alex R.", 180, 2.22]]); assert.deepEqual(maxes.gyms, ["Forge"]);
  assert.deepEqual((await call("leaderboard", { kind: "maxes", event: "bench", tz: "UTC" })).rows, [], "flagged isn't counted");
  assert.deepEqual((await call("leaderboard", { kind: "maxes", event: "total", tz: "UTC" })).rows, [], "a total needs all three lifts");
  const flagged = (await call("mod_flags", {}, "tok-m")).results;
  assert.equal(flagged.length, 1);
  await call("mod_clear", { type: "result", id: flagged[0].id, ok: false }, "tok-m");
  assert.equal(db.tables.test_results.find((r) => r.id === flagged[0].id).status, "rejected");
  // too early: a Test Day that hasn't started
  const later = "33333333-3333-4333-8333-333333333333";
  db.tables.lift_sessions.push({ id: later, host_id: C, status: "open", focus: "Test day", gym: "Forge", date: addDays(today, 2), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 2 * 864e5).toISOString(), partners_wanted: 8 });
  assert.match((await call("record_result", { session_id: later, lifter_id: C, event: "bench", value: 100, bodyweight_kg: 80 }, "tok-c")).message, /once the Test Day has started/);
});

await test("messages: connections only; read receipts; a nudge email without the message, once a day", async () => {
  net.emails.length = 0;
  assert.equal((await call("send", { id: A, body: "hi" }, "tok-c")).status, 403, "not connected");
  assert.equal((await call("send", { id: B, body: "Bench Thursday?" }, "tok-a")).status, 200);
  assert.equal((await call("send", { id: B, body: "6pm" }, "tok-a")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "bea@example.com");
  assert.ok(!net.emails[0].text.includes("Bench Thursday"), "the email never carries the message");
  let inbox = await call("inbox", {}, "tok-b");
  assert.equal(inbox.unread, 2); assert.equal(inbox.threads[0].member.name, "Alex R."); assert.equal(inbox.threads[0].last.body, "6pm");
  const t = await call("thread", { id: A }, "tok-b");
  assert.equal(t.connected, true); assert.deepEqual(t.messages.map((m) => [m.body, m.mine]), [["Bench Thursday?", false], ["6pm", false]]);
  inbox = await call("inbox", {}, "tok-b"); assert.equal(inbox.unread, 0);
  assert.equal((await call("thread", { id: A }, "tok-c")).messages.length, 0, "can't read other people's threads");
});

await test("reports: only what you can see; messages only by the recipient; 3 reports hide a workout", async () => {
  const msg = db.tables.lift_messages[0];
  assert.equal((await call("report", { kind: "message", id: msg.id, reason: "Spam or fake" }, "tok-c")).status, 403);
  assert.equal((await call("report", { kind: "message", id: msg.id, reason: "Spam or fake" }, "tok-b")).status, 200);
  assert.equal((await call("report", { kind: "workout", id: w2, reason: "Spam or fake" }, "tok-c")).status, 404);
  for (const t of ["tok-c", "tok-b", "tok-m"]) assert.equal((await call("report", { kind: "workout", id: w1, reason: "Wrong level or misleading" }, t)).status, 200);
  assert.ok(db.tables.workouts.find((w) => w.id === w1).hidden_at, "hidden after 3");
  assert.ok(!(await call("feed", {}, "tok-c")).workouts.some((w) => w.id === w1));
  assert.ok((await call("feed", { scope: "mine" }, "tok-a")).workouts.some((w) => w.id === w1), "the owner still sees it");
});

await test("moderators: only they see the queue; one decision closes every report on it; bans stick", async () => {
  assert.equal((await call("mod_reports", {}, "tok-a")).status, 403);
  const q = await call("mod_reports", {}, "tok-m");
  const onW1 = q.reports.filter((r) => r.kind === "workout");
  assert.equal(onW1.length, 3); assert.equal(onW1[0].count, 3); assert.equal(onW1[0].subject.member.name, "Alex R.");
  assert.equal((await call("mod_resolve", { id: onW1[0].id, outcome: "dismissed", note: "Real numbers" }, "tok-m")).status, 200);
  assert.equal(db.tables.lift_reports.filter((r) => r.subject_id === w1 && r.status === "dismissed").length, 3);
  const m = q.reports.find((r) => r.kind === "message");
  await call("mod_resolve", { id: m.id, outcome: "actioned", ban: true }, "tok-m");
  assert.ok(db.tables.lifters.find((l) => l.id === A).banned_at, "the sender is banned");
  assert.equal((await call("log_workout", { workout: lift(50) }, "tok-a")).status, 403);
  assert.equal((await call("send", { id: B, body: "hi" }, "tok-a")).status, 403);
  assert.ok(!(await call("feed", {}, "tok-c")).workouts.some((w) => w.author.id === A), "banned members drop out of feeds");
  assert.ok((await call("feed", {}, "tok-c")).workouts.length > 0, "everyone else is still there");
  db.tables.lifters.find((l) => l.id === A).banned_at = null;
});

await test("LK5 review: log_workout and settings_save answer the same me as the board (shows_up and kept, kept capped at 5; never rely)", async () => {
  const c = db.tables.lifters.find((l) => l.id === C);
  const was = { shows_up: c.shows_up, rely: c.rely };
  Object.assign(c, { shows_up: true, rely: { kept: 7, late: 1, no_show: 2, counted: 10, partners: 3 } });
  try {
    const r = await call("log_workout", { workout: lift(40, 5, { visibility: "only_me" }) }, "tok-c");
    assert.equal(r.status, 200, r.message);
    assert.deepEqual([r.me.shows_up, r.me.kept], [true, 5]);
    assert.deepEqual(Object.keys(r.me).sort(), ["alerts_on", "asks_from", "contact", "email_ok", "feed", "home_gym", "home_gym_id", "home_gym_key", "id", "kept", "level", "mail", "mood", "mood_at", "name", "onboarded", "quiet_end", "quiet_start", "role", "sex", "sex_boards", "shows_up", "stats", "usual_times"]);
    const s = await call("settings_save", { email_ok: true }, "tok-c");
    assert.deepEqual([s.me.shows_up, s.me.kept], [true, 5]);
    assert.ok(!/rely|no_show|counted/.test(JSON.stringify([r.me, s.me])), "the counts stay on the server");
    c.shows_up = false; c.rely = {};
    assert.deepEqual([(await call("settings_save", { email_ok: true }, "tok-c")).me.shows_up, (await call("settings_save", { email_ok: true }, "tok-c")).me.kept], [false, 0]);
  } finally { Object.assign(c, was); }
});

await test("settings and account deletion", async () => {
  assert.equal((await call("settings_save", { email_ok: false }, "tok-b")).me.email_ok, false);
  net.emails.length = 0;
  await call("comment", { id: bRun, body: "Quick pace" }, "tok-a");   // would email her, but she switched emails off
  assert.equal(net.emails.length, 0);
  const tomorrow = addDays(today, 1);
  db.tables.lift_sessions = [{ id: "11111111-1111-4111-8111-111111111111", host_id: B, status: "open", focus: "Legs", gym: "Iron Works", date: tomorrow, start_min: 1080, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString() }];
  db.tables.lift_partners = [{ session_id: "11111111-1111-4111-8111-111111111111", lifter_id: C, status: "locked", locked_at: new Date().toISOString() }];
  db.tables.request_log.push({ key: "connect:email:bea@example.com", at: new Date().toISOString() });   // a row from before keys were member ids
  assert.ok(db.tables.request_log.some((r) => r.key === `settings:m:${B}`));
  assert.equal((await call("delete_account", {}, "tok-b")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "cal@example.com"); assert.match(net.emails[0].subject, /Session off/);
  assert.ok(!db.tables.lifters.some((l) => l.id === B)); assert.ok(!db.tables.workouts.some((w) => w.lifter_id === B));
  assert.ok(!db.tables.lift_messages.some((m) => m.recipient_id === B));
  // C27 / scan#8: the session keeps its record with no host; the upcoming one is called off (cancel_code account)
  const off = db.tables.lift_sessions.find((x) => x.id === "11111111-1111-4111-8111-111111111111");
  assert.deepEqual([off.host_id, off.status, off.cancel_code], [null, "cancelled", "account"]);
  assert.equal((await call("progress", {}, "tok-b")).status, 401, "the sign-in is gone too");
  assert.ok(!(db.tables.request_log ?? []).some((r) => r.key.endsWith(`:m:${B}`) || r.key.includes("bea@example.com")), "scan#71 her rate-limit rows (old email keys too) are gone");
  assert.ok((db.tables.request_log ?? []).some((r) => r.key === "comment:m:" + A), "other members' rows stay");
});

await test("scan#69 writes that had no limit have one now; send waits for a name (GC-S34)", async () => {
  const at = new Date().toISOString();
  for (const [what, n] of [["delete_comment", 60], ["delete_workout", 60], ["settings", 30], ["result", 120]]) for (let i = 0; i < n; i++) db.tables.request_log.push({ key: `${what}:m:${A}`, at });
  assert.equal((await call("delete_comment", { id: "00000000-0000-4000-8000-000000000999" }, "tok-a")).status, 429);
  assert.equal((await call("delete_workout", { id: w1 }, "tok-a")).status, 429);
  assert.equal((await call("settings_save", { email_ok: true }, "tok-a")).status, 429);
  assert.equal((await call("remove_result", { id: "00000000-0000-4000-8000-000000000999" }, "tok-a")).status, 429);
  assert.ok(db.tables.workouts.some((w) => w.id === w1), "still there");
  // the public reads are capped too: per address signed out, per member signed in
  for (let i = 0; i < 300; i++) db.tables.request_log.push({ key: "read:ip:198.51.100.7", at });
  for (const action of ["feed", "comments", "member_workouts"]) {
    const res = await train(new Request("https://x/functions/v1/spotme-train", { method: "POST", headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.7" }, body: JSON.stringify({ action, id: w1 }) }));
    assert.equal(res.status, 429, action);
  }
  for (let i = 0; i < 300; i++) db.tables.request_log.push({ key: `read:m:${A}`, at });
  for (const action of ["progress", "test_days", "feed"]) assert.equal((await call(action, {}, "tok-a")).status, 429, action);
  assert.equal((await call("feed", {}, "tok-c")).status, 200, "another member has their own count");
  db.tables.request_log = [];
  // a member with no name yet can't message anyone, even a connection
  const N = "99999999-9999-4999-8999-999999999999";
  users["tok-n"] = { id: N, email: "nora.k@example.com", user_metadata: {} };
  db.tables.lift_connections.push({ requester_id: A, addressee_id: N, status: "accepted", note: "" });
  const r = await call("send", { id: A, body: "hi" }, "tok-n");
  assert.equal(r.status, 400); assert.equal(r.message, "Add your name first. Members see your first name and last initial.");
  assert.equal(db.tables.lifters.find((l) => l.id === N).display_name, "Member");
});


// ── Slice 1b: moderation, Test Day results, privacy of reads ──
const P = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1", Q = "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2";
users["tok-p"] = { id: P, email: "pia@example.com", user_metadata: { name: "Pia Lund" } };
users["tok-q"] = { id: Q, email: "quin@example.com", user_metadata: { name: "Quin Hale" } };
db.tables.lifters.push(L(P, "pia@example.com", "Pia Lund", { sex: "female", stats: { weight_kg: 64 } }), L(Q, "quin@example.com", "Quin Hale"));
db.tables.lift_connections.push({ requester_id: P, addressee_id: Q, status: "accepted", note: "" });
const testDay = (id, host, gym, partners, extra = {}) => {
  db.tables.lift_sessions.push({ id, host_id: host, status: "open", hidden_at: null, focus: "Test day", gym, level: "advanced", date: addDays(today, -1), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() - 864e5).toISOString(), partners_wanted: 8, ...extra });
  for (const l of partners) db.tables.lift_partners.push({ session_id: id, lifter_id: l });
};

await test("scan#7 called-off Test Day refuses results; maxes ignore them", async () => {
  const sid = "44444444-4444-4444-8444-444444444444";
  testDay(sid, C, "Anvil Hall", [P, Q]);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: P, event: "squat", value: 100, bodyweight_kg: 64 }, "tok-c")).status, 200);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: Q, event: "bench", value: 100, bodyweight_kg: 80 }, "tok-c")).status, 200);
  const [pSquat, qBench] = ["squat", "bench"].map((e) => db.tables.test_results.find((r) => r.session_id === sid && r.event === e));
  assert.equal((await call("confirm_result", { id: pSquat.id }, "tok-q")).status, "confirmed");
  const onBoard = async () => (await call("leaderboard", { kind: "maxes", event: "squat", gym: "Anvil Hall", tz: "UTC" })).rows.map((r) => r.member.name);
  assert.deepEqual(await onBoard(), ["Pia L."]);
  // the host calls it off: it leaves the lists, takes no more results, and what it had leaves Verified maxes
  db.tables.lift_sessions.find((s) => s.id === sid).status = "cancelled";
  assert.ok(!(await call("test_days", {}, "tok-p")).testDays.some((t) => t.id === sid), "not listed once called off");
  const rec = await call("record_result", { session_id: sid, lifter_id: P, event: "deadlift", value: 120, bodyweight_kg: 64 }, "tok-c");
  assert.equal(rec.status, 409); assert.equal(rec.message, "That Test Day was called off.");
  const conf = await call("confirm_result", { id: qBench.id }, "tok-p");
  assert.equal(conf.status, 409); assert.equal(conf.message, "That Test Day was called off.");
  assert.deepEqual(await onBoard(), [], "a called-off Test Day's results don't rank");
  assert.equal((await call("to_confirm", {}, "tok-p")).results, 0, "nothing to confirm from it");
  // taken down by reports or a moderator: the same
  db.tables.lift_sessions.find((s) => s.id === sid).status = "open";
  db.tables.lift_sessions.find((s) => s.id === sid).hidden_at = new Date().toISOString();
  assert.equal((await call("record_result", { session_id: sid, lifter_id: P, event: "deadlift", value: 120, bodyweight_kg: 64 }, "tok-c")).status, 409);
  assert.deepEqual(await onBoard(), []);
});

await test("scan#85 one pending result per lift: a double tap stores one row", async () => {
  const sid = "55555555-5555-4555-8555-555555555555";
  testDay(sid, C, "Anvil Annex", [P, Q]);
  const save = () => call("record_result", { session_id: sid, lifter_id: Q, event: "squat", value: 180, bodyweight_kg: 80 }, "tok-c");
  const both = await Promise.all([save(), save()]);
  assert.deepEqual(both.map((r) => r.status), [200, 200]);
  assert.equal(db.tables.test_results.filter((r) => r.session_id === sid && r.lifter_id === Q && r.event === "squat").length, 1);
  assert.equal((await call("to_confirm", {}, "tok-p")).results, 1);
});

await test("scan#11 Only me never reaches a tagged partner", async () => {
  const r = await call("log_workout", { workout: lift(70, 5, { visibility: "only_me", with: [Q], title: "Secret deload", notes: "private note" }) }, "tok-p");
  assert.equal(r.status, 200); assert.deepEqual(r.workout.with, [], "an Only me workout tags nobody");
  // one saved before the rule (tagged and Only me) still never shows
  db.tables.workouts.push({ id: "66666666-6666-4666-8666-666666666666", lifter_id: P, title: "Old secret", kind: "lift", done_on: today, tz: "UTC", visibility: "only_me", lifts: lift(60).lifts, cardio: [], with_ids: [Q], prs: [], flags: [], hidden_at: null, rejected_at: null, cleared_at: null, created_at: new Date().toISOString() });
  const box = await call("to_confirm", {}, "tok-q");
  assert.ok(!JSON.stringify(box).includes("Secret") && !JSON.stringify(box).includes("Old secret"), "not in the partner's confirm box");
  assert.equal((await call("confirm_workout", { id: "66666666-6666-4666-8666-666666666666" }, "tok-q")).status, 403);
});

await test("scan#54 rejected stays off boards after a confirm", async () => {
  const w = (await call("log_workout", { workout: lift(80, 5, { with: [Q], title: "Pia bench" }) }, "tok-p")).workout.id;
  assert.equal((await call("mod_clear", { type: "workout", id: w, ok: false }, "tok-m")).status, 200);
  assert.equal((await call("member_workouts", { id: P }, "tok-q")).workouts.find((x) => x.id === w).can_confirm, false, "no Confirm button on it");
  const r = await call("confirm_workout", { id: w }, "tok-q");
  assert.equal(r.status, 409); assert.match(r.message, /kept this workout off the boards/);
  db.tables.workout_confirms.push({ workout_id: w, lifter_id: Q, created_at: new Date().toISOString() });   // a confirm from before the decision
  const names = async (kind) => (await call("leaderboard", { kind, tz: "UTC" })).rows.map((x) => x.member.name);
  assert.ok(!(await names("week")).includes("Pia L."), "not on the Verified week board");
  assert.ok(!(await names("consistency")).includes("Pia L."), "not on a self-reported board either");
  assert.ok(!(await call("to_confirm", {}, "tok-q")).workouts.some((x) => x.id === w), "nothing left to confirm");
});

await test("scan#53 dismiss restores session/workout/comment", async () => {
  const w = (await call("log_workout", { workout: lift(60, 5, { title: "Reported but fine" }) }, "tok-q")).workout.id;
  await call("comment", { id: w, body: "Solid sets" }, "tok-p");
  const cid = db.tables.workout_comments.find((c) => c.workout_id === w).id;
  for (const t of ["tok-a", "tok-c", "tok-q"]) assert.equal((await call("report", { kind: "comment", id: cid, reason: "Spam or fake" }, t)).status, 200);
  for (const t of ["tok-a", "tok-c", "tok-p"]) assert.equal((await call("report", { kind: "workout", id: w, reason: "Spam or fake" }, t)).status, 200);
  assert.ok(db.tables.workouts.find((x) => x.id === w).hidden_at && db.tables.workout_comments.find((c) => c.id === cid).hidden_at, "three reports hide both");
  const sid = "77777777-7777-4777-8777-777777777777";
  db.tables.lift_sessions.push({ id: sid, host_id: Q, status: "open", focus: "Legs", gym: "Forge", date: addDays(today, 1), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString(), partners_wanted: 2, hidden_at: new Date().toISOString() });
  db.tables.lift_reports.push({ id: "88888888-8888-4888-8888-888888888888", reporter_id: A, subject_type: "session", subject_id: sid, reason: "Spam or fake", details: "", status: "open", created_at: new Date().toISOString() });
  const q = (await call("mod_reports", {}, "tok-m")).reports;
  const reportOn = { workout: w, comment: cid, session: sid };
  for (const kind of Object.keys(reportOn)) {
    const r = q.find((x) => x.kind === kind && db.tables.lift_reports.find((y) => y.id === x.id).subject_id === reportOn[kind]);
    assert.ok(r, kind); assert.equal(r.subject.hidden, true);
    assert.equal((await call("mod_resolve", { id: r.id, outcome: "dismissed" }, "tok-m")).status, 200);
  }
  assert.equal(db.tables.workouts.find((x) => x.id === w).hidden_at, null, "the workout is back");
  assert.equal(db.tables.workout_comments.find((c) => c.id === cid).hidden_at, null, "the comment is back");
  assert.equal(db.tables.lift_sessions.find((s) => s.id === sid).hidden_at, null, "the session is back");
  assert.ok((await call("feed", {}, "tok-c")).workouts.some((x) => x.id === w));
  assert.equal((await call("comments", { id: w }, "tok-c")).comments.length, 1);
  // an "actioned" decision with hide keeps it hidden
  assert.equal((await call("report", { kind: "workout", id: w, reason: "Unsafe or harassing" }, "tok-m")).status, 200);
  const again = (await call("mod_reports", {}, "tok-m")).reports.find((x) => x.kind === "workout");
  await call("mod_resolve", { id: again.id, outcome: "actioned", hide: true }, "tok-m");
  assert.ok(db.tables.workouts.find((x) => x.id === w).hidden_at, "a decision to hide sticks");
});

await test("scan#63 banned reporters don't count", async () => {
  const w = (await call("log_workout", { workout: lift(62.5, 5, { title: "Target" }) }, "tok-c")).workout.id;
  const bans = ["c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c1", "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c2", "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3"];
  bans.forEach((id, i) => { users["tok-ban" + i] = { id, email: `ban${i}@example.com`, user_metadata: { name: "Troll " + i } }; db.tables.lifters.push(L(id, `ban${i}@example.com`, "Troll " + i, { banned_at: new Date().toISOString() })); });
  for (let i = 0; i < 3; i++) assert.equal((await call("report", { kind: "workout", id: w, reason: "Spam or fake" }, "tok-ban" + i)).status, 200, "the report is taken");
  assert.equal(db.tables.workouts.find((x) => x.id === w).hidden_at, null, "three banned reporters hide nothing");
  await call("report", { kind: "workout", id: w, reason: "Spam or fake" }, "tok-a");
  assert.equal(db.tables.workouts.find((x) => x.id === w).hidden_at, null, "one member in good standing isn't three");
});

await test("scan#47 banned author's workouts/comments not served", async () => {
  const w = (await call("log_workout", { workout: lift(55, 5, { title: "Before the ban" }) }, "tok-q")).workout.id;
  await call("comment", { id: w, body: "Nice work" }, "tok-q");   // his own comment on his workout
  const pw = (await call("log_workout", { workout: lift(50, 5, { title: "Pia's day" }) }, "tok-p")).workout.id;
  await call("comment", { id: pw, body: "Strong" }, "tok-q");
  db.tables.lifters.find((l) => l.id === Q).banned_at = new Date().toISOString();
  assert.deepEqual((await call("member_workouts", { id: Q }, "tok-c")).workouts, [], "a banned member's workouts aren't served");
  assert.deepEqual((await call("member_workouts", { id: Q })).workouts, [], "not to visitors either");
  assert.ok((await call("member_workouts", { id: Q }, "tok-q")).workouts.length > 0, "they still see their own");
  assert.deepEqual((await call("comments", { id: pw }, "tok-c")).comments, [], "their comments drop out");
  db.tables.lifters.find((l) => l.id === Q).banned_at = null;
  assert.equal((await call("comments", { id: pw }, "tok-c")).comments.length, 1);
});

await test("scan#21 Women's board lists only opted-in members", async () => {
  const sid = "99999999-aaaa-4aaa-8aaa-999999999999";
  testDay(sid, C, "Opt Gym", [P, A]);
  await call("record_result", { session_id: sid, lifter_id: P, event: "bench", value: 50, bodyweight_kg: 64 }, "tok-c");
  await call("confirm_result", { id: db.tables.test_results.find((r) => r.session_id === sid).id }, "tok-a");
  const women = async (tok) => (await call("leaderboard", { kind: "maxes", event: "bench", gym: "Opt Gym", sex: "female", tz: "UTC" }, tok)).rows.map((r) => r.member.name);
  assert.deepEqual((await call("leaderboard", { kind: "maxes", event: "bench", gym: "Opt Gym", tz: "UTC" })).rows.map((r) => r.member.name), ["Pia L."], "on the board for everyone");
  assert.deepEqual(await women(), [], "but not on the Women's board until she says so");
  assert.deepEqual(await women("tok-p"), [], "not even to herself");
  db.tables.lifters.find((l) => l.id === P).show_on_sex_boards = true;
  assert.deepEqual(await women(), ["Pia L."]);
  assert.ok(!JSON.stringify(await call("leaderboard", { kind: "maxes", event: "bench", tz: "UTC" })).includes('"sex"'), "rows carry no sex");
});

await test("scan#75 dismiss never undoes a moderator's hide (comment and session)", async () => {
  const w = (await call("log_workout", { workout: lift(62, 5, { title: "Hide then dismiss" }) }, "tok-q")).workout.id;
  await call("comment", { id: w, body: "Rude words here" }, "tok-p");
  const cid = db.tables.workout_comments.find((c) => c.workout_id === w).id;
  assert.equal((await call("report", { kind: "comment", id: cid, reason: "Unsafe or harassing" }, "tok-a")).status, 200);
  const first = (await call("mod_reports", {}, "tok-m")).reports.find((x) => x.kind === "comment" && db.tables.lift_reports.find((y) => y.id === x.id).subject_id === cid);
  assert.equal((await call("mod_resolve", { id: first.id, outcome: "actioned", hide: true }, "tok-m")).status, 200);
  assert.ok(db.tables.workout_comments.find((c) => c.id === cid).hidden_at, "the moderator hid it");
  // a member can't report it back into the queue
  const again = await call("report", { kind: "comment", id: cid, reason: "Spam or fake" }, "tok-c");
  assert.equal(again.status, 404); assert.equal(again.message, "That comment is gone.");
  // and a report that got in anyway (filed before the hide, say) can't bring it back by Dismiss
  const late = { comment: cid, session: "99999999-9999-4999-8999-999999999999" };
  db.tables.lift_sessions.push({ id: late.session, host_id: Q, status: "open", focus: "Legs", gym: "Forge", date: addDays(today, 1), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString(), partners_wanted: 2, hidden_at: null });
  db.tables.lift_reports.push({ id: "99999999-9999-4999-8999-000000000001", reporter_id: A, subject_type: "session", subject_id: late.session, reason: "Spam or fake", details: "", status: "open", created_at: new Date().toISOString() });
  assert.equal((await call("mod_resolve", { id: "99999999-9999-4999-8999-000000000001", outcome: "actioned", hide: true }, "tok-m")).status, 200);
  let k = 2;
  for (const [kind, id] of Object.entries(late)) {
    const rid = `99999999-9999-4999-8999-00000000000${k++}`;
    db.tables.lift_reports.push({ id: rid, reporter_id: C, subject_type: kind, subject_id: id, reason: "Spam or fake", details: "", status: "open", created_at: new Date().toISOString() });
    assert.equal((await call("mod_resolve", { id: rid, outcome: "dismissed" }, "tok-m")).status, 200);
  }
  assert.ok(db.tables.workout_comments.find((c) => c.id === cid).hidden_at, "the comment stays hidden");
  assert.ok(db.tables.lift_sessions.find((s) => s.id === late.session).hidden_at, "the session stays off the board");
});

await test("scan#7 a cancel stamped after the start (from before delete refused it) leaves witnessed results on Verified maxes", async () => {
  const sid = "45454545-4545-4545-8545-454545454545";
  testDay(sid, C, "Late Cancel Gym", [P, Q]);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: P, event: "squat", value: 110, bodyweight_kg: 64 }, "tok-c")).status, 200);
  const r = db.tables.test_results.find((x) => x.session_id === sid);
  assert.equal((await call("confirm_result", { id: r.id }, "tok-q")).status, "confirmed");
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  Object.assign(s, { status: "cancelled", cancelled_at: new Date().toISOString() });
  const names = async () => (await call("leaderboard", { kind: "maxes", event: "squat", gym: "Late Cancel Gym", tz: "UTC" })).rows.map((x) => x.member.name);
  assert.deepEqual(await names(), ["Pia L."]);
  s.cancelled_at = new Date(Date.parse(s.starts_at) - 6e4).toISOString();
  assert.deepEqual(await names(), [], "called off before it started: off the board");
});

await test("MOOD feed: a workout's author carries their mood under a day old; null after 24 hours, for a blocked pair and for a banned author", async () => {
  db.tables.request_log = [];
  const w = await call("log_workout", { workout: lift(90, 5, { title: "Mood day" }) }, "tok-c");
  assert.equal(w.status, 200, w.message);
  const row = db.tables.lifters.find((l) => l.id === C);
  Object.assign(row, { mood: "Leg day, wish me luck", mood_at: new Date(Date.now() - 36e5).toISOString() });
  const author = async (tok) => ((await call("feed", {}, tok)).workouts.find((x) => x.title === "Mood day") || {}).author;
  assert.deepEqual(await author("tok-a"), { id: C, name: "Cal F.", level: "intermediate", mood: "Leg day, wish me luck" });
  assert.equal((await author()).mood, "Leg day, wish me luck", "a visitor reads it beside the name");
  (db.tables.lift_blocks ??= []).push({ blocker_id: C, blocked_id: A, created_at: new Date().toISOString() });
  assert.equal((await author("tok-a")).mood, null, "they blocked me: no mood");
  db.tables.lift_blocks = db.tables.lift_blocks.filter((x) => x.blocker_id !== C);
  row.mood_at = new Date(Date.now() - 24 * 36e5 - 1000).toISOString();
  assert.equal((await author("tok-a")).mood, null, "older than 24 hours");
  row.mood_at = new Date().toISOString(); row.banned_at = new Date().toISOString();
  assert.equal((await author("tok-c")).mood, null, "banned (their own feed still lists it)");
  row.banned_at = null;
  // reported: the moderator's card shows the mood as stored, and Hide it clears it
  (db.tables.lift_reports ??= []).push({ id: "9e9e9e9e-9e9e-4e9e-8e9e-9e9e9e9e9e9e", reporter_id: A, subject_type: "lifter", subject_id: C, reason: "Something else", details: "", status: "open", created_at: new Date().toISOString() });
  const q = (await call("mod_reports", {}, "tok-m")).reports.find((x) => x.id === "9e9e9e9e-9e9e-4e9e-8e9e-9e9e9e9e9e9e");
  assert.equal(q.subject.body, "Mood: Leg day, wish me luck"); assert.equal(q.subject.mood, true);
  assert.equal((await call("mod_resolve", { id: "9e9e9e9e-9e9e-4e9e-8e9e-9e9e9e9e9e9e", outcome: "actioned", hide: true }, "tok-m")).status, 200);
  assert.deepEqual([row.mood, row.mood_at], [null, null], "Hide it clears the mood");
  db.tables.lift_reports = db.tables.lift_reports.filter((x) => x.subject_id !== C);
  db.tables.request_log = [];
});

await test("PHOTO report: a shown photo of another member's; three reports hide it; moderators see it with its stamp and image; Dismiss puts it back; a ban reaches its owner", async () => {
  db.tables.request_log = [];
  const P = "abababab-abab-4bab-8bab-abababababab", path = `${C}/${P}.jpg`;
  const row = { id: P, lifter_id: C, gym_id: "g00pb", place: "EoS Fitness · Anaheim", stamp: "EoS Fitness · Anaheim · 12/15/2026 · 6:37 AM", taken_at: "2026-12-15T14:37:00Z", path, status: "live", hidden_at: null, deleted_at: null };
  (db.tables.lift_photos ??= []).push(row);
  await db.storage.from("photos").upload(path, new Uint8Array([0xff, 0xd8]));
  const D2 = "d2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2", E2 = "e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e2";
  users["tok-d2"] = { id: D2, email: "d2@example.com", user_metadata: { name: "Dana Two" } };
  users["tok-e2"] = { id: E2, email: "e2@example.com", user_metadata: { name: "Eli Two" } };
  db.tables.lifters.push(L(D2, "d2@example.com", "Dana Two"), L(E2, "e2@example.com", "Eli Two"));
  assert.equal((await call("report", { kind: "photo", id: P, reason: "Something else" }, "tok-c")).status, 404, "not my own");
  (db.tables.lift_blocks ??= []).push({ blocker_id: C, blocked_id: D2, created_at: new Date().toISOString() });
  assert.equal((await call("report", { kind: "photo", id: P, reason: "Something else" }, "tok-d2")).status, 404, "a blocked pair can't see it to report it");
  db.tables.lift_blocks = db.tables.lift_blocks.filter((x) => x.blocker_id !== C);
  const H2 = "a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3", I2 = "a4a4a4a4-a4a4-4a4a-8a4a-a4a4a4a4a4a4";
  users["tok-h2"] = { id: H2, email: "h2@example.com", user_metadata: { name: "Hu Two" } };
  users["tok-i2"] = { id: I2, email: "i2@example.com", user_metadata: { name: "Ida Two" } };
  db.tables.lifters.push(L(H2, "h2@example.com", "Hu Two"), L(I2, "i2@example.com", "Ida Two"));
  for (const tok of ["tok-h2", "tok-i2"]) assert.equal((await call("report", { kind: "photo", id: P, reason: "Unsafe or harassing" }, tok)).status, 200);
  assert.equal(row.hidden_at, null, "two reports don't hide it");
  assert.equal((await call("report", { kind: "photo", id: P, reason: "Unsafe or harassing" }, "tok-d2")).status, 200);
  assert.ok(row.hidden_at, "three hide it");
  assert.equal((await call("report", { kind: "photo", id: P, reason: "Something else" }, "tok-e2")).status, 404, "hidden: nothing to report");
  const item = (await call("mod_reports", {}, "tok-m")).reports.find((r) => r.kind === "photo");
  assert.equal(item.subject.label, "Photo"); assert.equal(item.subject.body, row.stamp); assert.match(item.subject.photo, /\/sign\/photos\//);
  assert.equal(item.subject.member.id, C); assert.equal(item.count, 3); assert.equal(item.subject.hidden, true);
  assert.equal((await call("mod_resolve", { id: item.id, outcome: "dismissed" }, "tok-m")).status, 200);
  assert.equal(row.hidden_at, null, "Dismiss puts it back");
  await call("report", { kind: "photo", id: P, reason: "Something else" }, "tok-e2");
  const again = (await call("mod_reports", {}, "tok-m")).reports.find((r) => r.kind === "photo");
  await call("mod_resolve", { id: again.id, outcome: "actioned", hide: true, ban: true }, "tok-m");
  assert.ok(row.hidden_at); assert.ok(db.tables.lifters.find((l) => l.id === C).banned_at, "the ban reached the photo's owner");
  db.tables.lifters.find((l) => l.id === C).banned_at = null;
  db.tables.lift_reports = db.tables.lift_reports.filter((x) => x.subject_type !== "photo");
  db.tables.request_log = [];
});

await test("PHOTO delete_account takes the member's photo images from storage (storage doesn't cascade)", async () => {
  const F2 = "f9f9f9f9-f9f9-4f9f-8f9f-f9f9f9f9f9f9";
  users["tok-f2"] = { id: F2, email: "f2@example.com", user_metadata: { name: "Fay Two" } };
  db.tables.lifters.push(L(F2, "f2@example.com", "Fay Two"));
  db.tables.lift_photos.push({ id: "f9000000-0000-4000-8000-000000000001", lifter_id: F2, path: `${F2}/a.jpg`, status: "live" }, { id: "f9000000-0000-4000-8000-000000000002", lifter_id: F2, path: `${F2}/b.jpg`, status: "pending" });
  await db.storage.from("photos").upload(`${F2}/a.jpg`, new Uint8Array([1]));
  await db.storage.from("photos-quarantine").upload(`${F2}/b.jpg`, new Uint8Array([1]));
  assert.equal((await call("delete_account", {}, "tok-f2")).status, 200);
  assert.equal(db.buckets.photos.has(`${F2}/a.jpg`), false); assert.equal(db.buckets["photos-quarantine"].has(`${F2}/b.jpg`), false);
  assert.equal(db.tables.lift_photos.filter((p) => p.lifter_id === F2).length, 0);
});

console.log(`train: ${passed} tests passed`);
