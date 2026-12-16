// Spot Me server tests: the real edge-function code (spotme, spotme-reminders, spotme-calendar) under Node,
// with a fake database (the RPCs follow schema.sql) and a fake email service. Nothing real is touched.
//
//   npm test        (or: node --import ./server/scripts/test-policy/register.mjs server/scripts/test-spotme.mjs)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { ymdIn } from "../functions/_shared/levels.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com", CRON_KEY: "k".repeat(32) };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const net = makeNet();

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const users = {
  "tok-a": { id: A, email: "alex@example.com", user_metadata: { name: "Alex Rivera" } },
  "tok-b": { id: B, email: "bea@example.com", user_metadata: { name: "Bea Chen" } },
  "tok-c": { id: C, email: "cal@example.com", user_metadata: {} },
  "tok-d": { id: D, email: "dee@example.com", user_metadata: { name: "Dee" } },
  "tok-g1": { id: "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1", email: "gia@example.com", user_metadata: { name: "Gia Moreno" } },
  "tok-g2": { id: "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2", email: "hal@example.com", user_metadata: { name: "Hal Ito" } },
};
/* the directory the function reads, with one gym listed as closed and one id retired (the real file has neither yet);
   set before the function's first write builds its index */
const gymData = (await import("../functions/_shared/gyms-data.js")).default;
const SHUT = "g001m", SHUT_LABEL = "Fitness 100 · Diamond Bar";
gymData.closed = { ...gymData.closed, [SHUT]: "2026-11" };
gymData.retired = { ...gymData.retired, gzzzz: "Old Iron · Anaheim" };
globalThis.__db = makeDb({}, users);
const db = globalThis.__db;

await import("../functions/spotme/index.ts");
await import("../functions/spotme-reminders/index.ts");
await import("../functions/spotme-calendar/index.ts");
const [spotme, reminders, calendar] = handlers;

const call = async (action, body = {}, tok) => {
  const res = await spotme(new Request("https://x/functions/v1/spotme", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  // the HTTP status wins the `status` key; the body is also kept whole (join answers its own `status: "requested"`)
  const json = await res.json();
  return { ...json, status: res.status, json };
};
const tomorrow = ymdIn(new Date(Date.now() + 864e5), "UTC");
const session = (o = {}) => ({ level: "intermediate", gym: "Iron Works", date: tomorrow, start_min: 18 * 60, focus: "Legs", partners_wanted: 2, note: "Squats", tz: "UTC", ...o });
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

await test("visitors can read the board, but not post", async () => {
  const r = await call("board");
  assert.equal(r.status, 200); assert.equal(r.me, null); assert.deepEqual(r.sessions, []);
  assert.equal((await call("post", { session: session() })).status, 401);
});

await test("first signed-in call creates the member from their sign-in name", async () => {
  const r = await call("board", {}, "tok-a");
  assert.deepEqual(r.me, { id: A, name: "Alex Rivera", level: null, sex: null, stats: {}, contact: "", role: "member", email_ok: true, feed: false, sex_boards: false, home_gym: "", home_gym_id: null, home_gym_key: "", shows_up: false, kept: 0, usual_times: [], asks_from: "everyone", onboarded: false, alerts_on: false, quiet_start: 1320, quiet_end: 420, mail: true, mood: null, mood_at: null });
});

await test("GC-S34 (sign-in half) scan#0 a blank sign-in name is Member, never the email; join refused until named", async () => {
  const c = await call("board", {}, "tok-c");
  assert.equal(c.me.name, "Member", "not 'cal' from cal@example.com");
  assert.equal(db.tables.lifters.find((l) => l.id === C).display_name, "Member");
  assert.ok(!JSON.stringify(db.tables.lifters.find((l) => l.id === C).display_name).includes("cal"));
  const host = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  (db.tables.lift_sessions ??= []).push({ id: "e0000000-0000-4000-8000-000000000001", host_id: host, level: "beginner", gym: "Forge", date: tomorrow, start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString(), focus: "Legs", partners_wanted: 2, note: "", status: "open", hidden_at: null });
  const no = await call("join", { id: "e0000000-0000-4000-8000-000000000001" }, "tok-c");
  assert.equal(no.status, 400); assert.equal(no.message, "Add your name first. Members see your first name and last initial.");
  assert.equal((await call("connect", { id: A }, "tok-c")).message, no.message, "connect waits for a name too");
  assert.equal((db.tables.lift_partners ?? []).filter((p) => p.lifter_id === C).length, 0, "nothing was joined");
  assert.equal((await call("profile_save", { name: "dm me cal" }, "tok-c")).message, 'Take out "dm me". Your name is shown to other members.');
  assert.equal((await call("profile_save", { name: "Cal 714 555 0134" }, "tok-c")).status, 400);
  assert.equal((await call("profile_save", { name: "Cal Ford" }, "tok-c")).me.name, "Cal Ford");
  db.tables.lift_sessions = db.tables.lift_sessions.filter((x) => x.host_id !== host);
});

let sid;
await test("post: checked on the server; the board shows short names and never emails", async () => {
  assert.match((await call("post", { session: session({ partners_wanted: 9 }) }, "tok-a")).message, /1 to 4/);
  assert.match((await call("post", { session: session({ note: "text me 818 555 0134" }) }, "tok-a")).message, /Contact details/);
  assert.match((await call("post", { session: session({ date: "2020-01-01" }) }, "tok-a")).message, /already passed/);
  const r = await call("post", { session: session() }, "tok-a");
  assert.equal(r.status, 200); sid = r.session.id;
  assert.equal(r.session.host.name, "Alex R."); assert.equal(r.session.mine, true);
  const board = await call("board", {}, "tok-b");
  assert.equal(board.sessions.length, 1);
  assert.ok(!JSON.stringify(board).includes("@example.com"), "no email on the board");
  assert.equal(db.tables.lifters.find((l) => l.id === A).level, "intermediate", "level saved to profile on first post");
});

await test("one open session per host", async () => {
  const r = await call("post", { session: session({ start_min: 19 * 60 }) }, "tok-a");
  assert.equal(r.status, 409); assert.match(r.message, /already have an open session/);
});

await test("LS7.0 join: a request emails the host once; the host locks people in; full sessions refuse; host can't join their own", async () => {
  assert.equal((await call("join", { id: sid }, "tok-a")).status, 409);
  net.emails.length = 0;
  const j = await call("join", { id: sid }, "tok-b");
  assert.equal(j.status, 200); assert.equal(j.json.status, "requested"); assert.equal(j.session.joined, false); assert.equal(j.session.partners.length, 0);
  assert.equal(j.session.my, "requested");
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "alex@example.com"); assert.match(net.emails[0].subject, /Bea C\. wants to join/);
  const again = await call("join", { id: sid }, "tok-b");
  assert.equal(again.status, 200, "asking twice is safe"); assert.equal(again.json.status, "requested");
  assert.equal(db.tables.lift_partners.filter((p) => p.session_id === sid && p.lifter_id === B).length, 1, "still one row");
  assert.equal(net.emails.length, 1, "still one email");
  assert.equal((await call("join", { id: sid }, "tok-c")).json.status, "requested");
  for (const who of [B, C]) assert.equal((await call("lock", { id: sid, lifter: who }, "tok-a")).status, 200);
  const full = await call("join", { id: sid }, "tok-d");
  assert.equal(full.status, 409); assert.match(full.message, /full/);
  assert.equal((await call("board", {}, "tok-d")).sessions[0].partners.length, 2, "both locked in");
});

await test("LS7.0 leave frees the spot and tells the host once; asking again is a request the host locks in again", async () => {
  net.emails.length = 0;
  const l = await call("leave", { id: sid }, "tok-c");
  assert.equal(l.status, 200, l.message); assert.equal(l.session.partners.length, 1); assert.match(net.emails[0].subject, /can't make/);
  net.emails.length = 0;
  const back = await call("join", { id: sid }, "tok-c");
  assert.equal(back.json.status, "requested", "an early can't-make-it may ask again");
  assert.equal(net.emails.length, 0, "the request notice goes once per person per session");
  assert.equal((await call("lock", { id: sid, lifter: C }, "tok-a")).status, 200);
});

await test("LS7.0 edit: host only, spots can't go below who's locked in, time and place fixed once anyone is locked in", async () => {
  assert.equal((await call("edit", { id: sid, session: session() }, "tok-b")).status, 403);
  assert.match((await call("edit", { id: sid, session: session({ partners_wanted: 1 }) }, "tok-a")).message, /can't go below/);
  net.emails.length = 0;
  const e = await call("edit", { id: sid, session: session({ start_min: 19 * 60, partners_wanted: 3 }) }, "tok-a");
  assert.equal(e.status, 409); assert.match(e.message, /You're locked in with Bea C\. and Cal F\., so the time and place are fixed/);
  assert.equal(net.emails.length, 0, "nothing moved, nobody emailed");
  const n = await call("edit", { id: sid, session: session({ partners_wanted: 3, note: "new note" }) }, "tok-a");
  assert.equal(n.status, 200, n.message); assert.equal(n.session.note, "new note");
  assert.equal(net.emails.length, 0, "a note change alone doesn't email");
});

await test("profile: name and level checked and saved", async () => {
  assert.match((await call("profile_save", { level: "legend" }, "tok-b")).message, /Pick a level/);
  const r = await call("profile_save", { name: "Bea Chen", level: "advanced" }, "tok-b");
  assert.equal(r.me.name, "Bea Chen"); assert.equal(r.me.level, "advanced");
  assert.match((await call("profile_save", { stats: { sex: "female", bench: 9999 } }, "tok-b")).message, /bench/);
  const st = await call("profile_save", { stats: { sex: "female", unit: "lb", weight_kg: 61.2, bench: 45.5, squat: 80, junk: 1 }, contact: "  ig: bea.lifts  " }, "tok-b");
  assert.equal(st.me.sex, "female"); assert.deepEqual(st.me.stats, { unit: "lb", weight_kg: 61.2, bench: 45.5, squat: 80 }); assert.equal(st.me.contact, "ig: bea.lifts");
});

await test("reminders: once per person, only sessions with partners, behind the cron key", async () => {
  const bad = await reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": "nope" } }));
  assert.equal(bad.status, 401);
  // move the session into the reminder window
  db.tables.lift_sessions.find((s) => s.id === sid).starts_at = new Date(Date.now() + 2 * 36e5).toISOString();
  const go = () => reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": env.CRON_KEY } })).then((r) => r.json());
  net.emails.length = 0;
  assert.equal((await go()).reminded, 3, "the host and the two locked in");
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["alex@example.com", "bea@example.com", "cal@example.com"]);
  assert.match(net.emails.find((m) => m.to === "alex@example.com").text, /You(&#39;|')re hosting/);
  assert.equal((await go()).reminded, 0, "second run sends nothing");
});

await test("calendar feed: hashed token, hosted + joined sessions, wrong token refused", async () => {
  const { url } = await call("calendar_link", {}, "tok-b");
  const token = new URL(url).searchParams.get("t");
  assert.ok(token.length >= 40);
  assert.ok(!db.tables.lifters.some((l) => l.feed_token_hash === token), "the token itself isn't stored");
  const ok = await calendar(new Request(url));
  const ics = await ok.text();
  assert.equal(ok.status, 200);
  assert.match(ics, /BEGIN:VCALENDAR/); assert.match(ics, /SUMMARY:Spot Me: Locked in: Legs with Alex R\./);
  assert.ok(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75), "lines folded at 75 bytes");
  assert.equal((await calendar(new Request("https://x/spotme-calendar?t=" + "x".repeat(43)))).status, 404);
});

await test("report: once per person; 3 reports hide a session; moderators emailed", async () => {
  net.emails.length = 0;
  assert.match((await call("report", { kind: "session", id: sid, reason: "Because" }, "tok-b")).message, /Pick a reason/);
  assert.equal((await call("report", { kind: "user", id: B, reason: "Spam or fake" }, "tok-b")).status, 400, "not yourself");
  for (const tok of ["tok-b", "tok-b", "tok-c"]) await call("report", { kind: "session", id: sid, reason: "Spam or fake" }, tok);
  assert.equal(db.tables.lift_reports.length, 2, "a second report from the same person changes nothing");
  assert.equal((await call("board", {}, "tok-d")).sessions.length, 1);
  await call("report", { kind: "session", id: sid, reason: "Unsafe or harassing", text: "details" }, "tok-d");
  assert.equal((await call("board", {}, "tok-d")).sessions.length, 0, "hidden after 3 reports");
  assert.ok(net.emails.every((m) => m.to === "mods@example.com")); assert.match(net.emails.at(-1).subject, /session hidden/);
});

await test("delete: host only; partners told; past sessions never on the board", async () => {
  db.tables.lift_sessions.forEach((s) => { s.hidden_at = null; });
  assert.equal((await call("delete", { id: sid }, "tok-b")).status, 403);
  net.emails.length = 0;
  assert.equal((await call("delete", { id: sid }, "tok-a")).ok, true);
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["bea@example.com", "cal@example.com"]);
  assert.equal((await call("board")).sessions.length, 0);
  // a past session is never listed
  const r = await call("post", { session: session() }, "tok-a");
  db.tables.lift_sessions.find((s) => s.id === r.session.id).starts_at = new Date(Date.now() - 60000).toISOString();
  assert.equal((await call("board")).sessions.length, 0);
});

await test("women-only sessions: only members whose profile says Women can join", async () => {
  db.tables.lifters.find((l) => l.id === D).banned_at = null;
  db.tables.lifters.find((l) => l.id === B).sex = "female";
  const r = await call("post", { session: session({ open_to: "women", start_min: 20 * 60 }) }, "tok-b");
  assert.equal(r.session.open_to, "women");
  const no = await call("join", { id: r.session.id }, "tok-c");
  assert.equal(no.status, 403); assert.match(no.message, /one group only/);
  await call("profile_save", { stats: { sex: "female" } }, "tok-c");
  assert.equal((await call("join", { id: r.session.id }, "tok-c")).status, 200);
  await call("delete", { id: r.session.id }, "tok-b");
});

/* two people who trained together: a session `host` hosted that started `hoursAgo` hours ago, with `mate` locked in (G7) */
let trainedN = 0;
const trained = (host, mate, hoursAgo = 3) => {
  const id = `7a1e${String(++trainedN).padStart(4, "0")}-0000-4000-8000-000000000000`, T = new Date(Date.now() - hoursAgo * 36e5);
  (db.tables.lift_sessions ??= []).push({ id, host_id: host, level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "", date: ymdIn(T, "UTC"), start_min: T.getUTCHours() * 60, tz: "UTC",
    starts_at: T.toISOString(), focus: "Legs", partners_wanted: 1, note: "", status: "open", hidden_at: null, cancel_code: null, visibility: "board", created_at: T.toISOString() });
  (db.tables.lift_partners ??= []).push({ session_id: id, lifter_id: mate, status: "locked", joined_at: T.toISOString(), requested_at: T.toISOString(), locked_at: T.toISOString(), ended_at: null, ended_by: null, end_code: null, late_cancel: false });
  return id;
};
const pairRow = (a, b) => (db.tables.lift_connections ?? []).find((l) => [l.requester_id, l.addressee_id].sort().join() === [a, b].sort().join());
const noticesTo = (id, kind) => (db.tables.lift_notices ?? []).filter((n) => n.lifter_id === id && n.kind === kind);

await test("GC-S18 no shared session: keep, and connect with a note, are refused with the trained-together sentence; the note is never stored", async () => {
  const before = (await call("member", { id: B }, "tok-d")).member;
  assert.equal(before.connection, "none"); assert.equal(before.stats, undefined); assert.equal(before.contact, undefined);
  assert.deepEqual([before.can_keep, before.keep, before.thread], [false, null, "none"]);
  net.emails.length = 0;
  for (const [action, extra] of [["keep", {}], ["connect", { note: "Saw you at Forge, text me 818 555 0134" }]]) {
    const r = await call(action, { id: B, ...extra }, "tok-d");
    assert.equal(r.status, 403, action); assert.equal(r.message, "You can keep someone as a partner after you've trained together.");
  }
  assert.equal(pairRow(B, D), undefined, "no cold request is written");
  assert.equal(net.emails.length, 0);
  assert.equal((await call("keep", { id: D }, "tok-d")).message, "That's you.");
  assert.equal((await call("keep", { id: "e9e9e9e9-e9e9-4e9e-8e9e-e9e9e9e9e9e9" }, "tok-d")).status, 404, "a missing member");
});

await test("GC-S19 GC-S20 after training: A keeps (pending, with the session, keep_new to B), B keeps back (accepted, keep_yes to both once); partners see stats", async () => {
  const sid = trained(B, D);
  assert.equal((await call("member", { id: B }, "tok-d")).member.can_keep, true, "an offer would go out");
  net.emails.length = 0;
  const r = await call("connect", { id: B, note: "this note is ignored" }, "tok-d");   // the alias: the note goes nowhere
  assert.equal(r.status, 200); assert.equal(r.now, "pending");
  assert.deepEqual([pairRow(B, D).requester_id, pairRow(B, D).status, pairRow(B, D).session_id, pairRow(B, D).note], [D, "pending", sid, ""]);
  assert.equal(noticesTo(B, "keep_new").length, 1); assert.equal(noticesTo(B, "keep_new")[0].facts.focus, "Legs");
  assert.deepEqual([(await call("member", { id: D }, "tok-b")).member.keep, (await call("member", { id: B }, "tok-d")).member.keep], ["theirs", "mine"]);
  assert.equal((await call("member", { id: B }, "tok-d")).member.can_keep, false, "my offer waits");
  assert.equal((await call("keep", { id: B }, "tok-d")).now, "pending", "again: the same answer");
  assert.equal(noticesTo(B, "keep_new").length, 1, "and nobody is told twice");
  // B's Sessions: the offer is a card under Needs your answer (todo counts it); D's PARTNERS lists it as offered
  const bIn = await call("sessions", {}, "tok-b");
  const card = bIn.answer.find((a) => a.type === "keep");
  assert.equal(card.from.id, D); assert.equal(card.session.focus, "Legs"); assert.ok(bIn.todo >= 1);
  assert.deepEqual((await call("sessions", {}, "tok-d")).partners.map((x) => [x.person.id, x.offered]), [[B, true]]);
  // B keeps back: partners, both told once, no email
  const yes = await call("keep", { id: D }, "tok-b");
  assert.equal(yes.now, "accepted"); assert.equal(pairRow(B, D).status, "accepted");
  assert.equal(noticesTo(B, "keep_yes").length, 1); assert.equal(noticesTo(D, "keep_yes").length, 1);
  assert.equal(net.emails.length, 0, "keep is in-app only (scan #84)");
  await call("keep", { id: D }, "tok-b");
  assert.equal(noticesTo(D, "keep_yes").length, 1, "keeping again tells nobody");
  const after = (await call("member", { id: B }, "tok-d")).member;
  assert.equal(after.connection, "connected"); assert.equal(after.thread, "partner"); assert.equal(after.can_keep, false);
  assert.equal(after.contact, "ig: bea.lifts"); assert.equal(after.stats.bench, 45.5); assert.equal(after.sex, undefined, "scan#80 sex isn't sent, even to a partner");
  assert.ok(!(await call("sessions", {}, "tok-b")).answer.some((a) => a.type === "keep"), "the card goes");
  assert.deepEqual((await call("sessions", {}, "tok-d")).partners.map((x) => [x.person.id, x.offered]), [[B, false]]);
  assert.match((await call("sessions", {}, "tok-d")).recent.map((x) => x.line).join("|"), /You and Bea C\. are partners now\./);
  await call("disconnect", { id: B }, "tok-d");
  assert.equal(pairRow(B, D).status, "ended");
  assert.equal((await call("member", { id: B }, "tok-d")).member.connection, "none");
  assert.equal((await call("member", { id: D })).member.stats, undefined, "visitors never see stats");
  assert.equal((await call("keep", { id: B }, "tok-d")).status, 409, "an ended partnership opens again only after training again");
});

await test("GC-S21 B says Not now: A's offer just stops waiting (nobody told); keeping again is 409 until a newer shared session, then pending again", async () => {
  trained(A, B, 5);
  await call("keep", { id: B }, "tok-a");
  const no = await call("respond", { id: A, accept: false }, "tok-b");
  assert.equal(no.status, 200); assert.equal(pairRow(A, B).status, "declined");
  assert.equal(noticesTo(A, "keep_yes").length, 0);
  const seen = (await call("member", { id: B }, "tok-a")).member;
  assert.deepEqual([seen.keep, seen.can_keep], [null, false], "never says she declined; nothing to offer");
  const again = await call("keep", { id: B }, "tok-a");
  assert.equal(again.status, 409); assert.equal(again.message, "That's been answered. Train together again to offer again.");
  assert.equal((await call("keep", { id: A }, "tok-b")).status, 409, "and for her the same");
  const newer = trained(B, A, 1);
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_keep, true);
  const r = await call("keep", { id: B }, "tok-a");
  assert.equal(r.now, "pending"); assert.deepEqual([pairRow(A, B).requester_id, pairRow(A, B).status, pairRow(A, B).session_id], [A, "pending", newer]);
  assert.equal((db.tables.lift_connections ?? []).filter((l) => [l.requester_id, l.addressee_id].sort().join() === [A, B].sort().join()).length, 1, "one row for the pair");
  assert.equal(noticesTo(B, "keep_new").length, 2, "the new offer is a new card");
  await call("respond", { id: A, accept: true }, "tok-b");
  assert.equal(pairRow(A, B).status, "accepted");
  assert.equal(noticesTo(A, "keep_yes").length, 1, "respond yes tells the offerer");
});

await test("GC-S22 both keep in the same instant: the pair index refuses the second insert, which then accepts; one accepted row", async () => {
  const X = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1", Y = "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2";
  users["tok-x"] = { id: X, email: "x@example.com", user_metadata: { name: "Xan Lee" } };
  users["tok-y"] = { id: Y, email: "y@example.com", user_metadata: { name: "Yui Ota" } };
  await call("board", {}, "tok-x"); await call("board", {}, "tok-y");
  trained(X, Y);
  // Y's keep read no row; X's insert lands just before Y's, so the pair index refuses Y's
  const t = db.tables.lift_connections ??= [];
  let raced = false;
  const orig = db.from;
  db.from = (name) => {
    const q = orig.call(db, name);
    if (name !== "lift_connections") return q;
    const ins = q.insert;
    q.insert = (r) => { if (!raced && r.requester_id === Y) { raced = true; t.push({ requester_id: X, addressee_id: Y, status: "pending", note: "", session_id: r.session_id, created_at: new Date().toISOString(), responded_at: null, ended_at: null }); } return ins(r); };
    return q;
  };
  const r = await call("keep", { id: X }, "tok-y");
  db.from = orig;
  assert.ok(raced, "the race ran");
  assert.equal(r.status, 200); assert.equal(r.now, "accepted");
  const rows = t.filter((l) => [l.requester_id, l.addressee_id].sort().join() === [X, Y].sort().join());
  assert.equal(rows.length, 1); assert.equal(rows[0].status, "accepted");
  assert.equal(noticesTo(X, "keep_yes").length, 1); assert.equal(noticesTo(Y, "keep_yes").length, 1);
});

await test("C22 review answers can_keep: true after training (an offer would go out, or theirs waits), false once partners or after a no-show", async () => {
  const F = "f3f3f3f3-f3f3-4f3f-8f3f-f3f3f3f3f3f3", G = "f4f4f4f4-f4f4-4f4f-8f4f-f4f4f4f4f4f4";
  users["tok-f"] = { id: F, email: "f@example.com", user_metadata: { name: "Fay Lim" } };
  users["tok-g"] = { id: G, email: "g@example.com", user_metadata: { name: "Gus Roy" } };
  await call("board", {}, "tok-f"); await call("board", {}, "tok-g");
  const sid = trained(F, G, 2);
  const r1 = await call("review", { session_id: sid, subject_id: G, outcome: "great", tags: [], note: "" }, "tok-f");
  assert.equal(r1.status, 200); assert.equal(r1.can_keep, true);
  await call("keep", { id: G }, "tok-f");
  const r2 = await call("review", { session_id: sid, subject_id: F, outcome: "good", tags: [], note: "" }, "tok-g");
  assert.equal(r2.can_keep, true, "her offer waits: Keep says yes");
  assert.equal((await call("keep", { id: F }, "tok-g")).now, "accepted");
  const sid2 = trained(G, F, 1);
  assert.equal((await call("review", { session_id: sid2, subject_id: F, outcome: "great", tags: [], note: "" }, "tok-g")).can_keep, false, "already partners");
  const H = "f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5";
  users["tok-h"] = { id: H, email: "h@example.com", user_metadata: { name: "Hal Ng" } };
  await call("board", {}, "tok-h");
  const sid3 = trained(F, H, 2);
  const ns = await call("review", { session_id: sid3, subject_id: H, outcome: "no_show", tags: [], note: "" }, "tok-f");
  assert.equal(ns.status, 200); assert.equal(ns.can_keep, false);
  assert.equal((await call("keep", { id: H }, "tok-f")).status, 403, "a no-show between us is no shared session");
});

await test("GC-S25 an old pending cold request: the addressee's Sessions shows it once as an earlier request with its note; accept makes partners", async () => {
  const E = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1";
  users["tok-e"] = { id: E, email: "eve@example.com", user_metadata: { name: "Eve Moss" } };
  await call("board", {}, "tok-e");
  db.tables.lift_connections.push({ requester_id: E, addressee_id: A, status: "pending", note: "Saw you at Forge", session_id: null, created_at: new Date(Date.now() - 30 * 864e5).toISOString(), responded_at: null, ended_at: null });
  const box = await call("sessions", {}, "tok-a");
  const old = box.answer.filter((a) => a.type === "request_old");
  assert.equal(old.length, 1); assert.deepEqual([old[0].from.id, old[0].note], [E, "Saw you at Forge"]);
  assert.equal((await call("member", { id: E }, "tok-a")).member.keep, "theirs");
  assert.equal((await call("keep", { id: E }, "tok-a")).status, 403, "keep needs a shared session: the old request is answered with respond");
  const yes = await call("respond", { id: E, accept: true }, "tok-a");
  assert.equal(yes.status, 200); assert.equal(yes.member.connection, "connected");
  assert.equal(pairRow(A, E).status, "accepted");
  assert.ok(!(await call("sessions", {}, "tok-a")).answer.some((a) => a.type === "request_old"));
  assert.ok((await call("sessions", {}, "tok-e")).partners.some((x) => x.person.id === A && !x.offered), "Eve sees Alex under PARTNERS");
});

await test("banned members can read but not post or join", async () => {
  db.tables.lifters.find((l) => l.id === D).banned_at = new Date().toISOString();
  assert.equal((await call("board", {}, "tok-d")).status, 200);
  assert.equal((await call("post", { session: session() }, "tok-d")).status, 403);
});

await test("reviews: only people who shared a started session, once each; no-shows stay private", async () => {
  // a session that started two hours ago: C hosts, A and B joined, D was not there
  const past = new Date(Date.now() - 2 * 36e5);
  const [row] = (await db.from("lift_sessions").insert({ host_id: C, level: "intermediate", gym: "Forge", date: ymdIn(past, "UTC"), start_min: 600, tz: "UTC", starts_at: past.toISOString(), focus: "Pull", partners_wanted: 3, note: "", status: "open" }).select()).data;
  await db.from("lift_partners").insert([{ session_id: row.id, lifter_id: A }, { session_id: row.id, lifter_id: B }]);
  const todo = await call("to_review", {}, "tok-a");
  const item = todo.items.find((i) => i.session.id === row.id);
  assert.deepEqual(item.people.map((p) => p.id).sort(), [B, C].sort(), "everyone else in the session, never yourself");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", tags: ["on_time", "spotter"], note: "Great spotter on heavy rows" })).status, 401);
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", note: "dm me @alexlifts" }, "tok-a")).status, 400);
  assert.equal((await call("review", { session_id: row.id, subject_id: A, outcome: "great" }, "tok-a")).status, 400, "not yourself");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", tags: ["on_time", "spotter"], note: "Great spotter on heavy rows" }, "tok-a")).status, 200);
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "good" }, "tok-a")).status, 409, "once per partner per session");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great" }, "tok-d")).status, 403, "D wasn't there");
  assert.equal((await call("review", { session_id: row.id, subject_id: A, outcome: "great" }, "tok-d")).status, 403);
  const sent = net.emails.length;
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "no_show", tags: ["pushed"], note: "never came" }, "tok-b")).status, 200);
  assert.equal(net.emails.length, sent + 1, "moderators hear about no-shows");
  assert.ok(!(await call("to_review", {}, "tok-a")).items.some((i) => i.session.id === row.id && i.people.some((p) => p.id === C)), "reviewed people drop off the list");
  const m = (await call("member", { id: C }, "tok-d")).member;
  assert.equal(m.reviews.count, 1, "the no-show isn't counted publicly");
  assert.deepEqual(m.reviews.tags, { on_time: 1, spotter: 1 });
  assert.equal(m.reviews.recent[0].from, "Alex R."); assert.equal(m.reviews.recent[0].id, undefined, "ids only for the member themselves");
  const wall = (await call("reviews_wall")).reviews;
  assert.equal(wall.length, 1); assert.equal(wall[0].about.name, "Cal F."); assert.ok(!JSON.stringify(wall).includes("never came"));
  // the reviewed member can hide it; nobody else can
  const own = (await call("member", { id: C }, "tok-c")).member.reviews.recent[0];
  assert.equal((await call("review_hide", { id: own.id }, "tok-a")).status, 403);
  assert.equal((await call("review_hide", { id: own.id }, "tok-c")).status, 200);
  assert.equal((await call("member", { id: C }, "tok-d")).member.reviews.count, 0);
  assert.deepEqual((await call("reviews_wall")).reviews, []);
});

await test("reviews: not before a session starts, not after 14 days, not on cancelled sessions", async () => {
  const mk = async (when, status = "open") => {
    const [r] = (await db.from("lift_sessions").insert({ host_id: C, level: "intermediate", gym: "Forge", date: ymdIn(when, "UTC"), start_min: 600, tz: "UTC", starts_at: when.toISOString(), focus: "Legs", partners_wanted: 2, note: "", status }).select()).data;
    await db.from("lift_partners").insert({ session_id: r.id, lifter_id: A }); return r.id;
  };
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() + 36e5)), subject_id: C, outcome: "good" }, "tok-a")).status, 409);
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() - 15 * 864e5)), subject_id: C, outcome: "good" }, "tok-a")).status, 409);
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() - 36e5), "cancelled"), subject_id: C, outcome: "good" }, "tok-a")).status, 404);
});

const raw = async (bodyText, tok, headers = {}) => {
  const res = await spotme(new Request("https://x/functions/v1/spotme", { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...headers }, body: bodyText }));
  return { status: res.status, cors: res.headers.get("Access-Control-Allow-Origin"), ...(await res.json()) };
};

await test("scan#3 limits: a member's own key; refused calls don't count; anonymous IP cap", async () => {
  const log = () => (db.tables.request_log ??= []);
  const F = "ffffffff-ffff-4fff-8fff-ffffffffffff"; users["tok-f"] = { id: F, email: "fay.ng1990@example.com", user_metadata: { name: "Fay Ng" } };
  const gymWifi = { "cf-connecting-ip": "198.51.100.7" };
  // a member is counted by their id alone: no email and no address is written down
  db.tables.request_log = [];
  await call("profile_save", { level: "beginner" }, "tok-f");
  assert.deepEqual(log().map((r) => r.key), [`profile:m:${F}`]);
  assert.ok(log().every((r) => !r.key.includes("@") && r.at), "member id key with a time, never an email");
  // refused posts (form mistakes) don't use up the allowance
  for (let i = 0; i < 10; i++) assert.equal((await call("post", { session: session({ partners_wanted: 9 }) }, "tok-f")).status, 400);
  assert.equal(log().filter((r) => r.key === `post:m:${F}`).length, 0, "ten mistakes, nothing counted");
  // at the cap: refused with the real wait, and the refusal isn't written down either
  for (let i = 0; i < 6; i++) log().push({ key: `post:m:${F}`, at: new Date(Date.now() - 5 * 6e4).toISOString() });
  const busy = await call("post", { session: session() }, "tok-f");
  assert.equal(busy.status, 429); assert.equal(busy.message, "That's a lot in a short time. Try again in an hour.");
  assert.equal(log().filter((r) => r.key === `post:m:${F}`).length, 6, "the 429 adds no row");
  // another member on the same gym Wi-Fi isn't touched by it
  const res = await spotme(new Request("https://x/functions/v1/spotme", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer tok-b", ...gymWifi }, body: JSON.stringify({ action: "profile_save", level: "intermediate" }) }));
  assert.equal(res.status, 200);
  // "try again in an hour" comes true: once the rows age out, the post goes through
  log().forEach((r) => { if (r.key === `post:m:${F}`) r.at = new Date(Date.now() - 61 * 6e4).toISOString(); });
  const ok = await call("post", { session: session({ gym: "Forge" }) }, "tok-f");
  assert.equal(ok.status, 200, ok.message);
  // a signed-out caller is counted by address; no address, no count (never one shared "unknown" bucket)
  for (let i = 0; i < 60; i++) log().push({ key: "wall:ip:198.51.100.7", at: new Date().toISOString() });
  const wall = await raw(JSON.stringify({ action: "reviews_wall" }), undefined, gymWifi);
  assert.equal(wall.status, 429); assert.match(wall.message, /few minutes/);
  assert.equal((await raw(JSON.stringify({ action: "reviews_wall" }), undefined, { "cf-connecting-ip": "203.0.113.4" })).status, 200);
  assert.equal((await call("reviews_wall")).status, 200, "unknown address: not limited");
  assert.equal((await call("reviews_wall", {}, "tok-b")).status, 200, "a member on that Wi-Fi has their own count");
  db.tables.request_log = [];
});

await test("scan#3 scan#82 a refused post, edit or join uses up nothing; scan#69 disconnect and public reads are capped", async () => {
  const log = () => (db.tables.request_log ??= []);
  db.tables.request_log = [];
  const G = "abababab-abab-4bab-8bab-abababababab"; users["tok-g"] = { id: G, email: "gil@example.com", user_metadata: { name: "Gil Moss" } };
  const first = await call("post", { session: session({ gym: "Anvil" }) }, "tok-g");
  assert.equal(first.status, 200, first.message);
  for (let i = 0; i < 6; i++) assert.equal((await call("post", { session: session({ gym: "Anvil" }) }, "tok-g")).status, 409);
  assert.equal(log().filter((r) => r.key === `post:m:${G}`).length, 1, "six 'already open' refusals, only the real post counted");
  for (let i = 0; i < 4; i++) log().push({ key: `post:m:${G}`, at: new Date().toISOString() });   // 5 of 6 used
  assert.equal((await call("delete", { id: first.session.id }, "tok-g")).status, 200);
  const again = await call("post", { session: session({ gym: "Anvil" }) }, "tok-g");
  assert.equal(again.status, 200, again.message);
  // edit refused by the database (more joined than wanted) isn't counted
  (db.tables.lift_partners ??= []).push({ session_id: again.session.id, lifter_id: A }, { session_id: again.session.id, lifter_id: B });
  const edits = () => log().filter((r) => r.key === `edit:m:${G}`).length, before = edits();   // the delete above counted one
  const below = await call("edit", { id: again.session.id, session: session({ gym: "Anvil", partners_wanted: 1 }) }, "tok-g");
  assert.equal(below.status, 409); assert.equal(edits(), before, "a refused edit isn't counted");
  // a full session refuses the join without using one up
  const H = "acacacac-acac-4cac-8cac-acacacacacac"; users["tok-h"] = { id: H, email: "hal@example.com", user_metadata: { name: "Hal Byrd" } };
  const fullJoin = await call("join", { id: again.session.id }, "tok-h");
  assert.equal(fullJoin.status, 409); assert.equal(log().filter((r) => r.key === `join:m:${H}`).length, 0, "a refused join isn't counted");
  db.tables.lift_partners = db.tables.lift_partners.filter((p) => p.session_id !== again.session.id);
  assert.equal((await call("join", { id: again.session.id }, "tok-h")).status, 200);
  assert.equal(log().filter((r) => r.key === `join:m:${H}`).length, 1, "a join that went ahead is counted");
  await call("delete", { id: again.session.id }, "tok-g");
  // disconnect has a limit now
  for (let i = 0; i < 60; i++) log().push({ key: `disconnect:m:${G}`, at: new Date().toISOString() });
  assert.equal((await call("disconnect", { id: A }, "tok-g")).status, 429);
  // the public reads have a generous cap per address for visitors, per member when signed in
  const gymWifi = { "cf-connecting-ip": "198.51.100.9" };
  for (let i = 0; i < 300; i++) log().push({ key: "read:ip:198.51.100.9", at: new Date().toISOString() });
  for (const action of ["board", "member"]) {
    const r = await raw(JSON.stringify({ action, id: A }), undefined, gymWifi);
    assert.equal(r.status, 429, action); assert.match(r.message, /few minutes/);
  }
  assert.equal((await raw(JSON.stringify({ action: "board" }), undefined, { "cf-connecting-ip": "203.0.113.9" })).status, 200, "another address");
  assert.equal((await raw(JSON.stringify({ action: "board" }), "tok-g", gymWifi)).status, 200, "a member has their own count");
  for (let i = 0; i < 300; i++) log().push({ key: `read:m:${G}`, at: new Date().toISOString() });
  assert.equal((await call("connections", {}, "tok-g")).status, 429);
  db.tables.request_log = [];
});

await test("scan#70 null body → 400; bad stats → 400; a crash answers with CORS", async () => {
  for (const b of ["null", "[1,2]", "7", "not json"]) {
    const r = await raw(b, "tok-a");
    assert.equal(r.status, 400, b); assert.equal(r.message, "Unknown action."); assert.equal(r.cors, "*");
  }
  for (const stats of ["x", null, [1]]) assert.equal((await call("profile_save", { stats }, "tok-a")).status, 400, JSON.stringify(stats));
  const rpc = db.rpc; db.rpc = async () => { throw new Error("connection reset"); };
  try {
    const r = await raw(JSON.stringify({ action: "post", session: session({ start_min: 20 * 60 }) }), "tok-b");
    assert.equal(r.status, 500); assert.equal(r.cors, "*"); assert.equal(r.message, "Something went wrong. Try again.");
  } finally { db.rpc = rpc; }
});

await test("scan#83 member read error → 503, never a fresh default member", async () => {
  const before = JSON.stringify(db.tables.lifters);
  db.failReads("lifters");
  try {
    const r = await call("post", { session: session() }, "tok-a");
    assert.equal(r.status, 503); assert.equal(r.message, "Couldn't load your profile just now. Try again.");
  } finally { db.failReads("lifters", false); }
  assert.equal(JSON.stringify(db.tables.lifters), before, "no row written, no stats overwritten");
});

await test("scan#125 reminders keep no email address", async () => {
  assert.ok((db.tables.sent_messages ?? []).length > 0);
  assert.ok(db.tables.sent_messages.every((m) => !("email" in m)), "no email column written");
});


// ── Slice 1b: moderation, privacy of reads, the calendar link, disconnect ──
const J = "a7a7a7a7-a7a7-4a7a-8a7a-a7a7a7a7a7a7", K = "b8b8b8b8-b8b8-4b8b-8b8b-b8b8b8b8b8b8";
users["tok-j"] = { id: J, email: "jo@example.com", user_metadata: { name: "Jo Park" } };
users["tok-k"] = { id: K, email: "kit@example.com", user_metadata: { name: "Kit Moss" } };
const go = () => reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": env.CRON_KEY } })).then((r) => r.json());

await test("scan#63 a banned member can't rename themselves; their reports don't count", async () => {
  await call("board", {}, "tok-j");
  db.tables.lifters.find((l) => l.id === J).banned_at = new Date().toISOString();
  const r = await call("profile_save", { name: "Someone Else" }, "tok-j");
  assert.equal(r.status, 403); assert.match(r.message, /can't change its name/);
  assert.equal(db.tables.lifters.find((l) => l.id === J).display_name, "Jo Park");
  assert.equal((await call("profile_save", { name: "Jo Park", level: "beginner" }, "tok-j")).status, 200, "saving the same name with other changes is fine");
  // three reports, one of them from a banned member: the session stays up
  const s = await call("post", { session: session({ gym: "Report Gym" }) }, "tok-k");
  assert.equal(s.status, 200, s.message);
  for (const t of ["tok-j", "tok-a", "tok-b"]) assert.equal((await call("report", { kind: "session", id: s.session.id, reason: "Spam or fake" }, t)).status, 200);
  assert.ok((await call("board")).sessions.some((x) => x.id === s.session.id), "a banned reporter's report doesn't count toward the hide");
  await call("report", { kind: "session", id: s.session.id, reason: "Spam or fake" }, "tok-c");
  assert.ok(!(await call("board")).sessions.some((x) => x.id === s.session.id), "three in good standing hide it");
  db.tables.lift_sessions.find((x) => x.id === s.session.id).hidden_at = null;
  db.tables.lifters.find((l) => l.id === J).banned_at = null;
});

await test("scan#47 banned host's session not on board, join refused, no reminders", async () => {
  const sidK = (await call("board", {}, "tok-k")).sessions.find((x) => x.mine).id;
  db.tables.lifters.find((l) => l.id === K).banned_at = new Date().toISOString();
  assert.ok(!(await call("board")).sessions.some((x) => x.id === sidK), "off the board");
  const j = await call("join", { id: sidK }, "tok-j");
  assert.equal(j.status, 404); assert.match(j.message, /no longer on the board/);
  // one partner had joined before the ban: no reminder goes out for it
  db.tables.lift_partners.push({ session_id: sidK, lifter_id: A, joined_at: new Date().toISOString() });
  db.tables.lift_sessions.find((x) => x.id === sidK).starts_at = new Date(Date.now() + 36e5).toISOString();
  net.emails.length = 0;
  await go();
  assert.ok(!net.emails.some((m) => /Report Gym/.test(m.subject)), "no reminders for a banned host's session");
  db.tables.lifters.find((l) => l.id === K).banned_at = null;
  assert.ok((await call("board")).sessions.some((x) => x.id === sidK), "back once the ban is lifted");
  await call("delete", { id: sidK }, "tok-k");
});

await test("scan#55 calendar_link keeps the link; calendar_reset rotates", async () => {
  assert.equal((await call("board", {}, "tok-j")).me.feed, false);
  const first = await call("calendar_link", {}, "tok-j");
  assert.equal(first.status, 200);
  assert.equal((await call("board", {}, "tok-j")).me.feed, true, "the page knows there's a link (never the link itself)");
  const again = await call("calendar_link", {}, "tok-j");
  assert.equal(again.status, 409); assert.match(again.message, /already have a feed link/);
  assert.equal((await calendar(new Request(first.url))).status, 200, "asking again didn't break the subscription");
  const fresh = await call("calendar_reset", {}, "tok-j");
  assert.equal(fresh.status, 200); assert.notEqual(fresh.url, first.url);
  assert.equal((await calendar(new Request(first.url))).status, 404, "replacing it stops the old one");
  assert.equal((await calendar(new Request(fresh.url))).status, 200);
});

await test("scan#52/GC-S23/GC-S24(disconnect) disconnect keeps rows and tells nobody; an offer after Not now is refused, never mailed; 21st disconnect 429", async () => {
  db.tables.request_log = [];
  const row = () => pairRow(J, K);
  const seen = async (tok, id) => (await call("member", { id }, tok)).member.connection;
  trained(J, K);
  // a pending offer withdrawn: the row stays, nobody is told, nothing is emailed
  net.emails.length = 0;
  await call("keep", { id: K }, "tok-j");
  await call("disconnect", { id: K }, "tok-j");
  assert.equal(row().status, "withdrawn"); assert.ok(row().ended_at);
  assert.equal(await seen("tok-k", J), "none"); assert.equal(await seen("tok-j", K), "none");
  // a withdrawn offer for the same session: that's been answered
  assert.equal((await call("keep", { id: K }, "tok-j")).status, 409);
  // she trains with him again, he offers, she says Not now; he withdraws and offers again, five times: refused each time
  trained(K, J, 2);
  assert.equal((await call("keep", { id: K }, "tok-j")).now, "pending");
  await call("respond", { id: J, accept: false }, "tok-k");
  for (let i = 0; i < 5; i++) {
    await call("disconnect", { id: K }, "tok-j");
    assert.equal(row().status, "declined", "a declined row is never deleted");
    assert.equal((await call("connect", { id: K, note: "pls answer " + i }, "tok-j")).status, 409);
  }
  assert.equal(net.emails.length, 0, "keep never emails (scan #84)");
  assert.ok(!(await call("sessions", {}, "tok-k")).answer.some((a) => a.type === "keep"), "and no offer waits for her");
  assert.equal(db.tables.lift_connections.filter((l) => [l.requester_id, l.addressee_id].sort().join() === [J, K].sort().join()).length, 1, "one row for the pair");
  // an accepted pair: either side ending it keeps the row as ended
  trained(J, K, 1);
  await call("keep", { id: J }, "tok-k");   // she offers this time, on the same row
  assert.equal(row().requester_id, K); assert.equal(row().status, "pending");
  await call("respond", { id: K, accept: true }, "tok-j");
  assert.equal(row().status, "accepted");
  await call("disconnect", { id: J }, "tok-k");
  assert.equal(row().status, "ended"); assert.equal(await seen("tok-j", K), "none");
  // 20 disconnects a day; the 21st is refused
  db.tables.request_log = [];
  for (let i = 0; i < 20; i++) assert.equal((await call("disconnect", { id: K }, "tok-j")).status, 200, "disconnect " + (i + 1));
  const r21 = await call("disconnect", { id: K }, "tok-j");
  assert.equal(r21.status, 429); assert.match(r21.message, /tomorrow|hours|minutes/);
  // GC-S24 (keep): 20 keeps a day; the 21st is refused
  db.tables.request_log = [];
  for (let i = 0; i < 20; i++) await call("keep", { id: K }, "tok-j");
  assert.equal((await call("keep", { id: K }, "tok-j")).status, 429);
  db.tables.request_log = [];
});

await test("scan#21 Women's board opt-in is saved on the profile; member view has no sex", async () => {
  const on = await call("profile_save", { sex_boards: true }, "tok-b");
  assert.equal(on.me.sex_boards, true); assert.equal(db.tables.lifters.find((l) => l.id === B).show_on_sex_boards, true);
  assert.equal((await call("profile_save", { sex_boards: false }, "tok-b")).me.sex_boards, false);
  for (const tok of [undefined, "tok-a", "tok-d"]) assert.equal((await call("member", { id: B }, tok)).member.sex, undefined, `no sex for ${tok ?? "a visitor"}`);
  assert.equal((await call("member", { id: B }, "tok-b")).member.sex, "female", "your own profile has it");
});

await test("scan#59 a man can't post Women only", async () => {
  await call("profile_save", { stats: { sex: "male" } }, "tok-k");
  const no = await call("post", { session: session({ open_to: "women", gym: "Women Gym" }) }, "tok-k");
  assert.equal(no.status, 403); assert.equal(no.message, "To host a women-only session, your profile has to say Women.");
  const unset = await call("post", { session: session({ open_to: "men", gym: "Men Gym" }) }, "tok-j");
  assert.equal(unset.status, 403, "no sex on the profile: neither group");
  const ok = await call("post", { session: session({ open_to: "men", gym: "Men Gym" }) }, "tok-k");
  assert.equal(ok.status, 200, ok.message);
  const edit = await call("edit", { id: ok.session.id, session: session({ open_to: "women", gym: "Men Gym" }) }, "tok-k");
  assert.equal(edit.status, 403, "editing into the other group is refused too");
  await call("delete", { id: ok.session.id }, "tok-k");
});

// ── Slice 1b review fixes ──
const N = "c9c9c9c9-c9c9-4c9c-8c9c-c9c9c9c9c9c9", O = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d0";
users["tok-n"] = { id: N, email: "nia@example.com", user_metadata: { name: "Nia Cole" } };
users["tok-o"] = { id: O, email: "otto@example.com", user_metadata: { name: "Otto Lane" } };

await test("scan#55 two calendar_link taps at once: one link, and the one shown works", async () => {
  await call("board", {}, "tok-o");
  const both = await Promise.all([call("calendar_link", {}, "tok-o"), call("calendar_link", {}, "tok-o")]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const won = both.find((r) => r.status === 200);
  assert.match(both.find((r) => r.status === 409).message, /already have a feed link/);
  assert.equal((await calendar(new Request(won.url))).status, 200, "the link on the page serves the feed");
});

await test("scan#59 changing your profile can't leave you hosting the other group's session", async () => {
  await call("profile_save", { stats: { sex: "female" } }, "tok-n");
  const posted = await call("post", { session: session({ open_to: "women", gym: "Nia Gym" }) }, "tok-n");
  assert.equal(posted.status, 200, posted.message);
  for (const sex of ["male", null]) {
    const r = await call("profile_save", { stats: { sex } }, "tok-n");
    assert.equal(r.status, 409); assert.equal(r.message, "You're hosting a one-group session. Change it to Everyone first.");
  }
  assert.equal(db.tables.lifters.find((l) => l.id === N).sex, "female", "nothing saved");
  assert.equal((await call("profile_save", { stats: { sex: "female" }, level: "beginner" }, "tok-n")).status, 200, "the same sex with other changes is fine");
  assert.equal((await call("edit", { id: posted.session.id, session: session({ open_to: "everyone", gym: "Nia Gym" }) }, "tok-n")).status, 200);
  assert.equal((await call("profile_save", { stats: { sex: "male" } }, "tok-n")).status, 200, "an Everyone session doesn't care");
  await call("profile_save", { stats: { sex: "female" } }, "tok-n");
  await call("delete", { id: posted.session.id }, "tok-n");
});

await test("scan#7 deleting a Test Day after it started is refused; its confirmed results stay", async () => {
  const sid = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1";
  db.tables.lift_sessions.push({ id: sid, host_id: O, status: "open", hidden_at: null, focus: "Test day", gym: "Forge", level: "advanced", date: ymdIn(new Date(Date.now() - 864e5), "UTC"), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() - 864e5).toISOString(), partners_wanted: 8 });
  (db.tables.test_results ??= []).push({ id: "d2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2", session_id: sid, lifter_id: N, entered_by: O, confirmed_by: A, event: "squat", value: 120, bodyweight_kg: 64, gym: "Forge", status: "confirmed" });
  const r = await call("delete", { id: sid }, "tok-o");
  assert.equal(r.status, 409); assert.equal(r.message, "It's already started. Say how it went in the review.");
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  assert.equal(s.status, "open"); assert.ok(!s.cancelled_at);
  assert.equal(db.tables.test_results.find((x) => x.session_id === sid).status, "confirmed", "the witnessed result stays");
});

await test("scan#75 a session a moderator took down can't be reported back into the queue", async () => {
  const p = await call("post", { session: session({ gym: "Hidden Gym" }) }, "tok-o");
  assert.equal(p.status, 200, p.message);
  db.tables.lift_sessions.find((x) => x.id === p.session.id).hidden_at = new Date().toISOString();
  const r = await call("report", { kind: "session", id: p.session.id, reason: "Spam or fake" }, "tok-a");
  assert.equal(r.status, 404); assert.equal(r.message, "That session is no longer on the board.");
  assert.ok(!db.tables.lift_reports.some((x) => x.subject_id === p.session.id), "no report filed");
  db.tables.lift_sessions.find((x) => x.id === p.session.id).hidden_at = null;
  await call("delete", { id: p.session.id }, "tok-o");
  assert.equal((await call("report", { kind: "session", id: p.session.id, reason: "Spam or fake" }, "tok-a")).status, 404, "called off: the same");
});

/* ── Slice G2: gym ids on sessions (GYMS_CONNECT_SPEC 2 "Server side") ── */
const EOS_ANA = "g00pb", EOS_SA = "g00py", IRV_ICD = "g00m6", IRV_JAM = "g00mq";
const clear = (id) => { db.tables.lift_sessions = db.tables.lift_sessions.filter((x) => x.host_id !== id); db.tables.request_log = []; };   // and the post limit
const G1 = users["tok-g1"].id;

await test("GC-S1 a listed id: the stored text is the directory label whatever was sent; id: key; the gym's pin", async () => {
  clear(G1);
  const r = await call("post", { session: session({ gym_id: EOS_ANA, gym: "my secret garage, text 714 555 0134" }) }, "tok-g1");
  assert.equal(r.status, 200, r.message);
  const row = db.tables.lift_sessions.find((x) => x.id === r.session.id);
  assert.equal(row.gym, "EoS Fitness · Anaheim"); assert.equal(row.gym_id, EOS_ANA); assert.equal(row.gym_key, "id:" + EOS_ANA);
  const listed = gymData.rows.find((x) => x[0] === EOS_ANA);
  assert.deepEqual([row.lat, row.lng], [listed[7], listed[8]], "the session's pin is the gym's");
  assert.equal(r.session.gym_id, EOS_ANA); assert.equal(r.session.gym_key, "id:" + EOS_ANA);
  const b = await call("board", {}, "tok-g2");
  assert.equal(b.sessions.find((x) => x.id === r.session.id).gym_key, "id:" + EOS_ANA, "board carries the key");
});

await test("GC-S2 GC-G23 an unknown or malformed id with text: stored as typed with a tx: key; a listed label with a house number isn't a phone number", async () => {
  clear(G1);
  for (const id of ["gzzz9", "s0001", "nope", 42]) {
    const r = await call("post", { session: session({ gym_id: id, gym: "The Barbell Annex" }) }, "tok-g1");
    assert.equal(r.status, 200, `${id}: ${r.message}`);
    const row = db.tables.lift_sessions.find((x) => x.id === r.session.id);
    assert.deepEqual([row.gym, row.gym_id, row.gym_key], ["The Barbell Annex", null, "tx:barbell annex"], String(id));
    clear(G1);
  }
  const typed = await call("post", { session: session({ gym: "eos fitness · anaheim" }) }, "tok-g1");
  assert.equal(typed.session.gym_id, EOS_ANA, "a listed label typed with other capitals becomes that gym");
  clear(G1);
  const house = await call("post", { session: session({ gym_id: "g00sf" }) }, "tok-g1");
  assert.equal(house.status, 200, house.message); assert.equal(house.session.gym, "Exercise Fitness 365 · Bellflower");
  clear(G1);
  assert.equal((await call("post", { session: session({ gym: "24 Hour Fitness" }) }, "tok-g1")).message, "Which 24 Hour Fitness? Pick yours from the list.");
  assert.equal((await call("post", { session: session({ gym: "Garage, 410 N Oak Ave" }) }, "tok-g1")).message, "Leave the street address out. A name and a city is enough.");
});

await test("GC-S3 (post, edit) a closed or retired id is refused; a session posted before it closed keeps it on edit", async () => {
  clear(G1);
  const shut = await call("post", { session: session({ gym_id: SHUT, gym: "anything" }) }, "tok-g1");
  assert.equal(shut.status, 400); assert.equal(shut.message, `${SHUT_LABEL} is listed as closed. Pick another gym.`);
  assert.equal((await call("post", { session: session({ gym_id: "gzzzz" }) }, "tok-g1")).message, "Old Iron · Anaheim is listed as closed. Pick another gym.");
  assert.ok(!db.tables.lift_sessions.some((x) => x.host_id === G1), "nothing written");
  const ok = await call("post", { session: session({ gym_id: EOS_ANA }) }, "tok-g1");
  Object.assign(db.tables.lift_sessions.find((x) => x.id === ok.session.id), { gym: SHUT_LABEL, gym_id: SHUT, gym_key: "id:" + SHUT });   // posted before it closed
  const e = await call("edit", { id: ok.session.id, session: session({ gym_id: SHUT, note: "new note" }) }, "tok-g1");
  assert.equal(e.status, 200, e.message); assert.equal(e.session.gym_id, SHUT); assert.equal(e.session.note, "new note");
  const away = await call("edit", { id: ok.session.id, session: session({ gym_id: "gzzzz" }) }, "tok-g1");
  assert.equal(away.status, 400, "another closed id isn't the stored one");
});

await test("GC-S4 a gym_key in the body is ignored", async () => {
  clear(G1);
  const r = await call("post", { session: session({ gym: "Barbell Annex", gym_key: "id:" + EOS_ANA }) }, "tok-g1");
  assert.equal(r.status, 200);
  assert.deepEqual([r.session.gym_id, r.session.gym_key], [null, "tx:barbell annex"]);
  const e = await call("edit", { id: r.session.id, session: session({ gym_id: EOS_SA, gym_key: "tx:whatever" }) }, "tok-g1");
  assert.equal(e.session.gym_key, "id:" + EOS_SA);
});

await test("GC-S6 edit: a new label for the same listed gym isn't a move; another branch of the chain is", async () => {
  clear(G1);
  const r = await call("post", { session: session({ gym_id: IRV_ICD }) }, "tok-g1");
  await call("join", { id: r.session.id }, "tok-g2");
  db.tables.lift_sessions.find((x) => x.id === r.session.id).gym = "24 Hour Fitness · Irvine";   // the label it shipped with last release
  net.emails.length = 0;
  const same = await call("edit", { id: r.session.id, session: session({ gym_id: IRV_ICD }) }, "tok-g1");
  assert.equal(same.status, 200); assert.equal(same.session.gym, "24 Hour Fitness · Irvine, Irvine Center Drive");
  assert.equal(net.emails.length, 0, "same id: not moved, nobody emailed");
  const G2 = "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2";
  const row = () => db.tables.lift_partners.find((p) => p.session_id === r.session.id && p.lifter_id === G2);
  assert.equal(row().status, "requested", "same id: Hal's request still waits (lift_edit: not moved)");
  const other = await call("edit", { id: r.session.id, session: session({ gym_id: IRV_JAM }) }, "tok-g1");
  assert.equal(other.status, 200, other.message); assert.equal(other.session.gym_key, "id:" + IRV_JAM); assert.equal(other.closed, 1);
  assert.deepEqual([row().status, row().end_code], ["expired", "moved"], "the other branch: moved, the waiting request closes");
  const told = db.tables.lift_notices.filter((n) => n.lifter_id === G2 && n.kind === "request_closed");
  assert.equal(told.length, 1); assert.equal(told[0].facts.why, "moved");
  assert.equal(net.emails.length, 0, "request_closed is in-app only");
});

await test("GC-2 ADDED BY MEMBERS: board lists typed gyms of open sessions (labels only), never listed ones", async () => {
  const b = await call("board");
  assert.ok(!b.typed.some((t) => /EoS Fitness/.test(t)), "a listed gym is not 'typed'");
  assert.ok(b.typed.includes("Iron Works"), "the typed gym of an open session");
  assert.ok(b.typed.every((t) => typeof t === "string"));
});

/* ── Slice G3: my gym (GYMS_CONNECT_SPEC 4, SPEC 7.2 #102 home gym half) ── */
const G2 = users["tok-g2"].id;
const lifter = (id) => db.tables.lifters.find((l) => l.id === id);
const backdate = (min) => { for (const r of db.tables.request_log ?? []) r.at = new Date(Date.parse(r.at) - min * 60e3).toISOString(); };

await test("LS7.2#102 (home gym half) the first home gym is free; a new one within 10 minutes is 429 and nothing is saved; 11 minutes on it's fine", async () => {
  db.tables.request_log = [];
  Object.assign(lifter(G2), { home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null });
  const first = await call("profile_save", { home_gym_id: EOS_ANA, home_gym: "whatever the page said" }, "tok-g2");
  assert.equal(first.status, 200, first.message);
  assert.deepEqual([first.me.home_gym, first.me.home_gym_id, first.me.home_gym_key], ["EoS Fitness · Anaheim", EOS_ANA, "id:" + EOS_ANA]);
  assert.ok(lifter(G2).home_gym_since, "since is stamped");
  backdate(2);
  const again = await call("profile_save", { home_gym: "Forge Barbell Club", name: "Hal Ito-Smith" }, "tok-g2");
  assert.equal(again.status, 429); assert.equal(again.message, "You just changed gyms. Try again in a few minutes.");
  assert.equal(lifter(G2).home_gym_key, "id:" + EOS_ANA, "the gym is unchanged");
  assert.equal(lifter(G2).display_name, "Hal Ito", "and nothing else in that save went through");
  const same = await call("profile_save", { home_gym_id: EOS_ANA, level: "advanced" }, "tok-g2");
  assert.equal(same.status, 200, "the same gym again is not a change"); assert.equal(same.me.level, "advanced");
  backdate(11);
  const later = await call("profile_save", { home_gym: "Forge Barbell Club" }, "tok-g2");
  assert.equal(later.status, 200, later.message);
  assert.deepEqual([later.me.home_gym, later.me.home_gym_id, later.me.home_gym_key], ["Forge Barbell Club", null, "tx:forge barbell"]);
  const cleared = await call("profile_save", { home_gym: "" }, "tok-g2");
  assert.equal(cleared.status, 200, "clearing is never refused");
  assert.deepEqual([cleared.me.home_gym, cleared.me.home_gym_id, cleared.me.home_gym_key], ["", null, ""]);
  const soon = await call("profile_save", { home_gym_id: EOS_SA }, "tok-g2");
  assert.equal(soon.status, 429, "a gym set again within 10 minutes of the last one is still a change");
});

await test("GC-S3 (profile_save half) a closed or retired home gym is refused; my unchanged closed home gym is kept; the gym rules apply", async () => {
  db.tables.request_log = [];
  Object.assign(lifter(G2), { home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null });
  const shut = await call("profile_save", { home_gym_id: SHUT }, "tok-g2");
  assert.equal(shut.status, 400); assert.equal(shut.message, `${SHUT_LABEL} is listed as closed. Pick another gym.`);
  assert.equal((await call("profile_save", { home_gym_id: "gzzzz" }, "tok-g2")).status, 400, "retired");
  assert.equal(lifter(G2).home_gym_key, "", "nothing written");
  Object.assign(lifter(G2), { home_gym: SHUT_LABEL, home_gym_id: SHUT, home_gym_key: "id:" + SHUT, home_gym_since: new Date(Date.now() - 864e5).toISOString() });   // set before it closed
  const kept = await call("profile_save", { home_gym_id: SHUT, home_gym: SHUT_LABEL, level: "elite" }, "tok-g2");
  assert.equal(kept.status, 200, kept.message); assert.equal(kept.me.home_gym_id, SHUT); assert.equal(kept.me.level, "elite");
  assert.equal((await call("profile_save", { home_gym: "24 Hour Fitness" }, "tok-g2")).message, "Which 24 Hour Fitness? Pick yours from the list.");
  assert.equal((await call("profile_save", { home_gym: "Garage, call 714 555 0134" }, "tok-g2")).status, 400, "no contact details");
  assert.equal((await call("profile_save", { home_gym: "Sample Barbell Club · Demo City" }, "tok-g2")).status, 400, "no demo sample gym");
  assert.equal((await call("profile_save", { home_gym_id: EOS_ANA })).status, 401, "members only");
  assert.equal(lifter(G2).home_gym_id, SHUT);
});

await test("GC-4 a home gym is never shown to anyone else: not on the board, not on a member profile", async () => {
  const b = await call("board", {}, "tok-g1");
  const m = await call("member", { id: G2 }, "tok-g1");
  assert.ok(!/home_gym|Fitness 100/.test(JSON.stringify(b.sessions)) && !/home_gym/.test(JSON.stringify(m)), "no home gym in what others read");
  assert.equal(b.me.home_gym, "", "my own is mine to see");
});

/* ── Slice LK6: my training settings and Best matches (SPEC 3.2 profile_save, board match; 7.2 #102; GC-S5) ── */
await test("LS7.2#102 (settings half) profile_save keeps usual times, who can ask me, my time zone and the first run; a bad value refuses the whole save", async () => {
  db.tables.request_log = [];
  Object.assign(lifter(G2), { usual_times: [], asks_from: "everyone", tz: "", onboarded_at: null, level: "beginner" });
  const r = await call("profile_save", { usual_times: ["weekends", "mornings"], asks_from: "connections", tz: "America/Los_Angeles", onboarded: true }, "tok-g2");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.me.usual_times, r.me.asks_from, r.me.onboarded], [["mornings", "weekends"], "connections", true]);
  assert.equal(lifter(G2).tz, "America/Los_Angeles"); const at = lifter(G2).onboarded_at; assert.ok(at, "stamped");
  assert.ok(!("tz" in r.me) && !("onboarded_at" in r.me), "the page gets a yes/no, not the stamp");
  const again = await call("profile_save", { onboarded: true, tz: "Mars/Base" }, "tok-g2");
  assert.equal(again.status, 200); assert.equal(lifter(G2).onboarded_at, at, "stamped once"); assert.equal(lifter(G2).tz, "America/Los_Angeles", "an unknown zone is dropped");
  for (const bad of [{ usual_times: ["dawn"] }, { usual_times: "mornings" }, { asks_from: "friends" }, { onboarded: false }]) {
    const no = await call("profile_save", { ...bad, level: "elite" }, "tok-g2");
    assert.equal(no.status, 400, JSON.stringify(bad));
    assert.equal(lifter(G2).level, "beginner", "nothing else in that save went through");
  }
  assert.equal((await call("profile_save", { usual_times: ["dawn"] }, "tok-g2")).message, "Pick times from the list.");
  assert.deepEqual(lifter(G2).usual_times, ["mornings", "weekends"]);
  const cleared = await call("profile_save", { usual_times: [] }, "tok-g2");
  assert.deepEqual(cleared.me.usual_times, []);
  assert.equal((await call("profile_save", { usual_times: ["mornings"] })).status, 401, "members only");
  // the first run's one save: gym, times, level and onboarded together
  Object.assign(lifter(G2), { home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null, onboarded_at: null });
  const one = await call("profile_save", { home_gym_id: EOS_SA, home_gym: "", usual_times: ["evenings"], level: "intermediate", onboarded: true }, "tok-g2");
  assert.equal(one.status, 200, one.message);
  assert.deepEqual([one.me.home_gym_key, one.me.usual_times, one.me.level, one.me.onboarded], ["id:" + EOS_SA, ["evenings"], "intermediate", true]);
});

await test("GC-S5 two sessions at two branches of one chain, me with one as home gym: only one has match.reason \"Your gym\"; reasons only for others' rows; visitors get none", async () => {
  clear(G1); clear(B);
  db.tables.lift_connections = (db.tables.lift_connections ?? []).filter((c) => ![c.requester_id, c.addressee_id].includes(users["tok-g2"].id));
  const a = await call("post", { session: session({ gym_id: EOS_ANA, gym: "", level: "advanced" }) }, "tok-g1");
  const b2 = await call("post", { session: session({ gym_id: EOS_SA, gym: "", level: "advanced", start_min: 19 * 60 }) }, "tok-b");
  assert.equal(a.status, 200, a.message); assert.equal(b2.status, 200, b2.message);
  Object.assign(lifter(G2), { home_gym: "EoS Fitness · Santa Ana", home_gym_id: EOS_SA, home_gym_key: "id:" + EOS_SA, usual_times: [], level: "intermediate" });
  const board = await call("board", {}, "tok-g2");
  const ana = board.sessions.find((x) => x.id === a.session.id), sa = board.sessions.find((x) => x.id === b2.session.id);
  assert.deepEqual(sa.match, { score: 50, reason: "Your gym · one level up" });
  assert.deepEqual(ana.match, { score: 10, reason: "One level up" }, "another branch of the chain is not my gym");
  // my partner (an accepted connection) adds 10 and says so
  db.tables.lift_connections.push({ id: "c-lk6", requester_id: users["tok-g2"].id, addressee_id: users["tok-g1"].id, status: "accepted", note: "", session_id: null, ended_at: null });
  const withPartner = (await call("board", {}, "tok-g2")).sessions.find((x) => x.id === a.session.id);
  assert.deepEqual(withPartner.match, { score: 20, reason: "One level up · you're partners" });
  const own = (await call("board", {}, "tok-g1")).sessions.find((x) => x.id === a.session.id);
  assert.equal(own.match, null, "my own session has no reason");
  assert.ok((await call("board")).sessions.every((x) => x.match === null), "a visitor gets no match");
  db.tables.lift_connections = db.tables.lift_connections.filter((c) => c.id !== "c-lk6");
  clear(G1); clear(B);
});

/* ── slice MOOD: how I'm feeling ── */
await test("MOOD mood_save: sets a mood (trimmed, one line), clears it with blank or null; refuses 30, contact details and a non-string; visitors 401", async () => {
  db.tables.request_log = [];
  assert.equal((await call("mood_save", { mood: "Leg day" })).status, 401);
  const r = await call("mood_save", { mood: "  Leg day,\n wish me luck  " }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.equal(r.me.mood, "Leg day, wish me luck");
  assert.ok(Date.parse(r.me.mood_at) <= Date.now() && Date.parse(r.me.mood_at) > Date.now() - 6e4);
  const row = db.tables.lifters.find((l) => l.id === B);
  assert.equal(row.mood, "Leg day, wish me luck"); assert.ok(row.mood_at);
  assert.equal((await call("mood_save", { mood: "a".repeat(29) }, "tok-b")).me.mood, "a".repeat(29), "29 is under 30");
  assert.equal((await call("mood_save", { mood: "😀".repeat(29) }, "tok-b")).me.mood, "😀".repeat(29), "29 emoji: counted by code points");
  for (const [mood, msg] of [["a".repeat(30), "Keep it under 30 characters."], ["😀".repeat(30), "Keep it under 30 characters."],
    ["text 714 555 0134", 'Take out "714 555 0134". Your mood is shown to other members.'], ["snap maya", 'Take out "snap maya". Your mood is shown to other members.'],
    ["me@gmail.com", 'Take out "me@gmail.com". Your mood is shown to other members.'], [42, "Write how you're feeling, or leave it blank to clear it."]]) {
    const no = await call("mood_save", { mood }, "tok-b");
    assert.equal(no.status, 400, String(mood)); assert.equal(no.message, msg);
  }
  assert.equal(db.tables.lifters.find((l) => l.id === B).mood, "😀".repeat(29), "a refusal changes nothing");
  for (const mood of ["", "   ", null, "​"]) {
    await call("mood_save", { mood: "Back at it" }, "tok-b");
    const c = await call("mood_save", { mood }, "tok-b");
    assert.equal(c.status, 200); assert.deepEqual([c.me.mood, c.me.mood_at], [null, null], JSON.stringify(mood));
    assert.deepEqual([db.tables.lifters.find((l) => l.id === B).mood, db.tables.lifters.find((l) => l.id === B).mood_at], [null, null]);
  }
  db.tables.request_log = [];
});

await test("MOOD 24 hours: the board's me, member and profile show it under a day old, then null (the server never sends an old one)", async () => {
  db.tables.request_log = [];
  await call("mood_save", { mood: "Deload week" }, "tok-b");
  const set = Date.parse(db.tables.lifters.find((l) => l.id === B).mood_at);
  assert.equal((await call("member", { id: B }, "tok-a")).member.mood, "Deload week");
  assert.equal((await call("member", { id: B })).member.mood, "Deload week", "a visitor reads it like the name");
  assert.equal((await call("board", {}, "tok-b")).me.mood, "Deload week");
  try {
    db.at(new Date(set + 23.9 * 36e5).toISOString());
    assert.equal((await call("member", { id: B }, "tok-a")).member.mood, "Deload week", "23.9 hours");
    db.at(new Date(set + 24 * 36e5).toISOString());
    const m = (await call("member", { id: B }, "tok-a")).member;
    assert.deepEqual([m.mood, m.mood_at], [null, null], "24 hours: gone");
    assert.deepEqual([(await call("board", {}, "tok-b")).me.mood], [null]);
    assert.ok(!JSON.stringify(await call("member", { id: B }, "tok-a")).includes("Deload"), "not in the answer at all");
  } finally { db.realTime(); }
  await call("mood_save", { mood: null }, "tok-b");
  db.tables.request_log = [];
});

await test("MOOD rate limit: 20 saves an hour (slow mood 20/60), the 21st is 429 and changes nothing", async () => {
  db.tables.request_log = [];
  for (let i = 0; i < 20; i++) assert.equal((await call("mood_save", { mood: "Set " + i }, "tok-b")).status, 200);
  const no = await call("mood_save", { mood: "One more" }, "tok-b");
  assert.equal(no.status, 429); assert.equal(no.message, "That's a lot in a short time. Try again in an hour.");
  assert.equal(db.tables.lifters.find((l) => l.id === B).mood, "Set 19");
  assert.equal(db.tables.request_log.filter((r) => r.key === `mood:m:${B}`).length, 20);
  db.tables.request_log = [];
  await call("mood_save", { mood: null }, "tok-b");
  db.tables.request_log = [];
});

await test("MOOD privacy: a blocked pair never reads it (404 on member); a banned member's is never shown, and they can clear but not set one", async () => {
  db.tables.request_log = [];
  await call("mood_save", { mood: "PR attempt today" }, "tok-b");
  (db.tables.lift_blocks ??= []).push({ blocker_id: A, blocked_id: B, created_at: new Date().toISOString() });
  const blocked = await call("member", { id: B }, "tok-a");
  assert.equal(blocked.status, 404); assert.ok(!JSON.stringify(blocked).includes("PR attempt"));
  db.tables.lift_blocks = db.tables.lift_blocks.filter((x) => !(x.blocker_id === A && x.blocked_id === B));
  const row = db.tables.lifters.find((l) => l.id === B);
  row.banned_at = new Date().toISOString();
  try {
    assert.equal((await call("member", { id: B }, "tok-a")).member.mood, null, "a banned member's mood isn't shown");
    const no = await call("mood_save", { mood: "Still here" }, "tok-b");
    assert.equal(no.status, 403); assert.equal(row.mood, "PR attempt today");
    assert.equal((await call("mood_save", { mood: "" }, "tok-b")).status, 200, "clearing is always allowed");
    assert.equal(row.mood, null);
  } finally { row.banned_at = null; }
  db.tables.request_log = [];
});

/* ════════ PHOTO: the gym photo portfolio (slice PHOTO) ════════ */
const { makeIndex: mkIx } = await import("../functions/_shared/gyms.js");
const { sigV4 } = await import("../functions/_shared/photos.ts");
const PIX = mkIx(gymData);
const PG = [...PIX.all.values()].find((g) => !g.closed && g.brand && Number.isFinite(g.lat));
const PG2 = [...PIX.all.values()].find((g) => !g.closed && g.id !== PG.id && Number.isFinite(g.lat));
const seg = (m, payload) => [0xff, m, ((payload.length + 2) >> 8) & 255, (payload.length + 2) & 255, ...payload];
const jpeg = (w = 1200, h = 1600) => Buffer.from([0xff, 0xd8, ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
  ...seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, 0x47, 0x50, 0x53, 9, 9, 9]), ...seg(0xdb, Array(65).fill(1)),
  ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0x34, 0xff, 0xd9]).toString("base64");
const at = (g, m = 0, acc = 20) => ({ gym_id: g.id, lat: g.lat + m / 111195, lng: g.lng, accuracy: acc, image: jpeg() });
const SHIRTLESS = { ModerationLabels: [{ Name: "Barechested Male", ParentName: "Suggestive", Confidence: 99 }, { Name: "Suggestive", ParentName: "", Confidence: 99 }] };
const EXPLICIT = { ModerationLabels: [{ Name: "Exposed Male Genitalia", ParentName: "Explicit Nudity", Confidence: 97, TaxonomyLevel: 3 }, { Name: "Explicit Nudity", ParentName: "Explicit", Confidence: 97, TaxonomyLevel: 2 }] };
const quiet = () => { db.tables.request_log = []; };
const photosOf = (id) => (db.tables.lift_photos ?? []).filter((p) => p.lifter_id === id);
const resetPhotos = () => { db.tables.lift_photos = []; for (const b of Object.values(db.buckets)) b.clear(); db.tables.lift_reports = (db.tables.lift_reports ?? []).filter((r) => r.subject_type !== "photo"); };
Object.assign(env, { AWS_ACCESS_KEY_ID: "AKIDTEST", AWS_SECRET_ACCESS_KEY: "secret", AWS_REGION: "us-west-2" });

await test("PHOTO sigV4 signs as AWS documents it (the get-vanilla example of the SigV4 test suite)", async () => {
  const h = await sigV4({ method: "GET", host: "example.amazonaws.com", path: "/", body: "", headers: {}, region: "us-east-1", service: "service",
    id: "AKIDEXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", at: new Date("2015-08-30T12:36:00Z") });
  assert.equal(h.Authorization, "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31");
});

await test("PHOTO photo_add only while At the gym, at that listed gym, within 250 m from a fix no rougher than 250 m (the server's check)", async () => {
  quiet(); resetPhotos(); net.screen = () => SHIRTLESS;
  db.tables.lifter_presence = (db.tables.lifter_presence ?? []).filter((r) => r.lifter_id !== G1);
  assert.equal((await call("photo_add", at(PG))).status, 401);
  const none = await call("photo_add", at(PG), "tok-g1");
  assert.equal(none.status, 409); assert.equal(none.message, "Set your status to At the gym first. Photos can only be added at the gym you're at.");
  assert.equal((await call("pulse", { set: "online" }, "tok-g1")).me.status, "online");
  assert.equal((await call("photo_add", at(PG), "tok-g1")).status, 409, "Online is not At the gym");
  assert.equal((await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1")).me.status, "gym");
  const wrong = await call("photo_add", at(PG2), "tok-g1");
  assert.equal(wrong.status, 409); assert.equal(wrong.message, "That's not the gym your status shows. Change your status first.");
  const far = await call("photo_add", at(PG, 400), "tok-g1");
  assert.equal(far.status, 403); assert.equal(far.message, `You need to be at ${PG.label} to add a photo.`);
  assert.equal((await call("photo_add", at(PG, 0, 600), "tok-g1")).message, "Location too rough, step outside or try again.");
  assert.equal((await call("photo_add", { ...at(PG), accuracy: undefined }, "tok-g1")).status, 400);
  assert.equal(net.screens.length, 0, "nothing refused here reached the screen");
  assert.equal(photosOf(G1).length, 0);
  // the status ends (90 minutes): no more photos
  db.tick(91);
  assert.equal((await call("photo_add", at(PG), "tok-g1")).status, 409);
  db.realTime();
});

await test("PHOTO a passed photo: the stamp is the server's (gym place, date and time in Los Angeles), EXIF gone, live in the photos bucket only", async () => {
  quiet(); resetPhotos(); net.screen = () => SHIRTLESS; net.screens.length = 0;
  db.at("2026-12-15T14:37:00Z");
  try {
    await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1");
    const r = await call("photo_add", { ...at(PG, 120), stamp: "Fake Gym · 01/01/2020", taken_at: "2020-01-01T00:00:00Z" }, "tok-g1");
    assert.equal(r.status, 200, r.message);
    const place = `${PG.brand.name} · ${PG.city}`;
    assert.equal(r.photo.stamp, `${place} · 12/15/2026 · 6:37 AM`);
    assert.equal(r.photo.alt, `Photo at ${place}, 12/15/2026`);
    assert.equal(r.photo.status, "live"); assert.equal(r.pending, undefined);
    assert.match(r.photo.url, /\/sign\/photos\//);
    const row = photosOf(G1)[0];
    assert.equal(row.taken_at, "2026-12-15T14:37:00.000Z"); assert.equal(row.gym_id, PG.id); assert.equal(row.w, 1200); assert.equal(row.h, 1600);
    const stored = db.buckets.photos.get(row.path);
    assert.ok(stored && !Buffer.from(stored).includes(Buffer.from("Exif")), "metadata stripped on the server");
    assert.equal(db.buckets["photos-quarantine"].size, 0, "quarantine emptied");
    // what went to the screen: the stripped image, signed
    assert.equal(net.screens.length, 1);
    assert.match(net.screens[0].headers.Authorization, /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/20261215\/us-west-2\/rekognition\/aws4_request/);
    assert.ok(!Buffer.from(net.screens[0].body.Image.Bytes, "base64").includes(Buffer.from("Exif")));
    // others see it; a visitor doesn't
    const seen = await call("photos", { id: G1 }, "tok-a");
    assert.equal(seen.photos.length, 1); assert.equal(seen.photos[0].stamp, r.photo.stamp); assert.equal(seen.photos[0].status, undefined);
    assert.deepEqual((await call("photos", { id: G1 })).photos, []);
  } finally { db.realTime(); }
});

await test("PHOTO refused: the image is deleted and the member told plainly; the third in 24 hours pauses uploads and tells the moderators", async () => {
  quiet(); resetPhotos(); net.screen = () => EXPLICIT; net.emails.length = 0;
  await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1");
  for (let i = 1; i <= 3; i++) {
    const r = await call("photo_add", at(PG), "tok-g1");
    assert.equal(r.status, 422); assert.equal(r.message, "This photo can't be posted. Spot Me doesn't allow nudity."); assert.equal(r.code, "refused");
    assert.equal(db.buckets["photos-quarantine"].size + db.buckets.photos.size, 0, "no image kept");
  }
  assert.deepEqual(photosOf(G1).map((p) => p.status), ["refused", "refused", "refused"]);
  assert.equal(photosOf(G1)[0].verdict, "Exposed Male Genitalia");
  const auto = db.tables.lift_reports.filter((r) => r.subject_type === "photo");
  assert.equal(auto.length, 1); assert.equal(auto[0].reporter_id, G1); assert.equal(auto[0].reason, "Photos refused by the screen");
  assert.equal(net.emails.filter((e) => e.to === "mods@example.com" && /uploads paused/i.test(e.subject)).length, 1);
  net.screen = () => SHIRTLESS;
  const paused = await call("photo_add", at(PG), "tok-g1");
  assert.equal(paused.status, 429); assert.equal(paused.code, "paused"); assert.equal(paused.message, "Photo uploads are paused for 24 hours after 3 refused photos.");
  assert.deepEqual((await call("photos", { id: G1 }, "tok-a")).photos, [], "nothing refused is ever shown");
});

await test("PHOTO screen down: the photo stays pending in quarantine (the owner sees it waiting, nobody else); the cron screens it again", async () => {
  quiet(); resetPhotos(); net.screen = () => "down";
  await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1");
  const r = await call("photo_add", at(PG), "tok-g1");
  assert.equal(r.status, 200); assert.equal(r.pending, true); assert.equal(r.message, "Your photo is being checked. It shows once it passes.");
  assert.equal(r.photo.status, "pending"); assert.match(r.photo.url, /photos-quarantine/);
  assert.equal(db.buckets.photos.size, 0); assert.equal(db.buckets["photos-quarantine"].size, 1);
  assert.deepEqual((await call("photos", { id: G1 }, "tok-a")).photos, [], "never shown unscreened");
  assert.equal((await call("photos", { id: G1 }, "tok-g1")).photos[0].status, "pending");
  net.screen = () => "throw";
  assert.equal((await call("photo_add", at(PG), "tok-g1")).pending, true, "no connection: pending too");
  // no key at all: pending, and the screen is never called
  const key = env.AWS_ACCESS_KEY_ID; delete env.AWS_ACCESS_KEY_ID; const n0 = net.screens.length;
  try { assert.equal((await call("photo_add", at(PG), "tok-g1")).pending, true); assert.equal(net.screens.length, n0); }
  finally { env.AWS_ACCESS_KEY_ID = key; }
  // the cron, a few minutes on: first still down, then the screen answers
  db.tick(5);
  try {
    net.screen = () => "down";
    const cron = (b = {}) => reminders(new Request("https://x/functions/v1/spotme-reminders", { method: "POST", headers: { "x-cron-key": env.CRON_KEY }, body: JSON.stringify(b) }));
    assert.equal((await (await cron()).json()).screened, 0);
    assert.equal(photosOf(G1).filter((p) => p.status === "pending").length, 3);
    net.screen = () => SHIRTLESS;
    assert.equal((await (await cron()).json()).screened, 3);
    assert.equal(photosOf(G1).filter((p) => p.status === "live").length, 3);
    assert.equal(db.buckets["photos-quarantine"].size, 0); assert.equal(db.buckets.photos.size, 3);
    assert.equal((await call("photos", { id: G1 }, "tok-a")).photos.length, 3);
  } finally { db.realTime(); }
});

await test("PHOTO limits on the server: 12 kept, 6 uploads in 24 hours (deleted ones count); delete is the owner's and takes the image", async () => {
  quiet(); resetPhotos(); net.screen = () => SHIRTLESS;
  await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1");
  const old = new Date(Date.now() - 30 * 36e5).toISOString();
  for (let i = 0; i < 12; i++) db.tables.lift_photos.push({ id: `0000000${i % 10}-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`, lifter_id: G1, gym_id: PG.id, place: "x", stamp: "x", taken_at: old, path: `${G1}/old${i}.jpg`, status: "live", created_at: old, hidden_at: null, deleted_at: null, tries: 0 });
  const full = await call("photo_add", at(PG), "tok-g1");
  assert.equal(full.status, 429); assert.equal(full.message, "Your portfolio holds 12 photos. Delete one to add another.");
  // someone else can't delete it; the owner can
  const one = db.tables.lift_photos[0];
  db.buckets.photos.set(one.path, new Uint8Array([1]));
  assert.equal((await call("photo_delete", { id: one.id }, "tok-a")).status, 404);
  assert.equal((await call("photo_delete", { id: one.id }, "tok-g1")).status, 200);
  assert.ok(one.deleted_at); assert.equal(db.buckets.photos.has(one.path), false);
  assert.equal((await call("photo_delete", { id: one.id }, "tok-g1")).status, 404, "already gone");
  // now 11 kept: uploads go through, six in a day, deleting doesn't give one back
  for (let i = 0; i < 6; i++) {
    const r = await call("photo_add", at(PG), "tok-g1"); assert.equal(r.status, 200, r.message);
    if (i < 5) await call("photo_delete", { id: r.photo.id }, "tok-g1");
  }
  const day = await call("photo_add", at(PG), "tok-g1");
  assert.equal(day.status, 429); assert.equal(day.message, "That's 6 photos today. Try again tomorrow.");
});

await test("PHOTO privacy and input: a blocked pair gets 404; a banned owner's are never shown and they can't add; hidden ones stay off; only a JPEG under the size", async () => {
  quiet(); resetPhotos(); net.screen = () => SHIRTLESS;
  await call("pulse", { set: "gym", gym_id: PG.id }, "tok-g1");
  const r = await call("photo_add", at(PG), "tok-g1"); assert.equal(r.status, 200);
  (db.tables.lift_blocks ??= []).push({ blocker_id: G1, blocked_id: A, created_at: new Date().toISOString() });
  try { assert.equal((await call("photos", { id: G1 }, "tok-a")).status, 404); }
  finally { db.tables.lift_blocks = db.tables.lift_blocks.filter((x) => !(x.blocker_id === G1 && x.blocked_id === A)); }
  photosOf(G1)[0].hidden_at = new Date().toISOString();
  assert.deepEqual((await call("photos", { id: G1 }, "tok-a")).photos, [], "hidden by reports");
  assert.equal((await call("photos", { id: G1 }, "tok-g1")).photos[0].hidden, true, "the owner sees it marked");
  photosOf(G1)[0].hidden_at = null;
  const me = db.tables.lifters.find((l) => l.id === G1);
  me.banned_at = new Date().toISOString();
  try {
    assert.deepEqual((await call("photos", { id: G1 }, "tok-a")).photos, []);
    assert.equal((await call("photo_add", at(PG), "tok-g1")).status, 403);
  } finally { me.banned_at = null; }
  quiet();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64");
  assert.equal((await call("photo_add", { ...at(PG), image: png }, "tok-g1")).message, "That photo didn't come through. Take it again.");
  assert.equal((await call("photo_add", { ...at(PG), image: "A".repeat(1300000) }, "tok-g1")).status, 400, "too big");
  assert.equal((await call("photo_add", { ...at(PG), image: jpeg(2400, 1600) }, "tok-g1")).status, 400, "over 1600 px");
  assert.equal((await call("photo_add", { ...at(PG), image: 42 }, "tok-g1")).status, 400);
  assert.equal((await call("photos", { id: "nope" }, "tok-a")).status, 404);
  resetPhotos(); quiet();
});

console.log(`server: ${passed} tests passed`);
