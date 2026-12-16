// Spot Me: the shared rules (js/levels.js), and that the server's copy is the same file.
//   npm test   (or: node scripts/test-levels.mjs)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assess, tierFor, checkStats, parseMile, fmtMile, bodyFatLabel, toKg } from "../js/standards.js";
import { checkWorkout, checkComment, e1rm, summarize, findPRs, statsFrom, weeks, streak, weekStart, parseDuration, fmtDuration, challengeProgress, boardScore, liftSeries, addDays, FEED, feedLimit, feedCursor } from "../js/workouts.js";
import { estimateLevel, isNear, checkSession, contactIn, needsName, DEFAULT_NAME, NAME_FIRST, whenLabel, zoneTag, minutesIn, instantIn, ymdIn, reviewOpen, shortName, matches, nearLevels, openCounts, upcoming, checkName, TEST_DAY } from "../js/levels.js";
import { demoSessions, demoPastTestDays, retimeOddSamples, DEMO_HOURS, MAYA_LEAD, SAMPLE_GYMS, OLD_SAMPLE_GYMS } from "../js/demo-seed.js";
import gymsData from "../js/gyms-data.js";
import { makeIndex, placeFrom, typedKey } from "../js/gyms.js";
import { lockRules, presenceState, placeVisible, validTz, checkPresence, PRESENCE, PRESENCE_GYM } from "../js/levels.js";
import { LOCK, CANCEL_REASONS, minsToStart, isInstant, requestCloses, requestOpen, requestExpired, partnerState, partnerWhy, canAskAgain, canLock,
  isLateCancel, canMove, clashes, countdown, checkinWindow, canCheckIn, canRunLate, lockPhase, reviewReady, nowItem, todoOf } from "../js/levels.js";
import { noticesFor, noticeLine, noticeEmail, inboxBadge, primaryOf, NOTICE_KINDS, NOTICE_UNLISTED } from "../js/levels.js";
import { inQuietHours, localMin, whenFull, mailPlan, ALERT, wantsAlert } from "../js/levels.js";
import { CHAT, QUICK, quickText, chatState, chatSession, chatsAfterCard } from "../js/levels.js";
import { RELY, commitOutcome, reliability, showsUp, commitsOf, relyLine, SHOWS_UP_WHY } from "../js/levels.js";
import { ASK, ASK_FOCUS, checkAsk, askExpires, askExpired } from "../js/levels.js";
import { sharedSession, keepNext, canKeep, KEEP_NOT_TRAINED, KEEP_ANSWERED } from "../js/levels.js";
import { repostOf, REPOST_LEAD_MIN } from "../js/levels.js";
import { MOOD, MOOD_MAX, checkMood, moodLive, moodLength, moodCut } from "../js/levels.js";
import { USUAL_TIMES, ASKS_FROM, timeBucket, matchScore, matchReason, byMatch, bySoonest, joinable, checkPrefs } from "../js/levels.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok  " + name); };

test("browser and server use the same rules file", () => {
  const a = readFileSync(new URL("../js/levels.js", import.meta.url), "utf8");
  const b = readFileSync(new URL("../server/functions/_shared/levels.js", import.meta.url), "utf8");
  assert.equal(a, b, "copy js/levels.js to server/functions/_shared/levels.js");
  const c = readFileSync(new URL("../js/standards.js", import.meta.url), "utf8");
  const d = readFileSync(new URL("../server/functions/_shared/standards.js", import.meta.url), "utf8");
  assert.equal(c, d, "copy js/standards.js to server/functions/_shared/standards.js");
  const e = readFileSync(new URL("../js/workouts.js", import.meta.url), "utf8");
  const f = readFileSync(new URL("../server/functions/_shared/workouts.js", import.meta.url), "utf8");
  assert.equal(e, f, "copy js/workouts.js to server/functions/_shared/workouts.js");
});

test("GC-G4 the gym directory and its rules are byte-identical on the server", () => {
  for (const f of ["gyms.js", "gyms-data.js"]) {
    const a = readFileSync(new URL(`../js/${f}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../server/functions/_shared/${f}`, import.meta.url), "utf8");
    assert.equal(a, b, `copy js/${f} to server/functions/_shared/${f} (gyms-data.js: node scripts/gyms/build.mjs writes both)`);
  }
});

test("GC-G25 js/levels.js imports nothing from gyms* (the directory loads lazily; the rules never wait for it)", () => {
  const src = readFileSync(new URL("../js/levels.js", import.meta.url), "utf8");
  assert.ok(!/\bimport\b[^;]*gyms/.test(src) && !/import\(\s*["'][^"']*gyms/.test(src));
});

test("G1-contact rule: the chain 'Snap Fitness' is not a Snapchat handle; 'snap fitnessmaya' still is", () => {
  assert.equal(contactIn("Snap Fitness · Orange"), "");
  assert.equal(contactIn("snap gym after work"), "");
  assert.equal(contactIn("snap fitnessmaya"), "snap fitnessmaya");
  assert.equal(contactIn("snap mayalifts"), "snap mayalifts");
  // review G1: a dot after the ordinary word is part of a handle, not the end of a word
  assert.equal(contactIn("ig fitness.maya"), "ig fitness.maya");
  assert.equal(contactIn("snap gym.rat22"), "snap gym.rat22");
  assert.equal(contactIn("ig the.maya"), "ig the.maya");
  assert.equal(contactIn("tiktok fitness.jen"), "tiktok fitness.jen");
  assert.equal(contactIn("Snap Fitness."), "");
  assert.equal(contactIn("snap the hips"), "");
  assert.equal(contactIn("ig story was fire"), "");
});

test("scan#0 the schema upgrade renames members whose name was made from their email", () => {
  const sql = readFileSync(new URL("../server/schema.sql", import.meta.url), "utf8");
  const upgrade = sql.slice(sql.indexOf("-- ── upgrading a database"), sql.indexOf("-- ── the three writes"));
  const m = upgrade.match(/update lifters set display_name = 'Member'\s+where display_name <> 'Member' and lower\(display_name\) = lower\(left\(split_part\(email, '@', 1\), (\d+)\)\);/);
  assert.ok(m, "the repair is in the upgrade block (checked on a scratch Postgres with scripts/check-schema.mjs)");
  assert.equal(Number(m[1]), 40, "cut where the old fallback cut it: the name limit");
});

test("standards: split by sex and scaled by bodyweight", () => {
  // the same 100 kg bench at 80 kg bodyweight: 1.25x
  assert.equal(tierFor("bench", { sex: "male", weight_kg: 80, bench: 100 }), 1, "men: intermediate");
  assert.equal(tierFor("bench", { sex: "female", weight_kg: 80, bench: 100 }), 2, "women: advanced");
  assert.equal(tierFor("bench", { sex: "male", weight_kg: 80, bench: 99 }), 0);
  assert.equal(tierFor("deadlift", { sex: "male", weight_kg: 80, deadlift: 240 }), 3);
  assert.equal(tierFor("bench", { weight_kg: 80, bench: 100 }), null, "no sex, no score");
  assert.equal(tierFor("bench", { sex: "male", bench: 100 }), null, "lifts need bodyweight");
  assert.equal(tierFor("mile", { sex: "male", mile: 420 }), 2); assert.equal(tierFor("mile", { sex: "female", mile: 420 }), 2);
  assert.equal(tierFor("mile", { sex: "female", mile: 400 }), 3); assert.equal(tierFor("mile", { sex: "male", mile: 700 }), 0);
  assert.equal(tierFor("cardio", { sex: "female", cardio: 60 }), 2);
  const a = assess({ sex: "male", unit: "kg", weight_kg: 80, bench: 100, squat: 180, deadlift: 200, mile: 480 });
  assert.equal(a.rows.length, 4); assert.equal(a.overall, "advanced");  // tiers 1,2,2,1 -> 1.5 -> rounds up
  assert.equal(a.rows[0].next, "140 kg for advanced");
  assert.equal(assess({}).overall, null);
  assert.equal(assess({ sex: "male", unit: "lb", weight_kg: toKg(200, "lb"), bench: toKg(225, "lb") }).rows[0].next, "250 lb for intermediate");
});

test("stats: units, ranges, mile parsing, body fat label", () => {
  assert.equal(parseMile("7:45"), 465); assert.equal(parseMile("7.5"), 450); assert.equal(parseMile("abc"), null); assert.equal(parseMile("1:00"), null);
  assert.equal(fmtMile(465), "7:45");
  assert.deepEqual(checkStats({ sex: "female", weight_kg: "61.23", bench: "", other: 3 }).value, { sex: "female", weight_kg: 61.2 });
  assert.equal(checkStats({ sex: "x" }).ok, false); assert.equal(checkStats({ height_cm: 400 }).field, "height_cm");
  assert.equal(bodyFatLabel(15, "male"), "Fit"); assert.equal(bodyFatLabel(15, "female"), "Athletic"); assert.equal(bodyFatLabel(null, "male"), "");
});

test("estimator: total / bodyweight, boundaries at 3, 4.5 and 6", () => {
  assert.equal(estimateLevel(100, 100, 80, 119).level, "beginner");      // 2.99
  assert.equal(estimateLevel(100, 100, 80, 120).level, "intermediate");  // 3.00
  assert.equal(estimateLevel(100, 150, 100, 199).level, "intermediate"); // 4.49
  assert.equal(estimateLevel(100, 150, 100, 200).level, "advanced");     // 4.50
  assert.equal(estimateLevel(80, 180, 120, 179).level, "advanced");      // 5.99
  assert.equal(estimateLevel(80, 180, 120, 180).level, "elite");         // 6.00
  assert.equal(estimateLevel(180, 315, 225, 405).ratio, 5.25, "pounds work too");
  assert.equal(estimateLevel(0, 1, 1, 1), null); assert.equal(estimateLevel("", 1, 1, 1), null); assert.equal(estimateLevel(80, -1, 1, 1), null);
});

test("near my level is the same level or one step either side", () => {
  assert.ok(isNear("beginner", "intermediate")); assert.ok(isNear("advanced", "advanced"));
  assert.ok(!isNear("beginner", "advanced")); assert.ok(!isNear("elite", "intermediate")); assert.ok(!isNear("elite", null));
});

test("session checks", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const ok = { level: "elite", gym: "  Forge  Barbell ", date: "2026-12-06", start_min: 1080, focus: "Olympic lifts", partners_wanted: 3, note: "", tz: "America/Los_Angeles" };
  const r = checkSession(ok, now);
  assert.ok(r.ok); assert.equal(r.value.gym, "Forge Barbell"); assert.equal(r.value.starts_at, "2026-12-07T02:00:00.000Z");
  for (const [patch, field] of [[{ level: "pro" }, "level"], [{ gym: "x" }, "gym"], [{ gym: "y".repeat(61) }, "gym"], [{ date: "12/06" }, "date"],
    [{ start_min: 1083 }, "time"], [{ focus: "Cardio" }, "focus"], [{ partners_wanted: 0 }, "partners"], [{ partners_wanted: 5 }, "partners"],
    [{ note: "n".repeat(161) }, "note"], [{ date: "2026-12-04" }, "time"], [{ date: "2027-03-01" }, "date"]]) {
    assert.equal(checkSession({ ...ok, ...patch }, now).field, field, JSON.stringify(patch));
  }
  assert.equal(checkSession({ ...ok, tz: "Not/AZone" }, now).value.tz, "UTC");
});

test("contact details stay off the board", () => {
  assert.equal(contactIn("Iron Works, 1234 Main St"), "");
  assert.equal(contactIn("Heavy triple at 315, 3x5 after"), "");
  for (const t of ["call 818-555-0134", "me@mail.com", "see www.gym.com", "gymbros.io", "dm @lift_bro", "https://x.co/a"]) assert.ok(contactIn(t), t);
});

test("scan#51 contactIn: lifting notation is not contact", () => {
  for (const t of ["5x5 @100kg", "3x5 @140", "@rpe8 on the top set", "Sets @80% then @rpe9.5", "top single @102.5kg", "135 185 225 275", "45 135 225 315 405",
    "5 135 185 225 275", "102.5 112.5 122.5 132.5", "2026-12-14", "2026-12-14 - 2026-12-21", "Iron Works, 1234 Main St", "Legs 6:30-7:45",
    "Bench @ Forge. Felt strong", "see you at the gym", "Squat 315 2020 PR", "Done.Great day", "5x5x5 @bw",
    "135-185-225-275", "warmup 60-80-100-120kg", "reps 10-10-10-10-10-10", "5x5 (100 102.5 105) kg", "(135 185 225) x5", "60 80 100 120 140",
    "Squats 100.05 102.5 105 107.5", "5/3/1 week 2", "snap the hips at lockout", "snap down and through", "ig story was fire", "Join us at 6"]) assert.equal(contactIn(t), "", t);
});

test("scan#62 contactIn: bypasses are caught", () => {
  const cases = {
    "txt7145550134": "7145550134", "714 555 0134": "714 555 0134", "(714) 555-0134": "(714) 555-0134", "call 818-555-0134": "818-555-0134", "555-0134": "555-0134",
    "+44 20 7946 0958": "+44 20 7946 0958", "71​4555​0134": "7145550134", "７１４５５５０１３４": "7145550134", "٧١٤٥٥٥٠١٣٤": "7145550134",
    "yo (@mayalifts)": "@mayalifts", "maya at gmail dot com": "maya at gmail dot com", "maya (at) gmail (dot) com": "maya (at) gmail (dot) com",
    "m​aya@gm​ail.com": "maya@gmail.com", "maya＠gmail．com": "maya@gmail.com", "linktr.ee/maya": "linktr.ee/maya", "maya.lifts.fit": "maya.lifts.fit",
    "ig: maya.lifts": "ig: maya.lifts", "snapchat mayalifts": "snapchat mayalifts",
    "insta maya_lifts_22": "insta maya_lifts_22", "add me on insta maya.lifts": "insta maya.lifts", "snap mayalifts": "snap mayalifts", "ig mayalifts": "ig mayalifts",
    "maya@gmail": "maya@gmail", "youtu.be/abc": "youtu.be/abc", "mayalifts.us": "mayalifts.us", "06 12 34 56 78": "06 12 34 56 78", "714 555 01 34": "714 555 01 34",
    "714–555–0134": "714–555–0134", "714/555/0134": "714/555/0134", "714_555_0134": "714_555_0134",
  };
  for (const [t, hit] of Object.entries(cases)) assert.equal(contactIn(t), hit, t);
});

test("GC-L11 checkName", () => {
  assert.deepEqual(checkName("Maya L."), { ok: true, value: "Maya L." });
  assert.ok(checkName("Iggy Lopez").ok, "whole words only");
  assert.ok(checkName("Sam Snapp").ok);
  for (const [n, hit] of [["txt7145550134", "7145550134"], ["maya@x.com", "maya@x.com"], ["snapchat mayalifts", "snapchat mayalifts"], ["dm me maya", "dm me"], ["Maya IG", "IG"], ["Maya onlyfans", "onlyfans"], ["Maya 06 12 34 56 78", "06 12 34 56 78"]])
    assert.equal(checkName(n).reason, `Take out "${hit}". Your name is shown to other members.`, n);
  assert.equal(checkName("​​").reason, "Add your name.", "invisible characters are not a name");
  assert.ok(needsName(DEFAULT_NAME) && needsName("") && needsName(null) && !needsName("Maya L."));
  assert.match(NAME_FIRST, /^Add your name first\./);
});

test("GC-L8 checkComment contact option", () => {
  assert.equal(checkComment("text me 714 555 0134", 280, { contact: true }).reason, 'Take out "714 555 0134". Contact details stay out of comments.');
  assert.equal(checkComment("maya@gmail.com", 280, { contact: true }).ok, false);
  assert.equal(checkComment("5x5 @100kg, strong", 280, { contact: true }).ok, true);
  assert.equal(checkComment("text me 714 555 0134", 500).ok, true, "partner messages: unfiltered");
  assert.equal(checkComment("maya@gmail.com").ok, true, "off unless asked for");
});

test("timing labels", () => {
  const now = new Date("2026-12-05T20:00:00Z");
  assert.equal(whenLabel("2026-12-05", 1080, now, "UTC"), "Today 6:00 PM");
  assert.equal(whenLabel("2026-12-06", 450, now, "UTC"), "Tomorrow 7:30 AM");
  assert.equal(whenLabel("2026-12-12", 720, now, "UTC"), "Sat, Dec 12 · 12:00 PM");
  // daylight saving: 2:30 AM on the March change in Los Angeles doesn't exist, the hour after does
  assert.equal(instantIn("2027-03-14", 180, "America/Los_Angeles").toISOString(), "2027-03-14T10:00:00.000Z");
  assert.equal(instantIn("2026-07-01", 0, "America/New_York").toISOString(), "2026-07-01T04:00:00.000Z");
});

test("time zones: a session reads in the gym's own time, and names its zone for a viewer somewhere else", () => {
  const LA = "America/Los_Angeles", NY = "America/New_York", BER = "Europe/Berlin", AKL = "Pacific/Auckland";
  // viewer in New York just after midnight on Tuesday; at the Los Angeles gym it's still Monday 9:30 PM
  let now = new Date("2026-12-15T05:30:00Z");
  assert.equal(whenLabel("2026-12-14", 1320, now, LA, NY), "Today 10:00 PM PST", "today at the gym, though it's already tomorrow for the viewer");
  assert.equal(whenLabel("2026-12-15", 420, now, LA, NY), "Tomorrow 7:00 AM PST");
  assert.equal(whenLabel("2026-12-19", 600, now, LA, NY), "Sat, Dec 19 · 10:00 AM PST");
  assert.equal(whenLabel("2026-12-14", 1320, now, LA, LA), "Today 10:00 PM", "same zone: nothing extra");
  assert.equal(whenLabel("2024-12-14", 1320, new Date("2024-12-15T05:30:00Z"), LA, "America/Vancouver"), "Today 10:00 PM", "another zone on the same clock: nothing extra");
  assert.equal(whenLabel("2026-12-14", 1320, now, LA), "Today 10:00 PM", "no viewer zone (emails): the gym's time as it is");
  assert.equal(zoneTag("2026-12-14", 1320, LA, NY), "PST"); assert.equal(zoneTag("2026-07-01", 1080, LA, NY), "PDT", "daylight time in summer");
  assert.equal(zoneTag("2026-12-14", 1320, LA, LA), ""); assert.equal(zoneTag("2026-12-14", 1320, undefined, NY), "", "no zone on the session");
  // Phoenix stays on standard time: the same clock as Los Angeles in summer, an hour ahead in winter
  assert.equal(zoneTag("2024-07-01", 1080, "America/Phoenix", LA), ""); assert.equal(zoneTag("2024-12-14", 1080, "America/Phoenix", LA), "MST");
  // across midnight the other way: viewer in Berlin on Monday lunchtime, the Auckland gym is already on Tuesday
  now = new Date("2026-12-14T11:30:00Z");   // Berlin Mon 12:30 PM, Auckland Tue 00:30 AM
  assert.equal(whenLabel("2026-12-15", 420, now, AKL, BER), "Today 7:00 AM GMT+13");
  assert.equal(whenLabel("2026-12-16", 1080, now, AKL, BER), "Tomorrow 6:00 PM GMT+13");
  // and a viewer in Auckland (Tuesday) looking at a Berlin gym, where it's still Monday
  assert.equal(whenLabel("2026-12-14", 1080, now, BER, AKL), "Today 6:00 PM GMT+1");
  assert.equal(whenLabel("2026-12-15", 420, now, BER, AKL), "Tomorrow 7:00 AM GMT+1");
  assert.equal(ymdIn(now, AKL), "2026-12-15"); assert.equal(ymdIn(now, BER), "2026-12-14");
  assert.equal(minutesIn(now, BER), 12 * 60 + 30); assert.equal(minutesIn(now, AKL), 30); assert.equal(minutesIn(new Date("2026-12-15T05:30:00Z"), LA), 21 * 60 + 30);
  // a zone name this device doesn't know: the gym's day and time still print, with no zone to name
  assert.equal(whenLabel("2026-12-19", 600, now, "Mars/Olympus_Mons", NY), "Sat, Dec 19 · 10:00 AM");
  assert.equal(zoneTag("2026-12-19", 600, "Mars/Olympus_Mons", NY), ""); assert.match(ymdIn(now, "Mars/Olympus_Mons"), /^2026-12-1[45]$/);
  // "tomorrow" is the next calendar day, even when the clocks change overnight (a 23-hour and a 25-hour day)
  assert.equal(whenLabel("2027-03-14", 600, new Date("2027-03-14T07:30:00Z"), LA), "Tomorrow 10:00 AM", "11:30 PM the night before the clocks go forward");
  assert.equal(whenLabel("2027-03-15", 600, new Date("2027-03-14T07:30:00Z"), LA), "Mon, Mar 15 · 10:00 AM");
  assert.equal(whenLabel("2026-11-02", 600, new Date("2026-11-01T07:30:00Z"), LA), "Tomorrow 10:00 AM", "12:30 AM on the day the clocks go back");
});

test("demo: sample sessions sit at gym hours, always ahead of now, spread over the week", () => {
  const LA = "America/Los_Angeles";
  const at = (date, min, tz = LA) => instantIn(date, min, tz);
  const check = (now, tz, note) => {
    const rows = demoSessions(now, tz), today = ymdIn(now, tz), nowMin = minutesIn(now, tz);
    assert.equal(rows.length, 7, note); assert.equal(new Set(rows.map((r) => r.id)).size, 7, note);
    // one board session per host, as a real member can have (scan #22, KNOWN #17); Maya's at least 210 minutes out (SPEC 6.2 #5)
    assert.equal(new Set(rows.map((r) => r.host)).size, 7, `${note}: a host with two open sessions`);
    const maya = rows.find((r) => r.host === "h1");
    assert.ok(Date.parse(maya.starts_at) - now.getTime() >= MAYA_LEAD * 6e4, `${note}: Maya's session is under ${MAYA_LEAD} minutes away`);
    for (const r of rows) {
      assert.ok(r.start_min >= DEMO_HOURS.open && r.start_min <= DEMO_HOURS.close, `${note}: ${r.id} at ${r.start_min} is outside gym hours`);
      assert.equal(r.starts_at, instantIn(r.date, r.start_min, tz).toISOString(), note);
      assert.ok(Date.parse(r.starts_at) >= now.getTime() + DEMO_HOURS.lead * 6e4, `${note}: ${r.id} ${r.date} ${r.start_min} isn't far enough ahead`);
      const dow = new Date(r.date + "T12:00:00Z").getUTCDay(), weekend = dow === 0 || dow === 6;
      const morning = r.start_min < 12 * 60;
      if (weekend && morning) assert.ok(r.start_min >= 9 * 60 && r.start_min <= 11 * 60 + 30, `${note}: ${r.id} weekend mornings are late mornings`);
      else if (morning) assert.ok(r.start_min >= 6 * 60 && r.start_min <= 9 * 60, `${note}: ${r.id} weekday mornings are 6 to 9`);
      else assert.ok(r.start_min >= 17 * 60 && r.start_min <= 20 * 60, `${note}: ${r.id} evenings are 5 to 8`);
    }
    const todays = rows.filter((r) => r.date === today);
    if (nowMin + MAYA_LEAD <= 20 * 60) assert.ok(todays.length >= 1, `${note}: nothing today though today still has a slot`);
    else if (nowMin + DEMO_HOURS.lead > 20 * 60) assert.equal(todays.length, 0, note);
    assert.ok(new Set(rows.map((r) => r.date)).size >= 4, `${note}: bunched up on ${[...new Set(rows.map((r) => r.date))]}`);
    assert.ok(Math.min(...rows.map((r) => Date.parse(r.starts_at))) - now.getTime() < 24 * 36e5, `${note}: nothing in the next 24 hours`);
    const byHostDay = rows.map((r) => r.host + r.date); assert.equal(new Set(byHostDay).size, rows.length, `${note}: one host twice on a day`);
    const td = rows.filter((r) => r.focus === TEST_DAY); assert.equal(td.length, 1, note);
    assert.ok([0, 6].includes(new Date(td[0].date + "T12:00:00Z").getUTCDay()) && td[0].start_min >= 9 * 60 && td[0].start_min <= 11 * 60 + 30, `${note}: the Test Day is a weekend late morning`);
    return rows;
  };
  // Tuesday 15 Dec 2026 in Los Angeles: just after midnight, lunchtime, late evening
  const night = check(at("2026-12-15", 30), LA, "00:30");
  const mins = (rows, date) => rows.filter((r) => r.date === date).map((r) => r.start_min).sort((a, b) => a - b);
  assert.deepEqual(mins(night, "2026-12-15"), [7 * 60, 18 * 60], "00:30: a morning and an evening session today");
  const noon = check(at("2026-12-15", 13 * 60), LA, "13:00");
  assert.deepEqual(mins(noon, "2026-12-15"), [18 * 60]);
  assert.equal(noon.find((r) => r.id === "s2").date, "2026-12-16", "13:00: this morning has gone, so the morning session is tomorrow");
  const late = check(at("2026-12-15", 23 * 60 + 30), LA, "23:30");
  assert.ok(late.every((r) => r.date > "2026-12-15") && late.some((r) => r.date === "2026-12-16"), "23:30: it all starts tomorrow");
  // Maya's evening slots run out one by one, 210 minutes ahead at least, then she's tomorrow at 6 PM
  assert.deepEqual(mins(check(at("2026-12-15", 14 * 60 + 45), LA, "14:45"), "2026-12-15"), [18 * 60 + 30]);
  assert.deepEqual(mins(check(at("2026-12-15", 16 * 60 + 30), LA, "16:30"), "2026-12-15"), [20 * 60]);
  const after = check(at("2026-12-15", 16 * 60 + 31), LA, "16:31");
  assert.deepEqual([after.find((r) => r.id === "s1").date, after.find((r) => r.id === "s1").start_min], ["2026-12-16", 18 * 60], "16:31: tomorrow at 6 PM");
  // every day of the week (weekends shift mornings later), every hour, a few zones, and the nights the clocks change
  for (const tz of [LA, "America/New_York", "Europe/Berlin", "Pacific/Auckland", "Asia/Kolkata", "UTC"]) {
    for (const date of ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2027-03-13", "2027-03-14", "2026-10-31", "2026-11-01"]) {
      for (let m = 0; m < 1440; m += 25) check(at(date, m, tz), tz, `${tz} ${date} ${m}`);
    }
  }
  // the same answer for the same moment: nothing random, nothing read from the real clock
  assert.deepEqual(demoSessions(at("2026-12-15", 30), LA), night);
});

test("demo: past Test Days started at gym hours, recently enough to record, confirm and review", () => {
  const LA = "America/Los_Angeles";
  for (const date of ["2026-12-14", "2026-12-15", "2026-12-19", "2026-12-20", "2027-03-15"]) {
    for (const m of [30, 13 * 60, 23 * 60 + 30]) {
      const now = instantIn(date, m, LA), past = demoPastTestDays(now, LA);
      assert.deepEqual(past.map((p) => p.id), ["td-host", "td-went"]);
      for (const p of past) {
        const t = Date.parse(p.starts_at);
        assert.equal(p.starts_at, instantIn(p.date, p.start_min, LA).toISOString());
        assert.ok(t < now.getTime(), `${date} ${m}: ${p.id} hasn't started`);
        assert.ok(reviewOpen(p.starts_at, now), `${date} ${m}: ${p.id} can't be reviewed`);
        assert.ok(now.getTime() - t < 7 * 864e5, `${date} ${m}: ${p.id} is too old to record results`);
        assert.ok(p.start_min >= DEMO_HOURS.open && p.start_min <= DEMO_HOURS.close);
        const dow = new Date(p.date + "T12:00:00Z").getUTCDay();
        assert.equal(p.start_min, dow === 0 || dow === 6 ? 10 * 60 : 18 * 60, "weekend late morning, or a weekday evening");
      }
    }
  }
});

test("demo: a store seeded by an older version keeps working, minus the 2 AM sample", () => {
  const LA = "America/Los_Angeles", now = instantIn("2026-12-15", 30, LA);
  const s = (id, date, min, extra = {}) => ({ id, sample: true, date, start_min: min, tz: LA, starts_at: instantIn(date, min, LA).toISOString(), gym: "Iron Works, Main St", partners: [{ id: "me" }], ...extra });
  const old = [s("s1", "2026-12-15", 120), s("s2", "2026-12-16", 7 * 60), s("s5", "2026-12-18", 12 * 60 + 15), s("m1", "2026-12-15", 4 * 60, { sample: false }), s("s3", "2026-12-14", 22 * 60)];
  const out = retimeOddSamples(old, now, LA);
  assert.deepEqual([out[0].date, out[0].start_min, out[0].starts_at], ["2026-12-15", 18 * 60, instantIn("2026-12-15", 18 * 60, LA).toISOString()], "the 2 AM sample moves to its evening slot");
  assert.deepEqual(out[0].partners, [{ id: "me" }], "and keeps who joined");
  assert.deepEqual(out.slice(1), old.slice(1), "sensible samples, a member's own 4 AM session and past sessions stay as they were");
  assert.deepEqual(retimeOddSamples(out, now, LA), out, "nothing left to do the second time");
});

test("names, filters, counts", () => {
  assert.equal(shortName("maya lopez"), "maya L."); assert.equal(shortName("Cher"), "Cher"); assert.equal(shortName(""), "Member");
  assert.ok(!checkName("  ").ok); assert.equal(checkName(" Sam  O. ").value, "Sam O.");
  const s = { level: "advanced", gym: "Forge", focus: "Pull", host: { name: "Dev P." }, partners: [1], partners_wanted: 1, starts_at: "2099-01-01T00:00:00Z" };
  assert.ok(matches(s, "all", "", null)); assert.ok(matches(s, "near", "", "elite")); assert.ok(!matches(s, "near", "", "beginner"));
  assert.ok(matches(s, "advanced", "dev", null)); assert.ok(matches(s, "all", "pull", null)); assert.ok(!matches(s, "beginner", "", null));
  // several filters at once: any picked level, plus who can join
  assert.ok(matches(s, { levels: ["intermediate", "advanced"], sex: "" }, "", null));
  assert.ok(!matches(s, { levels: ["beginner", "elite"], sex: "" }, "", null));
  assert.ok(matches(s, { levels: [], sex: "" }, "", null), "no levels picked = all levels");
  assert.ok(!matches(s, { levels: ["advanced"], sex: "women" }, "", null));
  assert.ok(matches({ ...s, open_to: "women" }, { levels: ["advanced"], sex: "women" }, "forge", null));
  assert.deepEqual(nearLevels("intermediate"), ["beginner", "intermediate", "advanced"]);
  assert.equal(openCounts([s, { ...s, partners: [] }]).advanced, 1, "full sessions aren't open");
  assert.equal(upcoming([{ starts_at: "2000-01-01T00:00:00Z" }, s]).length, 1, "past sessions hidden");
});

test("workouts: checking, estimated max, records, stats and weekly totals", () => {
  const now = new Date("2026-12-05T15:00:00Z"), opt = { tz: "UTC", now };
  const ok = checkWorkout({ done_on: "2026-12-05", lifts: [{ ex: "squat", sets: [{ reps: 5, kg: 100 }, { reps: "", kg: "" }].slice(0, 1) }], cardio: [{ ex: "run", km: 5, sec: 1500 }] }, opt);
  assert.equal(ok.ok, true); assert.equal(ok.value.kind, "mixed"); assert.equal(ok.value.title, "Lift + run"); assert.equal(ok.value.duration_min, 25); assert.equal(ok.value.visibility, "connections");
  assert.match(checkWorkout({ done_on: "2026-12-06", cardio: [{ ex: "run", km: 5, sec: 1500 }] }, opt).reason, /hasn't happened/);
  assert.match(checkWorkout({ done_on: "2026-12-05", lifts: [{ ex: "squat", sets: [{ reps: 5, kg: 0 }] }] }, opt).reason, /add the weight/);
  assert.equal(checkWorkout({ done_on: "2026-12-05", lifts: [{ ex: "pullup", sets: [{ reps: 8, kg: 0 }] }] }, opt).ok, true, "bodyweight moves need no weight");
  assert.match(checkWorkout({ done_on: "2026-12-05", cardio: [{ ex: "run", km: 10, sec: 600 }] }, opt).reason, /world record/);
  assert.match(checkWorkout({ done_on: "2026-12-05", visibility: "everyone", notes: "dm me @lifter", cardio: [{ ex: "walk", km: 2, sec: 1500 }] }, opt).reason, /Contact/);
  assert.equal(checkWorkout({ done_on: "2026-12-05", visibility: "only_me", notes: "dm me @lifter", cardio: [{ ex: "walk", km: 2, sec: 1500 }] }, opt).ok, true, "private notes can hold anything");
  assert.equal(e1rm(100, 1), 100); assert.equal(e1rm(100, 5), 116.7); assert.equal(e1rm(100, 15), null);
  const w = (d, kg, reps = 5) => ({ done_on: d, lifts: [{ ex: "bench", sets: [{ reps, kg }] }], cardio: [] });
  assert.equal(summarize(w("2026-12-01", 100)).volume, 500);
  assert.deepEqual(findPRs(w("2026-12-02", 100), []), []);
  assert.deepEqual(findPRs(w("2026-12-02", 105), [w("2026-12-01", 100)]).map((p) => [p.ex, p.value]), [["bench", 122.5]]);
  assert.deepEqual(findPRs(w("2026-12-02", 95), [w("2026-12-01", 100)]), []);
  const runs = (km, sec) => ({ done_on: "2026-12-03", lifts: [], cardio: [{ ex: "run", km, sec }] });
  assert.deepEqual(findPRs(runs(6, 1800), [runs(5, 1600)]).map((p) => p.type).sort(), ["distance", "pace"]);
  assert.deepEqual(statsFrom(w("2026-12-02", 100), { bench: 120 }), {}, "only improvements");
  assert.deepEqual(statsFrom(w("2026-12-02", 100), { bench: 110 }), { bench: 116.7 });
  assert.deepEqual(statsFrom(runs(5, 1500), { mile: 600, cardio: 20 }), { mile: 483, cardio: 25 });
  assert.equal(weekStart("2026-12-05"), "2026-11-30"); assert.equal(weekStart("2026-11-30"), "2026-11-30");
  const log = [w("2026-12-01", 100), w("2026-11-24", 100), w("2026-11-17", 100), w("2026-11-03", 100)];
  assert.equal(streak(log, "2026-12-05"), 3);
  assert.equal(streak(log.slice(1), "2026-12-05"), 2, "this week isn't over, so last week's streak still stands");
  const wk = weeks(log, "2026-12-05", 4); assert.deepEqual(wk.map((x) => x.count), [0, 1, 1, 1]); assert.equal(wk[3].volume, 500);
  assert.equal(parseDuration("25:30"), 1530); assert.equal(parseDuration("1:02:03"), 3723); assert.equal(parseDuration("45"), 2700); assert.equal(parseDuration("5:75"), null);
  assert.equal(fmtDuration(3723), "1:02:03"); assert.equal(fmtDuration(1530), "25:30");
  assert.equal(challengeProgress(log, "2026-12-05").find((c) => c.id === "workouts12").value, 1);
  assert.equal(boardScore([w("2026-12-01", 100)], "volume_bw", 80), 6); assert.equal(boardScore([w("2026-12-01", 100)], "volume_bw", 0), 0);
  assert.deepEqual(liftSeries([w("2026-12-01", 100), w("2026-12-01", 110, 1)], "bench"), [{ done_on: "2026-12-01", value: 116.7 }], "one point per day, the best");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("feed pages: the page size is capped, and a cursor is only ever a timestamp and an id", () => {
  assert.ok(FEED.page >= 5 && FEED.page <= FEED.max && FEED.max <= 50, "a page holds at least one screen of cards, and the cap stays small");
  assert.equal(feedLimit(7), 7); assert.equal(feedLimit("12"), 12); assert.equal(feedLimit(7.9), 7);
  assert.equal(feedLimit(FEED.max + 1), FEED.max); assert.equal(feedLimit(1e9), FEED.max, "never more than the cap");
  for (const junk of [undefined, null, "", "lots", 0, -5, NaN, {}, [], Infinity]) assert.equal(feedLimit(junk), junk === Infinity ? FEED.max : FEED.page, `limit ${String(junk)}`);
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  for (const at of ["2026-12-14T18:03:09.123Z", "2026-12-14T18:03:09Z", "2026-12-14T18:03:09.123456+00:00", "2026-12-14T10:03:09.5-08:00"]) assert.deepEqual(feedCursor({ at, id }), { at, id }, at);
  assert.deepEqual(feedCursor({ at: "2026-12-14T18:03:09.123Z", id: "mw1765740000000", extra: 1 }), { at: "2026-12-14T18:03:09.123Z", id: "mw1765740000000" }, "a demo id, and nothing but the two fields");
  // it goes into a database filter as text, so nothing that could end the value or start another condition gets through
  for (const bad of [null, undefined, "", "2026-12-14T18:03:09Z", [], {}, { at: "2026-12-14T18:03:09Z" }, { id }, { at: 1765740000000, id }, { at: "yesterday", id }, { at: "2026-12-14", id }, { at: "2026-12-14 18:03:09Z", id },
    { at: '2026-12-14T18:03:09Z",lifter_id.neq.x', id }, { at: "2026-12-14T18:03:09Z", id: "x),or(visibility.eq.only_me" }, { at: "2026-12-14T18:03:09Z", id: 'a"b' }, { at: "2026-12-14T18:03:09Z", id: "" }, { at: "2026-12-14T18:03:09Z", id: 7 }, { at: "2026-12-14T18:03:09Z", id: "x".repeat(65) }])
    assert.equal(feedCursor(bad), null, JSON.stringify(bad));
});

// js/online.js reads the page's config through js/api.js; a bare window is enough for its pure rules
globalThis.window ??= {};
const { minsLeft, personLine, presenceNote } = await import("../js/online.js");

test("LK1b presence lines: minutes left round up and stop at 0; a place shows only when the server sent one; the short phone form", () => {
  const now = Date.parse("2026-12-14T18:00:00Z"), min = 60000, at = (m) => new Date(now + m * min).toISOString();
  assert.equal(minsLeft(at(45), now), 45); assert.equal(minsLeft(at(44.2), now), 45); assert.equal(minsLeft(at(0.01), now), 1);
  assert.equal(minsLeft(at(0), now), 0); assert.equal(minsLeft(null, now), 0);
  assert.equal(personLine({ status: "spot", gym: "Iron Works", until: at(30) }, now), "Needs a spotter · Iron Works · 30 min left");
  assert.equal(personLine({ status: "spot", gym: "", until: at(30) }, now), "Needs a spotter · 30 min left");
  assert.equal(personLine({ status: "gym", gym: "Iron Works", until: at(30) }, now), "At Iron Works");
  assert.equal(personLine({ status: "gym", gym: "", until: at(30) }, now), "At the gym");
  assert.equal(personLine({ status: "online", gym: "", until: null }, now), "Online");
  // the phone form (one line in a 76px column): the countdown first, the place without its city
  assert.equal(personLine({ status: "spot", gym: "Iron Works · Anaheim", until: at(32) }, now, true), "Spotter · 32m");
  assert.equal(personLine({ status: "spot", gym: "Iron Works", until: at(0) }, now, true), "Spotter");
  assert.equal(personLine({ status: "gym", gym: "Iron Works · Anaheim", until: at(30) }, now, true), "At Iron Works");
  assert.equal(personLine({ status: "gym", gym: "", until: at(30) }, now, true), "At the gym");
  assert.equal(personLine({ status: "online", gym: "", until: null }, now, true), "Online");
});

test("LK1b presence note (SPEC 5.7): counts for a visitor, hidden until picked, a failed poll says so, never a false claim", () => {
  const counts = { online: 2, gym: 1, spot: 1 };
  assert.equal(presenceNote({ signedIn: false, live: true, me: null, counts }), "4 online · 1 at the gym · 1 needs a spotter. Sign in to see who.");
  assert.equal(presenceNote({ signedIn: false, live: false, me: null, counts }), "4 sample members on · 1 at the gym · 1 needs a spotter. Sign in to see who.");
  assert.equal(presenceNote({ signedIn: false, live: true, me: null, counts: { online: 0, gym: 0, spot: 0 } }), "Nobody's on right now.");
  assert.equal(presenceNote({ signedIn: true, live: true, me: { status: "hidden", picked: false }, people: [], counts }), "You're hidden until you pick a status below.");
  assert.equal(presenceNote({ signedIn: true, live: false, me: { status: "online", picked: true }, people: [{}], counts }), "Demo: these are sample people. Only you can see your status.");
  assert.equal(presenceNote({ signedIn: true, live: true, me: { status: "online", picked: true }, people: [], counts, failed: true }), "Can't reach the server. This may be out of date.");
  for (const live of [true, false]) for (const ins of [true, false]) {
    assert.doesNotMatch(presenceNote({ signedIn: ins, live, me: ins ? { status: "online", picked: true } : null, people: [], counts }), /(members|people|others|everyone)[^.]*can see you/i);
  }
});

// The demo backend in js/api.js, run here with a stand-in browser (localStorage, location): the same rules as the server.
{
  const mem = new Map();
  globalThis.window = { SPOTME_CONFIG: {} };
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  globalThis.location = { hash: "", origin: "http://localhost", pathname: "/" };
  const { api, signIn } = await import("../js/api.js");
  await signIn("jane.doe1987@gmail.com", "");
  const { me, sessions } = await api.board();
  test("GC-L12 demo blank name is Member", () => {
    assert.equal(me.name, "Member"); assert.ok(!JSON.stringify(me).includes("jane"), "no part of the email");
  });
  const open = sessions.find((s) => !s.mine && s.partners.length < s.partners_wanted && s.open_to === "everyone");
  let refused = ""; try { await api.join(open.id); } catch (e) { refused = e.reason; }
  let named = ""; try { await api.saveProfile({ name: "Jane 714 555 0134" }); } catch (e) { named = e.reason; }
  await api.saveProfile({ name: "Jane Doe" });
  const joined = await api.join(open.id);
  const first = await api.pulse({});
  const shown = await api.pulse({ set: "online" });
  let noGym = ""; try { await api.pulse({ set: "gym" }); } catch (e) { noGym = e.reason; }
  test("LK1b (demo) pulse: hidden until picked; Online shows me; At the gym with no gym asks which; samples are labelled", () => {
    assert.equal(first.me.status, "hidden"); assert.equal(first.me.picked, false);
    assert.equal(shown.me.status, "online"); assert.equal(shown.me.picked, true);
    assert.equal(noGym, PRESENCE_GYM);
    assert.ok(shown.people.length >= 1 && shown.people.every((p) => p.sample === true), "every demo person is a sample");
    assert.ok(Number.isFinite(Date.parse(shown.now)));
  });
  test("GC-S34 (demo) join refused until named; the name rule matches the server", () => {
    assert.equal(refused, NAME_FIRST);
    assert.equal(named, 'Take out "714 555 0134". Your name is shown to other members.');
    assert.ok(["requested", "locked"].includes(joined.session.my), "the join went through (a request, or in at once)");
  });
}

test("GC-G23 GC-S1 checkSession with a place from placeFrom: no text rules on a listed label (a house number isn't a phone), and the id, key and pin ride along", () => {
  const ix = makeIndex(gymsData), place = placeFrom({ gym_id: "g00sf" }, ix);
  assert.ok(place.ok);
  const day = ymdIn(new Date(Date.now() + 2 * 864e5), "UTC");
  const r = checkSession({ level: "beginner", gym: "ignored, text 714 555 0134", date: day, start_min: 600, focus: "Legs", partners_wanted: 1, tz: "UTC" }, new Date(), place.value);
  assert.ok(r.ok, r.reason);
  assert.equal(r.value.gym, "Exercise Fitness 365 · Bellflower"); assert.equal(r.value.gym_id, "g00sf"); assert.equal(r.value.gym_key, "id:g00sf");
  assert.equal(typeof r.value.lat, "number");
  const noPlace = checkSession({ level: "beginner", gym: "text me 714 555 0134", date: day, start_min: 600, focus: "Legs", partners_wanted: 1, tz: "UTC" });
  assert.equal(noPlace.ok, false, "without a place, the gym text is still checked");
});

test("GC-7 sample gyms: say so, aren't in the directory, aren't real ids, and every sample session and Test Day is at one", () => {
  const ix = makeIndex(gymsData);
  for (const g of SAMPLE_GYMS) {
    assert.match(g.label, /^Sample /); assert.match(g.id, /^s\d{4}$/);
    assert.ok(!ix.all.has(g.id), "not a listed id");
    assert.equal(placeFrom({ gym_id: g.id, gym: "x y" }, ix).value.gym_id, null, "the server's id rule ignores an s id");
  }
  const now = new Date("2026-12-14T20:07:00Z"), labels = SAMPLE_GYMS.map((g) => g.label);
  for (const s of [...demoSessions(now, "America/Los_Angeles"), ...demoPastTestDays(now, "America/Los_Angeles")]) {
    assert.ok(labels.includes(s.gym), s.gym); assert.equal(s.gym_key, "id:" + s.gym_id);
  }
  for (const [old, id] of Object.entries(OLD_SAMPLE_GYMS)) assert.ok(SAMPLE_GYMS.some((g) => g.id === id), old);
});

test("LS7.1#1 every lift_rule(p_rules, 'key', n) default in schema.sql equals lockRules()[key]", () => {
  const sql = readFileSync(new URL("../server/schema.sql", import.meta.url), "utf8");
  const found = [...sql.matchAll(/lift_rule\(p_rules, '([a-z_]+)', (\d+)\)/g)];
  assert.ok(found.length >= 35, "the presence and lock-in defaults are there");
  const r = lockRules();
  for (const [, key, n] of found) assert.equal(r[key], Number(n), key);
  const keys = new Set(found.map((f) => f[1]));
  for (const k of ["span", "close", "instant", "late_cancel", "grace", "late_from", "late_max", "checkin_before", "checkin_after", "max_pending",
    "max_my_pending", "ask_lead", "ask_days", "ask_ttl_h", "ask_close", "ask_max", "ask_cool_d", "new_h", "new_max", "not_again_d", "ask_strangers"]) {
    assert.ok(keys.has(k), `schema.sql reads ${k}`);
  }
  // the cancel reasons and the lift_partners_shape check list the same six
  const shape = sql.match(/cancel_reason in \(([^)]+)\)/)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(shape, CANCEL_REASONS.map((c) => c.id));
  // lift_drop stores only a listed reason: its list is the same six too (js/lockin.js reads CANCEL_REASONS itself)
  const drop = sql.match(/p_reason in \(([^)]+)\)/)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(drop, CANCEL_REASONS.map((c) => c.id), "lift_drop's reason list");
});

const T0 = Date.parse("2027-04-01T17:00:00Z"), atMin = (m) => new Date(T0 + m * 60000).toISOString();
const sess = (extra = {}) => ({ starts_at: atMin(0), instant: false, partners_wanted: 2, ...extra });

test("LS7.1#2 isInstant: a Test Day; a session 119 min after posting; one 120 min after", () => {
  assert.equal(isInstant("Test day", atMin(3 * 1440), atMin(0)), true);
  assert.equal(isInstant("Legs", atMin(119), atMin(0)), true);
  assert.equal(isInstant("Legs", atMin(120), atMin(0)), false);
  assert.equal(minsToStart(atMin(0), T0 - 90 * 60000), 90);
});

test("LS7.1#3 requestOpen at T-61, T-60, T-59: true, false, false; requestExpired false, true, true; an instant session never expires", () => {
  const s = sess(), row = { status: "requested" };
  assert.equal(requestCloses(s.starts_at), T0 - 60 * 60000);
  assert.deepEqual([-61, -60, -59].map((m) => requestOpen(s, T0 + m * 60000)), [true, false, false]);
  assert.deepEqual([-61, -60, -59].map((m) => requestExpired(row, s, T0 + m * 60000)), [false, true, true]);
  const inst = sess({ instant: true });
  assert.equal(requestExpired(row, inst, T0 - 1000), false); assert.equal(requestOpen(inst, T0 - 1000), true); assert.equal(requestOpen(inst, T0), false);
  assert.equal(requestExpired({ status: "locked" }, s, T0), false);
});

test("LS7.1#4 partnerState: none, requested, locked, declined, out; a request past the close is out with partnerWhy timeout", () => {
  const s = sess(), early = T0 - 3 * 3600e3;
  assert.deepEqual([null, { status: "requested" }, { status: "locked" }, { status: "declined", end_code: "declined" }, { status: "expired", end_code: "filled" }]
    .map((r) => partnerState(r, s, early)), ["none", "requested", "locked", "declined", "out"]);
  assert.equal(partnerState({ status: "cancelled", end_code: "withdrawn" }, s, early), "out");
  assert.equal(partnerState({ status: "requested" }, s, T0 - 30 * 60000), "out");
  assert.equal(partnerWhy({ status: "requested", end_code: null }, s, T0 - 30 * 60000), "timeout");
  assert.equal(partnerWhy({ status: "expired", end_code: "filled" }, s, early), "filled");
  assert.equal(partnerWhy({ status: "requested", end_code: null }, s, early), null);
});

test("LS7.1#5 canAskAgain: declined, ended by the host, late: no; withdrawn, filled: yes", () => {
  assert.deepEqual([
    { status: "declined", ended_by: "host", end_code: "declined" }, { status: "cancelled", ended_by: "host", end_code: "removed" },
    { status: "cancelled", ended_by: "partner", end_code: "cant_make_it", late_cancel: true }, { status: "cancelled", ended_by: "partner", end_code: "withdrawn" },
    { status: "expired", ended_by: "system", end_code: "filled" },
  ].map(canAskAgain), [false, false, false, true, true]);
  assert.equal(canAskAgain(null), true);
});

test("LS7.1#6 isLateCancel: T-121; T-119 locked 6 min ago; T-119 locked 4 min ago; T+1 → false, true, false, false", () => {
  const lockedAgo = (now, m) => new Date(now - m * 60000).toISOString();
  const at = (m) => T0 + m * 60000;
  assert.equal(isLateCancel(atMin(0), lockedAgo(at(-121), 60), at(-121)), false);
  assert.equal(isLateCancel(atMin(0), lockedAgo(at(-119), 6), at(-119)), true);
  assert.equal(isLateCancel(atMin(0), lockedAgo(at(-119), 4), at(-119)), false);
  assert.equal(isLateCancel(atMin(0), lockedAgo(at(1), 300), at(1)), false);
});

test("LS7.1#7 clashes: starts 89, 90 and -89 min apart → true, false, true; canMove and canLock mirror lift_edit and lift_lock", () => {
  assert.equal(clashes(atMin(0), atMin(89)), true); assert.equal(clashes(atMin(0), atMin(90)), false); assert.equal(clashes(atMin(0), atMin(-89)), true);
  assert.equal(LOCK.sessionMin, 90);
  assert.equal(canMove(0), true); assert.equal(canMove(1), false);
  const s = sess(), req = { status: "requested" }, early = T0 - 3 * 3600e3;
  assert.deepEqual(canLock(req, s, 0, early), { ok: true });
  assert.deepEqual(canLock(req, s, 2, early), { ok: false, reason: "full" });
  assert.deepEqual(canLock(req, s, 0, T0 - 30 * 60000), { ok: false, reason: "expired" });
  assert.deepEqual(canLock({ status: "declined" }, s, 0, early), { ok: false, reason: "expired" });
  assert.deepEqual(canLock(req, s, 0, T0), { ok: false, reason: "started" });
});

test("LS7.1#8 canCheckIn: T-31 early, T-30 open, T+30 open, T+31 closed; checkinWindow is T-30 to T+30", () => {
  const at = (m) => T0 + m * 60000;
  assert.deepEqual([-31, -30, 30, 31].map((m) => canCheckIn(atMin(0), at(m))), ["early", "open", "open", "closed"]);
  assert.deepEqual(checkinWindow(atMin(0)), { opens: at(-30), closes: at(30) });
});

test("LS7.1#9 canRunLate: T-121 early, T-60 open, checked in here, 3 sent enough, T+31 closed", () => {
  const at = (m) => T0 + m * 60000;
  assert.equal(canRunLate(atMin(0), false, 0, at(-121)), "early");
  assert.equal(canRunLate(atMin(0), false, 0, at(-60)), "open");
  assert.equal(canRunLate(atMin(0), true, 0, at(-10)), "here");
  assert.equal(canRunLate(atMin(0), false, 3, at(-10)), "enough");
  assert.equal(canRunLate(atMin(0), false, 2, at(-10)), "open");
  assert.equal(canRunLate(atMin(0), false, 0, at(31)), "closed");
});

test("LS7.1#10 lockPhase: ahead, soon, checkin, here, both, and over wins after T+30 even when both are here", () => {
  const at = (m) => T0 + m * 60000, p = (m, me = false, all = false) => lockPhase({ starts_at: atMin(0), me_here: me, all_here: all }, at(m));
  assert.equal(p(-121), "ahead");
  assert.equal(p(-120), "soon"); assert.equal(p(-31), "soon");
  assert.equal(p(-30), "checkin"); assert.equal(p(10), "checkin"); assert.equal(p(30, false, true), "checkin", "the others here, me not");
  assert.equal(p(-20, true), "here"); assert.equal(p(-200, true), "here", "a check-in row at any time reads here");
  assert.equal(p(-20, true, true), "both"); assert.equal(p(30, true, true), "both");
  assert.equal(p(31, true, true), "over"); assert.equal(p(31), "over");
});

test("LS7.1#11 reviewReady: both here at T; one here at T+29; exactly T+30; T+30 min 1 s; T+15 days", () => {
  const at = (m) => T0 + m * 60000;
  assert.equal(reviewReady(atMin(0), true, at(0)), true);
  assert.equal(reviewReady(atMin(0), true, at(-1)), false, "not before the start");
  assert.equal(reviewReady(atMin(0), false, at(29)), false);
  assert.equal(reviewReady(atMin(0), false, at(30)), false);
  assert.equal(reviewReady(atMin(0), false, T0 + 30 * 60000 + 1000), true);
  assert.equal(reviewReady(atMin(0), true, at(15 * 1440)), false);
});

test("LS5.1 nowItem and todoOf: an open check-in I haven't done first, then the first request; nothing else counts", () => {
  const at = (m) => T0 + m * 60000;
  const lockedAt = (m, me_here = false, people = [{ id: "d", name: "Dev P." }]) => ({ session: { id: "s" + m, focus: "Bench", starts_at: atMin(m) }, me_here, people });
  const req = { type: "request", session: { id: "r1", focus: "Legs", starts_at: atMin(600) }, from: { id: "sam", name: "Sam O." } };
  assert.deepEqual(nowItem({ locked: [lockedAt(12)], answer: [req] }, at(0)), { type: "checkin", id: "s12", focus: "Bench", with: "Dev P.", starts_at: atMin(12) });
  assert.equal(todoOf({ locked: [lockedAt(12)], answer: [req] }, at(0)), 2);
  assert.deepEqual(nowItem({ locked: [lockedAt(12, true)], answer: [req] }, at(0)), { type: "answer", id: "r1", focus: "Legs", with: "Sam O." });
  assert.equal(todoOf({ locked: [lockedAt(12, true), lockedAt(45)], answer: [req] }, at(0)), 1, "done, and not open yet");
  assert.equal(nowItem({ locked: [lockedAt(5, false, [{ name: "Maya L." }, { name: "Rhea K." }])] }, at(0)).with, "Maya L. +1");
  assert.equal(nowItem({ locked: [lockedAt(45)], answer: [] }, at(0)), null);
  assert.equal(nowItem(null), null); assert.equal(todoOf(null), 0);
});

test("LS3.4 noticesFor checkin and late: everyone else committed, once per person (here) and once per note (late); never the actor", () => {
  const s = { id: "s1", host_id: "a", focus: "Legs", gym: "Iron Works", date: "2027-01-05", start_min: 1080, tz: "UTC" };
  const ctx = { me: "b", session: s, names: { a: "Ana R.", b: "Ben P.", c: "Cal M." }, others: ["a", "c", "b"], at: T0 };
  const here = noticesFor("checkin", { code: "ok", again: false, here: 1, need: 3 }, ctx);
  assert.deepEqual(here.map((n) => [n.to, n.kind, n.ref]), [["a", "here", "s1:b"], ["c", "here", "s1:b"]]);
  assert.equal(noticeLine(here[0]), "Ben P. is here.");
  assert.deepEqual(noticesFor("checkin", { code: "ok", again: true }, ctx), [], "again tells nobody");
  const late = noticesFor("late", { code: "ok", minutes: 10, sent: 2 }, ctx);
  assert.deepEqual(late.map((n) => [n.to, n.kind, n.ref, n.facts.minutes]), [["a", "late", "s1:b:2", 10], ["c", "late", "s1:b:2", 10]]);
  assert.equal(noticeLine(late[0]), "Ben P. is running 10 min late.");
  assert.deepEqual(noticesFor("late", { code: "enough" }, ctx), []);
  assert.equal(NOTICE_KINDS.here, "never"); assert.equal(NOTICE_KINDS.late, "now");
});

test("LS7.1#13 countdown: 2 d 4 h, 3 h 5 min, 12 min, 20 s, -8 min", () => {
  const before = (m) => T0 - m * 60000;
  assert.equal(countdown(atMin(0), before(2 * 1440 + 4 * 60)), "in 2 d 4 h");
  assert.equal(countdown(atMin(0), before(3 * 60 + 5)), "in 3 h 05 min");
  assert.equal(countdown(atMin(0), before(12)), "in 12 min");
  assert.equal(countdown(atMin(0), T0 - 20000), "now");
  assert.equal(countdown(atMin(0), T0 + 8 * 60000), "started 8 min ago");
});

test("LS7.1#12 GC-L10 placeVisible compares gym keys: a home gym held 7 days, my live gym, a connection, a partner; nothing else", () => {
  const now = Date.parse("2027-04-01T17:00:00Z"), days = (d) => new Date(now - d * 864e5).toISOString();
  const at = { gym: "Iron Works", gym_key: "tx:" + typedKey("Iron Works") };
  // LS7.1#12
  assert.equal(placeVisible({ home_gym_key: "tx:" + typedKey("iron  works"), home_gym_since: days(8) }, at, {}, now), true, "same home gym typed differently");
  assert.equal(placeVisible({ gym_key: at.gym_key }, at, {}, now), true, "my own live status there");
  assert.equal(placeVisible({}, at, { connected: true }, now), true, "a connection");
  assert.equal(placeVisible({}, at, { partner: true }, now), true, "a partner within 12 h");
  assert.equal(placeVisible({ home_gym_key: "tx:forge", home_gym_since: days(30), gym_key: "tx:forge" }, at, {}, now), false, "none of these");
  assert.equal(placeVisible({ gym_key: "" }, { gym: "", gym_key: "" }, { connected: true }, now), false, "a person with no place");
  // GC-L10
  const eos = { gym: "EoS Fitness · Anaheim", gym_key: "id:g00ip" };
  assert.equal(placeVisible({ gym_key: "id:g00ip" }, eos, {}, now), true, "same listed gym");
  assert.equal(placeVisible({ gym_key: "id:g00iq" }, eos, {}, now), false, "another branch of the chain");
  assert.equal(placeVisible({ gym_key: "tx:barbell annex" }, { gym: "Barbell Annex", gym_key: "tx:barbell annex" }, {}, now), true, "typed, same");
  assert.equal(placeVisible({ home_gym_key: "id:g00ip", home_gym_since: days(2) }, eos, {}, now), false, "home gym set 2 days ago");
  assert.equal(placeVisible({ home_gym_key: "id:g00ip", home_gym_since: days(8) }, eos, {}, now), true, "home gym set 8 days ago");
  assert.equal(placeVisible({ home_gym_key: "id:g00ip", home_gym_since: days(PRESENCE.homeHoldDays) }, eos, {}, now), true, "exactly 7 days");
  assert.equal(placeVisible({ home_gym_key: "id:g00ip", home_gym_since: null }, eos, {}, now), false, "no since: not held");
  assert.equal(placeVisible({ gym_key: "id:g00ip" }, eos, {}, now - 60000), true, "my live status set a minute ago");
  assert.equal(placeVisible({ gym_key: "" }, { gym: "x", gym_key: "" }, {}, now), false, "an empty key matches nothing");
});

test("LS7.1#14 the typed gym key: \"Gold's Gym, Venice\", \"golds gym venice\" and \"The Gold’s Gym Venice\" are one gym; Iron Works isn't", () => {
  const k = ["Gold's Gym, Venice", "golds gym venice", "The Gold’s Gym Venice"].map(typedKey);
  assert.equal(new Set(k).size, 1, k.join(" | "));
  assert.notEqual(typedKey("Iron Works"), k[0]);
});

test("LS7.1#22 presenceState: hidden beats a live spot; spot; spot over with gym left; a fresh heartbeat; a 151 s old one", () => {
  const now = Date.parse("2027-04-01T17:00:00Z"), t = (s) => new Date(now + s * 1000).toISOString();
  const states = [
    { hidden: true, spot_until: t(600), gym_until: t(600), seen_at: t(0), gym: "Iron Works" },
    { hidden: false, spot_until: t(600), gym_until: t(900), seen_at: t(-400), gym: "Iron Works" },
    { hidden: false, spot_until: t(-1), gym_until: t(900), seen_at: t(-400), gym: "Iron Works" },
    { hidden: false, spot_until: null, gym_until: null, seen_at: t(-10), gym: "Iron Works" },
    { hidden: false, spot_until: null, gym_until: null, seen_at: t(-151), gym: "Iron Works" },
  ].map((r) => presenceState(r, now));
  assert.deepEqual(states.map((s) => s.status), ["hidden", "spot", "gym", "online", "off"]);
  assert.equal(states[1].until, t(600)); assert.equal(states[3].gym, "", "Online shows no place"); assert.equal(presenceState(null, now).status, "off");
});

test("LS7.1#23 (validTz half) validTz: a real zone yes; \"\" and \"Mars/Base\" no", () => {
  assert.equal(validTz("America/Los_Angeles"), true);
  assert.equal(validTz(""), false); assert.equal(validTz("Mars/Base"), false); assert.equal(validTz(undefined), false); assert.equal(validTz(42), false);
});

test("LS4.6 checkPresence: the five sets or a heartbeat; a gym is optional, but 2 to 60 characters and no contact details when sent", () => {
  assert.deepEqual(checkPresence({}), { ok: true, value: { set: null, gym: "" } });
  for (const set of ["online", "gym", "spot", "hidden", "away"]) assert.equal(checkPresence({ set }).ok, true, set);
  assert.equal(checkPresence({ set: "dance" }).reason, "Pick a status.");
  assert.equal(checkPresence({ set: "gym", gym: "x" }).ok, false);
  assert.equal(checkPresence({ set: "gym", gym: "x".repeat(61) }).ok, false);
  assert.match(checkPresence({ set: "spot", gym: "Lot behind Iron Works text 714 555 0134" }).reason, /^Take out/);
  assert.deepEqual(checkPresence({ set: "spot", gym: "  Iron   Works " }).value, { set: "spot", gym: "Iron Works" });
  assert.equal(checkPresence({ set: "online", gym: "714 555 0134" }).value.gym, "", "a gym with Online is ignored");
});

/* ── notices (SPEC 4.8, slice LK2b) ── */
const NS = { id: "s1", host_id: "h", focus: "Legs", gym: "Iron Works", date: "2027-05-04", start_min: 1080, tz: "UTC", partners_wanted: 2 };
const NAMES = { h: "Maya L.", b: "Sam K.", c: "Dev R.", d: "Rhea P." };
const AT = new Date("2027-05-03T12:00:00Z");
const nctx = (o = {}) => ({ me: "b", session: NS, names: NAMES, levels: { b: "intermediate" }, at: AT, ...o });
test("LS7.1#26 noticesFor: the right person, kind and ref for every answer; closed[], cleared[] and told[] in one place; no email or contact in facts", () => {
  const sec = Math.floor(AT.getTime() / 1000);
  assert.deepEqual(noticesFor("join", { code: "ok", status: "requested", again: false, closed: [], cleared: [] }, nctx()).map((n) => [n.to, n.kind, n.ref]), [["h", "request_new", "s1:b"]]);
  assert.deepEqual(noticesFor("join", { code: "ok", status: "requested", again: true }, nctx()), [], "again tells nobody");
  assert.deepEqual(noticesFor("join", { code: "full" }, nctx()), []);
  const inst = noticesFor("join", { code: "ok", status: "locked", again: false, closed: ["c", "d"], cleared: [] }, nctx({ locked: 2 }));
  assert.deepEqual(inst.map((n) => [n.to, n.kind, n.facts.why ?? null]), [["h", "joined", null], ["c", "request_closed", "filled"], ["d", "request_closed", "filled"]]);
  const req = "2027-05-02T09:00:00.000Z", rsec = Math.floor(Date.parse(req) / 1000);
  assert.deepEqual(noticesFor("lock", { code: "ok", again: false, closed: [], cleared: [] }, nctx({ me: "h", target: "b", requested_at: req })).map((n) => [n.to, n.kind, n.ref, n.actor_id]), [["b", "locked", `s1:b:${rsec}`, "h"]]);
  assert.deepEqual(noticesFor("decline", { code: "ok", was: "requested", now: "declined" }, nctx({ me: "h", target: "b", requested_at: req })).map((n) => [n.kind, n.ref]), [["declined", `s1:b:${rsec}`]]);
  assert.deepEqual(noticesFor("cancel", { code: "ok", was: "requested", now: "cancelled" }, nctx()), [], "a withdrawn request tells nobody");
  const out = noticesFor("cancel", { code: "ok", was: "locked", now: "cancelled", private: true, emptied: true, host_id: "h" }, nctx({ reason: "work" }));
  assert.deepEqual(out.map((n) => [n.to, n.kind, n.ref, n.facts.private, n.facts.emptied, n.facts.reason]), [["h", "partner_out", `s1:b:${sec}`, true, true, "work"]]);
  assert.equal(noticeLine(out[0], 0, AT), "Sam K. can't make it · Work came up. That session is off.");
  assert.equal(noticesFor("cancel", { code: "ok", was: "locked", host_id: "h" }, nctx({ reason: "phone me" }))[0].facts.reason, null, "only a listed reason");
  assert.deepEqual(noticesFor("remove", { code: "ok", was: "locked" }, nctx({ me: "h", target: "b" })).map((n) => [n.to, n.kind, n.facts.why]), [["b", "session_off", "removed"]]);
  const off = noticesFor("call_off", { code: "ok", again: false, told: [{ lifter_id: "b", was_locked: true }, { lifter_id: "c", was_locked: false }] }, nctx({ me: "h" }));
  assert.deepEqual(off.map((n) => [n.to, n.kind, n.ref]), [["b", "session_off", "s1"], ["c", "request_closed", `s1:c:${sec}:session_off`]]);
  assert.deepEqual(noticesFor("edit", { code: "ok", moved: true, why: "moved", closed: ["c"] }, nctx({ me: "h" })).map((n) => [n.to, n.facts.why]), [["c", "moved"]]);
  const other = { ...NS, id: "s2", host_id: "b" };
  const cl = noticesFor("lock", { code: "ok", closed: [], cleared: [{ kind: "request", session_id: "s3", lifter_id: "b", host_id: "d" }, { kind: "session", session_id: "s2", host_id: "b", told: ["c"] },
    { kind: "ask", ask_id: "k1", from_id: "b", to_id: "d", busy_id: "b" }] }, nctx({ me: "h", target: "b", with: "Maya L.", sessions: { s2: other, s3: { ...NS, id: "s3", host_id: "d" } } }));
  assert.deepEqual(cl.map((n) => [n.to, n.kind, n.facts.why ?? null]), [["b", "locked", null], ["b", "request_closed", "busy"], ["b", "cleared", null], ["c", "request_closed", "session_off"], ["d", "ask_closed", "closed"], ["b", "ask_closed", "busy"]]);
  assert.ok(cl.every((n) => !noticeLine(n, 0, AT).includes("booked")), "never says booked");
  const sw = noticesFor("sweep", { code: "ok", requests: [{ session_id: "s1", lifter_id: "c", host_id: "h" }], asks: [{ id: "k2", from_id: "b", to_id: "d" }] }, nctx({ sessions: { s1: NS } }));
  assert.deepEqual(sw.map((n) => [n.to, n.kind, n.facts.why]), [["c", "request_closed", "timeout"], ["b", "ask_closed", "expired"]]);
  const all = [inst, out, off, cl, sw].flat();
  for (const n of all) for (const v of Object.values(n.facts)) assert.ok(!String(v).includes("@") && !contactIn(String(v ?? "")), `${n.kind}: ${v}`);
});

test("LK3 noticesFor(release): the people in a released member's sessions are told with that member's name; a waiting request tells its host nothing; only an asker hears an ask closed; the moderator's take-down reads as off, not called off", () => {
  const sec = Math.floor(AT.getTime() / 1000);
  const hosted = { ...NS, id: "s2", host_id: "b" }, theirs = { ...NS, id: "s1", host_id: "h" }, priv = { ...NS, id: "s4", host_id: "d", visibility: "private" }, waited = { ...NS, id: "s5", host_id: "c" };
  const r = [{ kind: "session", session_id: "s2", told: [{ lifter_id: "c", was_locked: true }, { lifter_id: "d", was_locked: false }] },
    { kind: "partner", session_id: "s1", host_id: "h", was_locked: true }, { kind: "partner", session_id: "s4", host_id: "d", was_locked: true },
    { kind: "partner", session_id: "s5", host_id: "c", was_locked: false }, { kind: "ask", ask_id: "k1", other_id: "h", other_asked: true },
    { kind: "ask", ask_id: "k2", other_id: "c", other_asked: false }];
  const out = noticesFor("release", r, { me: "b", names: NAMES, at: AT, sessions: { s1: theirs, s2: hosted, s4: priv, s5: waited } });
  assert.deepEqual(out.map((n) => [n.to, n.kind, n.ref, n.actor_id]), [["c", "session_off", "s2", "b"], ["d", "request_closed", `s2:d:${sec}:session_off`, "b"],
    ["h", "partner_out", `s1:b:${sec}`, "b"], ["d", "partner_out", `s4:b:${sec}`, "b"], ["h", "ask_closed", "k1", "b"]]);
  assert.match(noticeLine(out[0], 0, AT), /^Legs with Sam K\. · .* is off\.$/);
  assert.equal(noticeLine(out[2], 0, AT), "Sam K. can't make it. The spot is open again.");
  assert.equal(noticeLine(out[3], 0, AT), "Sam K. can't make it. That session is off.");
  assert.equal(noticeLine(out[4], 0, AT), "Your ask to Sam K. closed.");
  assert.deepEqual(noticesFor("release", [], { me: "b" }), []);
  const down = noticesFor("call_off", { code: "ok", again: false, told: [{ lifter_id: "b", was_locked: true }] }, nctx({ me: null, why: "taken_down" }));
  assert.deepEqual(down.map((n) => [n.to, n.kind, n.facts.why]), [["b", "session_off", "taken_down"]]);
  assert.match(noticeLine(down[0], 2, AT), /^Legs with Maya L\. · .* is off\. 2 more near your level\.$/);
  assert.equal(noticeEmail(down[0], AT).policy, "now");
});

test("LS7.1#27 noticeLine and noticeEmail: a line for every listed kind, \"\" for the unlisted ones; never-emailed kinds are never", () => {
  const f = { name: "Maya L.", focus: "Legs", gym: "Iron Works", date: "2027-05-04", start_min: 1080, tz: "UTC", minutes: 10, with: "Dev R." };
  for (const kind of Object.keys(NOTICE_KINDS)) {
    const line = noticeLine({ kind, facts: { ...f, why: "timeout" } }, 0, AT);
    if (NOTICE_UNLISTED.includes(kind)) assert.equal(line, "", kind); else assert.ok(line.length > 5, kind);
    const mail = noticeEmail({ kind, facts: f }, AT);
    if (NOTICE_KINDS[kind] === "never") assert.equal(mail.policy, "never", kind); else assert.ok(mail.subject && mail.line, kind);
  }
  assert.equal(noticeLine({ kind: "locked", facts: f }, 0, AT), "Maya L. locked you in · Legs · Tomorrow 6:00 PM.");
  assert.equal(noticeLine({ kind: "declined", facts: f }, 4, AT), "Maya L. went with someone else this time. 4 more near your level.");
  assert.equal(noticeLine({ kind: "declined", facts: f }, 0, AT), "Maya L. went with someone else this time.");
  for (const [why, line] of [["timeout", "Maya L. didn't answer in time for Tomorrow 6:00 PM."], ["filled", "That spot went to someone else."], ["moved", "Maya L. moved the session to Tomorrow 6:00 PM. Ask again if that works."],
    ["session_off", "Maya L. called off Tomorrow 6:00 PM."], ["busy", "Closed: you're locked in with Dev R. at that time."], ["account", ""]]) {
    assert.equal(noticeLine({ kind: "request_closed", facts: { ...f, why } }, 0, AT), line, why);
  }
  assert.equal(noticeLine({ kind: "session_off", facts: { ...f, why: "removed" } }, 0, AT), "You're no longer in Maya L.'s session · Tomorrow 6:00 PM.");
  assert.equal(noticeEmail({ kind: "request_new", facts: { ...f, level: "advanced" } }, AT).subject, "Maya L. wants to join your Legs session");
  assert.equal(noticeEmail({ kind: "partner_out", facts: f }, AT).policy, "now");
});

test("LS7.1#28 inboxBadge: nothing; a dot for news; the count; 9+", () => {
  assert.deepEqual(inboxBadge({ todo: 0, news: 0 }), { text: "", dot: false, label: "" });
  assert.deepEqual(inboxBadge({ todo: 0, news: 2 }), { text: "", dot: true, label: "New in Sessions" });
  assert.deepEqual(inboxBadge({ todo: 3, news: 1 }), { text: "3", dot: false, label: "3 things need your answer" });
  assert.equal(inboxBadge({ todo: 12 }).text, "9+"); assert.equal(inboxBadge({ todo: 1 }).label, "1 thing needs your answer");
  assert.deepEqual(inboxBadge(null), { text: "", dot: false, label: "" });
});

test("LS7.1#29 primaryOf: an open check-in, else the first answer, else the first review, else post", () => {
  const T = "2027-05-03T12:20:00.000Z";
  const locked = [{ session: { id: "s1", starts_at: T }, me_here: false }];
  const answer = [{ type: "request", session: { id: "s2" } }];
  const reviews = [{ session: { id: "s3" } }];
  assert.deepEqual(primaryOf({ locked, answer }, reviews, AT), { type: "checkin", id: "s1" });
  assert.deepEqual(primaryOf({ locked: [{ ...locked[0], me_here: true }], answer }, reviews, AT), { type: "answer", id: "s2" }, "checked in already");
  assert.deepEqual(primaryOf({ locked: [{ session: { id: "s1", starts_at: "2027-05-03T13:00:00Z" }, me_here: false }], answer }, reviews, AT), { type: "answer", id: "s2" }, "check-in not open yet");
  assert.deepEqual(primaryOf({ answer: [{ type: "ask", ask: { id: "k1" } }] }, [], AT), { type: "answer", id: "k1" });
  assert.deepEqual(primaryOf({}, reviews, AT), { type: "review", id: "s3" });
  assert.deepEqual(primaryOf({}, [], AT), { type: "post", id: null });
});

/* ── session chat (GYMS_CONNECT_SPEC 6 and 8, slice G6) ── */
const C0 = "2027-05-03T18:00:00.000Z", cAt = (m) => new Date(Date.parse(C0) + m * 60000);
const cLive = { session: { id: "s1", starts_at: C0 }, live: true };
test("GC-L1 partners: chatState is partner, can type, no wait or cap", () => {
  const st = chatState({ partner: true, session: null, me: "a", other: "b", msgs: Array.from({ length: 40 }, () => ({ sender_id: "a" })), now: cAt(0) });
  assert.deepEqual(st, { mode: "partner", can_type: true, wait: false, full: false, closes_at: null });
});
test("GC-L2 host and locked partner: open at T+179, closed at T+181, closed when the lock ended or either blocked", () => {
  const open = chatState({ session: cLive, me: "a", other: "b", now: cAt(179) });
  assert.equal(open.mode, "session"); assert.equal(open.closes_at, cAt(180).toISOString());
  assert.equal(chatState({ session: cLive, me: "a", other: "b", now: cAt(181) }).mode, "closed");
  assert.equal(chatState({ session: { ...cLive, live: false }, me: "a", other: "b", now: cAt(10) }).mode, "closed", "lock ended");
  assert.equal(chatState({ session: cLive, blocked: true, me: "a", other: "b", now: cAt(10) }).mode, "closed", "blocked");
  assert.equal(chatState({ partner: true, blocked: true, me: "a", other: "b" }).mode, "closed", "a block closes a partner thread too");
  assert.equal(chatState({ session: null, me: "a", other: "b" }).mode, "closed", "strangers");
  // chatSession: the live one; one partner of a host and another partner of the same host share none; a removed one is closed
  const sessions = [{ id: "s1", host_id: "h", status: "open", hidden_at: null, starts_at: C0 }, { id: "s0", host_id: "h", status: "open", hidden_at: null, starts_at: cAt(-60 * 24 * 40).toISOString() }];
  const rows = [{ session_id: "s1", lifter_id: "p", status: "locked", locked_at: C0 }, { session_id: "s1", lifter_id: "q", status: "locked", locked_at: C0 }, { session_id: "s0", lifter_id: "p", status: "locked", locked_at: C0 }];
  assert.deepEqual(chatSession(sessions, rows, "h", "p", cAt(-30)), { session: sessions[0], live: true });
  assert.equal(chatSession(sessions, rows, "p", "q", cAt(-30)), null, "two partners of one host have no chat");
  assert.equal(chatSession(sessions, [{ ...rows[0], status: "cancelled" }], "h", "p", cAt(-30)).live, false, "a lock that ended: readable, closed");
  assert.equal(chatSession(sessions, [{ ...rows[0], status: "requested", locked_at: null }], "h", "p", cAt(-30)), null, "a request never locked has no chat");
  assert.equal(chatSession(sessions, rows.slice(2), "h", "p", cAt(0)), null, "40 days ago: past the 30 days it stays readable");
});
test("G6 review: chatsAfterCard keeps a session chat in Sessions from T+30 (the card is gone) to T+3 h, host and locked partner only", () => {
  const ss = [{ id: "s1", host_id: "h", status: "open", hidden_at: null, starts_at: C0 }];
  const rows = [{ session_id: "s1", lifter_id: "p", status: "locked", locked_at: C0 }, { session_id: "s1", lifter_id: "q", status: "cancelled", locked_at: C0 }];
  assert.deepEqual(chatsAfterCard(ss, rows, "h", cAt(30)), [], "T+30: the Locked in card still carries Message");
  assert.deepEqual(chatsAfterCard(ss, rows, "h", cAt(31)).map((c) => [c.session.id, c.other]), [["s1", "p"]], "the host: the locked partner, not the one who left");
  assert.deepEqual(chatsAfterCard(ss, rows, "p", cAt(179)).map((c) => c.other), ["h"], "the partner: the host");
  assert.deepEqual(chatsAfterCard(ss, rows, "q", cAt(60)), [], "a lock that ended has no open chat");
  assert.deepEqual(chatsAfterCard(ss, rows, "h", cAt(180)), [], "T+3 h: closed");
  assert.deepEqual(chatsAfterCard([{ ...ss[0], status: "cancelled" }], rows, "h", cAt(60)), [], "called off");
  assert.deepEqual(chatsAfterCard([{ ...ss[0], hidden_at: C0 }], rows, "h", cAt(60)), [], "taken down");
  // agrees with chatState: every pair it lists is an open session chat at that moment
  for (const m of [31, 90, 179]) for (const c of chatsAfterCard(ss, rows, "h", cAt(m)))
    assert.equal(chatState({ session: chatSession(ss, rows, "h", c.other, cAt(m)), me: "h", other: c.other, now: cAt(m) }).mode, "session");
});
test("GC-L3 a fresh session chat: quick replies only until the other sends one, then typing opens", () => {
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: [], now: cAt(-60) }).can_type, false);
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: [{ sender_id: "a" }], now: cAt(-60) }).can_type, false, "my own chip doesn't open it");
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: [{ sender_id: "b" }], now: cAt(-60) }).can_type, true);
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: [{ from: "b" }], now: cAt(-60) }).can_type, true, "the demo's rows read the same");
});
test("GC-L4 three of mine since their last is wait; thirty of mine in the chat is full", () => {
  const mine = (k) => Array.from({ length: k }, () => ({ sender_id: "a" }));
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: mine(2), now: cAt(0) }).wait, false);
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: mine(3), now: cAt(0) }).wait, true);
  assert.equal(chatState({ session: cLive, me: "a", other: "b", msgs: [...mine(3), { sender_id: "b" }], now: cAt(0) }).wait, false, "their answer resets the run");
  const thirty = []; for (let i = 0; i < 30; i++) thirty.push({ sender_id: "a" }, { sender_id: "b" });
  const st = chatState({ session: cLive, me: "a", other: "b", msgs: thirty, now: cAt(0) });
  assert.deepEqual([st.full, st.wait], [true, false]);
  assert.deepEqual([CHAT.runMax, CHAT.perChat, CHAT.sessionMax, CHAT.partnerMax, CHAT.sessionAfterMin, CHAT.readDays], [3, 30, 200, 500, 180, 30]);
});
test("GC-L5 each QUICK id has its sentence; an unknown id has none", () => {
  assert.deepEqual(Object.keys(QUICK), ["on_way", "here_where", "front_desk", "squat_racks", "see_you", "thanks"]);
  for (const [id, text] of Object.entries(QUICK)) { assert.equal(quickText(id), text); assert.match(id, /^[a-z_]{2,24}$/, "fits lift_messages_quick_check"); }
  assert.equal(QUICK.see_you, "Sounds good. See you there.");
  for (const bad of ["nope", "", null, undefined, 3, "toString", "__proto__"]) assert.equal(quickText(bad), undefined, String(bad));
});
test("G6 notices: a message is one msg line (name: first 60 characters, never emailed); a block tells only what it released, never a block", () => {
  const rows = noticesFor("send", { code: "ok" }, { me: "a", target: "b", first_id: "m1", text: "x".repeat(80), names: { a: "Ana R." }, at: new Date(C0) });
  assert.equal(rows.length, 1); assert.deepEqual([rows[0].to, rows[0].kind, rows[0].ref], ["b", "msg", "a:b:m1"]);
  assert.equal(noticeLine(rows[0]), `Ana R.: ${"x".repeat(59)}…`);
  assert.equal(noticeLine({ kind: "msg", facts: { name: "Ana R.", text: "On my way." } }), "Ana R.: On my way.");
  assert.equal(noticeEmail(rows[0]).policy, "never");
  const sessions = { s1: { id: "s1", host_id: "a", visibility: "board", focus: "Legs", date: "2027-05-03", start_min: 600, tz: "UTC" }, s2: { id: "s2", host_id: "b", visibility: "private", focus: "Push", date: "2027-05-04", start_min: 600, tz: "UTC" } };
  const r = { code: "ok", again: false, asks: ["k1", "k2"], released: [
    { session_id: "s1", host_id: "a", lifter_id: "b", was_locked: true }, { session_id: "s2", host_id: "b", lifter_id: "a", was_locked: true }, { session_id: "s1", host_id: "a", lifter_id: "b", was_locked: false }] };
  const out = noticesFor("block", r, { me: "a", other: "b", sessions, asks: [{ id: "k1", from_id: "a", to_id: "b" }, { id: "k2", from_id: "b", to_id: "a" }], names: { a: "Ana R." }, at: new Date(C0) });
  assert.deepEqual(out.map((n) => [n.to, n.kind, n.facts.why ?? null]), [["b", "session_off", "removed"], ["b", "partner_out", null], ["b", "ask_closed", "withdrawn"], ["b", "ask_closed", "closed"]]);
  assert.ok(out.every((n) => n.to === "b"), "the blocker is told nothing");
  assert.ok(out.every((n) => !/block/i.test(JSON.stringify(n)) && !/block/i.test(noticeLine(n))), "no word of a block");
  assert.equal(noticeLine(out[1]), "Ana R. can't make it. That session is off.");
  // the blocked member's lists drop a blocked actor's notices: these carry no actor, only the name in facts
  assert.ok(out.every((n) => n.actor_id === null && n.facts.name === "Ana R."), "no actor id, the name kept");
  assert.match(noticeLine(out[0]), /^You're no longer in Ana R\.'s session · /);
  assert.deepEqual(noticesFor("block", { ...r, again: true }, { me: "a", other: "b", sessions }), [], "again tells nobody");
});

/* ── reliability (LK5) ── */
test("LS7.1#24 commitOutcome: both here; me alone; Good with no check-in; no-show from a partner who checked in when I didn't; the same when I did; my late cancel; theirs; not over yet", () => {
  const T = "2027-05-03T18:00:00.000Z", after = new Date(Date.parse(T) + 31 * 60000), c = (o) => ({ starts_at: T, ended: null, here: false, other_here: false, said: [], partner_ids: ["b"], ...o });
  assert.equal(commitOutcome(c({ here: true, other_here: true }), after), "kept");
  assert.equal(commitOutcome(c({ here: true }), after), "unknown");
  assert.equal(commitOutcome(c({ said: ["good"] }), after), "kept");
  assert.equal(commitOutcome(c({ said: ["no_show"], other_here: true }), after), "no_show");
  assert.equal(commitOutcome(c({ said: ["no_show"], here: true, other_here: true }), after), "unknown");
  assert.equal(commitOutcome(c({ ended: { by_me: true, late: true } }), after), "late");
  assert.equal(commitOutcome(c({ ended: { by_me: false, late: true } }), after), "excused");
  assert.equal(commitOutcome(c({ ended: { by_me: true, late: false } }), after), "excused", "an early exit doesn't count");
  assert.equal(commitOutcome(c({ here: true, other_here: true }), new Date(Date.parse(T) + 30 * 60000)), "pending", "check-in is still open at T+30");
});

test("LS7.1#25 reliability and showsUp: 5 kept with 2 partners; 9 kept + 1 late; 8 kept + 2 against; 5 kept with 1 partner; 4 kept; only the newest 20 of 25 count; one from 200 days ago doesn't", () => {
  const now = new Date("2027-05-03T12:00:00.000Z");
  const at = (d) => new Date(now.getTime() - d * 864e5).toISOString();
  const kept = (d, p = d % 2 ? "b" : "c") => ({ starts_at: at(d), ended: null, here: true, other_here: true, said: [], partner_ids: [p] });
  const late = (d) => ({ starts_at: at(d), ended: { by_me: true, late: true }, said: [], partner_ids: ["b"] });
  const noShow = (d) => ({ starts_at: at(d), ended: null, here: false, other_here: true, said: ["no_show"], partner_ids: ["b"] });
  const days = (n, from = 1) => Array.from({ length: n }, (_, i) => i + from);
  const five = days(5).map((d) => kept(d));
  assert.deepEqual(reliability(five, now), { kept: 5, late: 0, no_show: 0, counted: 5, partners: 2 });
  assert.equal(showsUp(reliability(five, now)), true);
  assert.equal(showsUp(reliability([...days(9).map((d) => kept(d)), late(10)], now)), true, "9 of 10 is 90%");
  assert.equal(showsUp(reliability([...days(8).map((d) => kept(d)), late(9), noShow(10)], now)), false, "80%");
  assert.equal(showsUp(reliability(days(5).map((d) => kept(d, "b")), now)), false, "one partner only");
  assert.equal(showsUp(reliability(days(4).map((d) => kept(d)), now)), false, "4 kept");
  const r25 = reliability([...days(20).map((d) => kept(d)), ...days(5, 21).map(late)], now);
  assert.deepEqual([r25.kept, r25.late, r25.counted], [20, 0, 20], "the 5 older late ones fall outside the newest 20");
  const old = reliability([...days(4).map((d) => kept(d)), kept(200)], now);
  assert.equal(old.kept, 4, "200 days ago is outside 180");
  assert.equal(showsUp({ kept: 0, late: 0, no_show: 0, counted: 0, partners: 0 }), false);
  assert.deepEqual(RELY, { days: 180, window: 20, minKept: 5, minRate: 0.9, minPartners: 2 });
});

test("LK5 commitsOf: a partner's and a host's commitments from plain rows (late, removed, called off, no-show only from someone who checked in)", () => {
  const T = "2027-05-01T18:00:00.000Z", now = new Date("2027-05-03T12:00:00.000Z");
  const row = (sid, who, o = {}) => ({ session_id: sid, lifter_id: who, status: "locked", locked_at: T, ended_by: null, late_cancel: false, ...o });
  const data = {
    sessions: [{ id: "s1", host_id: "h", starts_at: T, status: "open" }, { id: "s2", host_id: "h", starts_at: T, status: "open" },
      { id: "s3", host_id: "h", starts_at: T, status: "cancelled", cancel_code: "host" }, { id: "s4", host_id: "x", starts_at: T, status: "open" },
      { id: "s5", host_id: "h", starts_at: T, status: "open" }],
    partners: [row("s1", "m"), row("s2", "m", { status: "cancelled", ended_by: "partner", late_cancel: true }), row("s3", "m", { status: "cancelled", ended_by: "host", late_cancel: true }),
      row("s4", "m"), row("s5", "q", { status: "requested", locked_at: null })],
    checkins: [{ session_id: "s1", lifter_id: "m" }, { session_id: "s1", lifter_id: "h" }, { session_id: "s4", lifter_id: "x" }],
    reviews: [{ session_id: "s4", reviewer_id: "x", subject_id: "m", outcome: "no_show" }, { session_id: "s1", reviewer_id: "z", subject_id: "m", outcome: "no_show" }],
  };
  const out = (id) => commitsOf(id, data).map((c) => commitOutcome(c, now));
  assert.deepEqual(out("m"), ["kept", "late", "excused", "no_show"], "kept; my late cancel; the host's late call-off; a no-show from a host who checked in");
  assert.deepEqual(out("h"), ["kept", "excused", "late"], "s5 never had anyone locked in: not a commitment; the partner's late exit excuses the host; the host's late call-off is theirs");
  assert.deepEqual(commitsOf("m", data)[0].said, [], "a no-show from someone who wasn't in the session is ignored");
  assert.deepEqual(commitsOf("nobody", data), []);
});

test("LK5 relyLine: the badge, 0 kept, 3 of 5, 5 or more kept without the badge (no number); the explainer", () => {
  assert.equal(relyLine({ shows_up: true, kept: 5 }), "You keep your sessions.");
  assert.equal(relyLine({ shows_up: false, kept: 0 }), "Lock in and check in to 5 sessions to earn the Shows up badge.");
  assert.equal(relyLine({}), "Lock in and check in to 5 sessions to earn the Shows up badge.");
  assert.equal(relyLine({ kept: 3 }), "3 of 5 sessions kept toward your Shows up badge.");
  assert.equal(relyLine({ kept: 5 }), "Keep locking in and checking in, with more than one partner, to earn the badge.");
  assert.ok(!/\d/.test(relyLine({ kept: 9 })), "no number once 5 are kept");
  assert.equal(SHOWS_UP_WHY, "Shows up: kept 5 or more locked-in sessions.");
});

/* ── LK6: Best matches and my training settings (SPEC 4.5, 4.6, 7.1 #15-#19; GYMS_CONNECT_SPEC Δ L10, test L9) ── */
test("LS7.1#15 timeBucket: Saturday any time; a weekday at 10:59, 11:00, 15:59, 16:00", () => {
  assert.equal(timeBucket("2026-12-19", 7 * 60), "weekends");   // a Saturday
  assert.equal(timeBucket("2026-12-20", 20 * 60), "weekends");  // a Sunday
  assert.deepEqual([659, 660, 959, 960].map((m) => timeBucket("2026-12-16", m)), ["mornings", "midday", "midday", "evenings"]);
  assert.deepEqual(USUAL_TIMES.map((t) => t.id), ["mornings", "midday", "evenings", "weekends"]);
});
const HOME = "id:g00py";
const meAll = { home_gym_key: HOME, usual_times: ["evenings"], level: "intermediate" };
const mrow = (o = {}) => ({ id: "s1", gym: "EoS Fitness · Santa Ana", gym_key: HOME, date: "2026-12-16", start_min: 18 * 60, level: "intermediate", host: { id: "h", shows_up: true },
  starts_at: "2026-12-17T02:00:00Z", spots_left: 1, can_again: true, my: null, mine: false, ...o });
test("LS7.1#16 matchScore: everything matches = 100; me with nothing = 0; no me = 0", () => {
  assert.equal(matchScore(meAll, mrow(), { connected: true }), 100);
  assert.equal(matchScore({}, mrow({ host: { shows_up: false } })), 0);
  assert.equal(matchScore(null, mrow()), 0);
  assert.equal(matchScore({ level: "beginner" }, mrow({ host: {} })), 10, "one level apart");
});
test("GC-L9 matchScore by keys: a listed home gym and a session at the same id +40; another branch of the chain +0; equal typed keys +40", () => {
  const base = { usual_times: [], level: null };
  assert.equal(matchScore({ ...base, home_gym_key: "id:g00py" }, mrow({ gym_key: "id:g00py", host: {} })), 40);
  assert.equal(matchScore({ ...base, home_gym_key: "id:g00py" }, mrow({ gym: "EoS Fitness · Anaheim", gym_key: "id:g00pb", host: {} })), 0, "two branches never match");
  assert.equal(matchScore({ ...base, home_gym_key: "tx:forge barbell" }, mrow({ gym: "Forge Barbell", gym_key: "tx:forge barbell", host: {} })), 40);
  assert.equal(matchScore({ ...base, home_gym_key: "" }, mrow({ gym_key: "", host: {} })), 0, "no key, no match");
});
test("LS7.1#17 matchReason: at most three parts, strongest first; one level up; nothing = \"\"", () => {
  assert.equal(matchReason(meAll, mrow(), { connected: true }), "Your gym · your usual time · your level");
  assert.equal(matchReason({ level: "beginner" }, mrow()), "One level up");
  assert.equal(matchReason({ level: "advanced" }, mrow()), "One level down");
  assert.equal(matchReason({ level: "beginner", usual_times: ["evenings"] }, mrow({ level: "advanced" })), "Your usual time");
  assert.equal(matchReason({}, mrow({ level: "elite" }), { connected: true }), "You're partners");
  assert.equal(matchReason({}, mrow()), "");
  assert.equal(matchReason(null, mrow()), "");
  assert.doesNotMatch(matchReason(meAll, mrow()), /shows up|reliab|habit/i, "never about the host");
});
test("LS7.1#18 byMatch: an open row before a full one whatever the score; ties go to the sooner, then the id", () => {
  const full = mrow({ id: "a", spots_left: 0, match: { score: 85 } }), open = mrow({ id: "b", match: { score: 20 } });
  assert.deepEqual([full, open].sort(byMatch).map((x) => x.id), ["b", "a"]);
  const late = mrow({ id: "c", starts_at: "2026-12-18T02:00:00Z", match: { score: 50 } }), early = mrow({ id: "d", match: { score: 50 } }), twin = mrow({ id: "e", match: { score: 50 } });
  assert.deepEqual([late, twin, early].sort(byMatch).map((x) => x.id), ["d", "e", "c"]);
  assert.deepEqual([mrow({ id: "x", match: { score: 10 } }), mrow({ id: "y", match: { score: 60 } })].sort(byMatch).map((x) => x.id), ["y", "x"]);
  assert.equal(joinable(mrow({ my: "requested" })), false); assert.equal(joinable(mrow({ my: "out" })), true);
  assert.equal(joinable(mrow({ mine: true })), false); assert.equal(joinable(mrow({ can_again: false })), false);
  assert.deepEqual([late, early].sort(bySoonest).map((x) => x.id), ["d", "c"]);
  // my own request or lock keeps its place by score (it never jumps away under the finger); a row closed to me sinks
  const asked = mrow({ id: "r", my: "requested", match: { score: 90 } }), shut = mrow({ id: "n", my: "declined", can_again: false, match: { score: 95 } });
  assert.deepEqual([shut, open, asked].sort(byMatch).map((x) => x.id), ["r", "b", "n"]);
});
test("LS7.1#19 checkPrefs: each field good and bad; only supplied keys come back", () => {
  assert.deepEqual(checkPrefs({}), { ok: true, value: {} });
  assert.deepEqual(checkPrefs({ usual_times: ["weekends", "mornings", "weekends"] }).value, { usual_times: ["mornings", "weekends"] }, "de-duplicated, in list order");
  assert.equal(checkPrefs({ usual_times: ["dawn"] }).reason, "Pick times from the list.");
  assert.equal(checkPrefs({ usual_times: "mornings" }).ok, false);
  assert.deepEqual(checkPrefs({ usual_times: [] }).value, { usual_times: [] }, "clearing is fine");
  assert.deepEqual(checkPrefs({ home_gym: "  Iron\u0007 Works " }).value, { home_gym: "Iron Works" });
  assert.equal(checkPrefs({ home_gym: "X" }).reason, "That gym name is too short.");
  assert.deepEqual(checkPrefs({ home_gym: "" }).value, { home_gym: "" });
  assert.match(checkPrefs({ home_gym: "Garage, call 714 555 0134" }).reason, /^Take out "714 555 0134"/);
  assert.deepEqual(checkPrefs({ tz: "America/Los_Angeles" }).value, { tz: "America/Los_Angeles" });
  assert.deepEqual(checkPrefs({ tz: "Mars/Base" }), { ok: true, value: {} }, "an unknown zone is dropped");
  assert.deepEqual(checkPrefs({ alerts_on: true }).value, { alerts_on: true }); assert.equal(checkPrefs({ alerts_on: "yes" }).ok, false);
  assert.deepEqual(checkPrefs({ quiet_start: 1320, quiet_end: 420 }).value, { quiet_start: 1320, quiet_end: 420 });
  assert.equal(checkPrefs({ quiet_end: 1440 }).reason, "Pick a time for quiet hours.");
  assert.deepEqual(ASKS_FROM.map((a) => a.id), ["everyone", "connections", "nobody"]);
  assert.deepEqual(ASKS_FROM.map((a) => a.name), ["Everyone", "Partners", "Nobody"], "C26: the label says Partners");
  assert.deepEqual(checkPrefs({ asks_from: "nobody" }).value, { asks_from: "nobody" }); assert.equal(checkPrefs({ asks_from: "friends" }).ok, false);
  assert.deepEqual(checkPrefs({ onboarded: true }).value, { onboarded: true }); assert.equal(checkPrefs({ onboarded: false }).ok, false, "the first run is never undone");
  assert.deepEqual(checkPrefs({ usual_times: undefined, asks_from: undefined }).value, {}, "undefined keys are not supplied");
});

test("LS7.1#20 checkAsk: a Test Day, a handle in the gym, 1 hour ahead and 15 days ahead are refused with their sentences; another time zone gives the right instant", () => {
  const now = new Date("2027-03-01T12:00:00Z");
  const base = { gym: "Iron Works", date: "2027-03-02", start_min: 600, tz: "UTC", focus: "Pull" };
  assert.ok(!ASK_FOCUS.includes(TEST_DAY) && ASK_FOCUS.includes("Pull"));
  assert.deepEqual(checkAsk({ ...base, focus: TEST_DAY }, now), { ok: false, reason: "Pick what you're training.", field: "focus" });
  assert.match(checkAsk({ ...base, gym: "Iron Works @benlifts" }, now).reason, /^Take out "@benlifts"/);
  assert.equal(checkAsk({ ...base, date: "2027-03-01", start_min: 13 * 60 }, now).reason, "Pick a time at least 2 hours from now.");
  assert.equal(checkAsk({ ...base, date: "2027-03-16" }, now).reason, "Pick a time in the next 14 days.");
  const la = checkAsk({ ...base, tz: "America/Los_Angeles", start_min: 7 * 60 }, now);
  assert.equal(la.value.starts_at, "2027-03-02T15:00:00.000Z", "7:00 AM in Los Angeles");
  assert.deepEqual(Object.keys(la.value).sort(), ["date", "focus", "gym", "gym_id", "gym_key", "start_min", "starts_at", "tz"]);
  const placed = checkAsk({ ...base, gym: "ignored" }, now, { gym: "EoS Fitness · Anaheim", gym_id: "g00ip", gym_key: "id:g00ip" });
  assert.deepEqual([placed.value.gym, placed.value.gym_id, placed.value.gym_key], ["EoS Fitness · Anaheim", "g00ip", "id:g00ip"], "placeFrom's gym wins");
  assert.equal(checkAsk({ ...base, start_min: 601 }, now).reason, "Pick a time.");
  assert.equal(checkAsk({ ...base, gym: "x" }, now).reason, "Pick a gym.");
});

test("LS7.1#21 askExpires: 10 days out → created + 48 h; 5 hours out → T - 60 min; askExpired flips at that instant", () => {
  const made = Date.parse("2027-03-01T12:00:00Z");
  assert.equal(askExpires(new Date(made + 10 * 864e5), made), made + ASK.ttlHours * 3600000);
  const T = made + 5 * 3600000;
  assert.equal(askExpires(new Date(T).toISOString(), new Date(made).toISOString()), T - ASK.closeMin * 60000);
  const a = { status: "pending", expires_at: new Date(T - 3600000).toISOString() };
  assert.equal(askExpired(a, T - 3600001), false); assert.equal(askExpired(a, T - 3600000), true);
  assert.equal(askExpired({ ...a, status: "accepted" }, T), false, "only a pending ask expires");
});

test("LS7.1#26 (LK7) noticesFor ask: ask_new to the person asked; a yes is ask_yes with the private session and its cleared lines; a no is ask_no; Another time says so; a withdraw is ask_closed", () => {
  const a = { id: "k1", from_id: "A", to_id: "B", gym: "Iron Works", date: "2027-03-02", start_min: 600, tz: "UTC", focus: "Pull", starts_at: "2027-03-02T10:00:00Z" };
  const names = { A: "Ana R.", B: "Ben P." };
  const n1 = noticesFor("ask", { code: "ok", id: "k1" }, { me: "A", ask: a, names, levels: { A: "intermediate" } });
  assert.deepEqual(n1.map((x) => [x.to, x.kind, x.ref]), [["B", "ask_new", "k1"]]);
  assert.equal(n1[0].facts.name, "Ana R."); assert.equal(n1[0].facts.focus, "Pull");
  assert.equal(noticeLine(n1[0]), "", "its card is the notice");
  const s = { id: "s9", host_id: "A", focus: "Pull", gym: "Iron Works", date: "2027-03-02", start_min: 600, tz: "UTC" };
  const yes = noticesFor("ask_answer", { code: "ok", status: "accepted", session_id: "s9", cleared: [{ kind: "ask", ask_id: "k2", from_id: "C", to_id: "B", busy_id: "B" }] }, { me: "B", ask: a, session: s, names });
  assert.deepEqual(yes.map((x) => [x.to, x.kind, x.session_id]), [["A", "ask_yes", "s9"], ["C", "ask_closed", null]]);
  assert.match(noticeLine(yes[0], 0, new Date("2027-03-01T12:00:00Z")), /^Ben P\. said yes\. You're locked in · /);
  const no = noticesFor("ask_answer", { code: "ok", status: "declined" }, { me: "B", ask: a, names });
  assert.equal(noticeLine(no[0]), "Ben P. can't do that one.");
  const other = noticesFor("ask_answer", { code: "ok", status: "declined" }, { me: "B", ask: a, names, code: "another_time", back: true });
  assert.equal(noticeLine(other[0]), "Ben P. can't do that time and asked you back.");
  assert.equal(noticeLine(noticesFor("ask_answer", { code: "ok", status: "declined" }, { me: "B", ask: a, names, code: "another_time" })[0]), "Ben P. can't do that time.");
  const back = noticesFor("ask_answer", { code: "ok", status: "withdrawn" }, { me: "A", ask: a, names });
  assert.deepEqual(back.map((x) => [x.to, x.kind]), [["B", "ask_closed"]]); assert.equal(noticeLine(back[0]), "Ana R. took back the ask.");
  assert.deepEqual(noticesFor("ask_answer", { code: "ok", status: "declined", again: true }, { me: "B", ask: a, names }), [], "again tells nobody");
  assert.equal(NOTICE_KINDS.ask_no, "never");
  const bar = nowItem({ answer: [{ type: "ask", ask: { id: "k1", focus: "Pull", with: { name: "Ana R." } } }] }, new Date());
  assert.deepEqual(bar, { type: "answer", id: "k1", focus: "Pull", with: "Ana R.", ask: true }, "the now-bar names an ask");
});


test("GC-L6 sharedSession: the newest session both committed to that has started; never a request, a called-off one or one with a no-show between us", () => {
  const NOW = new Date("2026-12-15T20:00:00Z"), ago = (h) => new Date(NOW.getTime() - h * 36e5).toISOString();
  const S = (id, host, h, extra = {}) => ({ id, host_id: host, status: "open", hidden_at: null, starts_at: ago(h), ...extra });
  const L = (sid, who, status = "locked") => ({ session_id: sid, lifter_id: who, status });
  // shared and started (A hosts, B locked) → that session
  assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "B")], [], "A", "B", NOW).id, "s1");
  // two partners of one host trained together too; the newer of two shared sessions wins
  assert.equal(sharedSession([S("s1", "H", 50), S("s2", "A", 5)], [L("s1", "A"), L("s1", "B"), L("s2", "B")], [], "A", "B", NOW).id, "s2");
  assert.equal(sharedSession([S("s1", "H", 50)], [L("s1", "A"), L("s1", "B")], [], "B", "A", NOW).id, "s1");
  // shared and not started
  assert.equal(sharedSession([S("s1", "A", -2)], [L("s1", "B")], [], "A", "B", NOW), null);
  // one of us only requested (or was declined, or backed out)
  for (const st of ["requested", "declined", "cancelled", "expired"]) assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "B", st)], [], "A", "B", NOW), null, st);
  // called off; hidden (the demo's flag too)
  assert.equal(sharedSession([S("s1", "A", 5, { status: "cancelled" })], [L("s1", "B")], [], "A", "B", NOW), null);
  assert.equal(sharedSession([S("s1", "A", 5, { hidden_at: ago(1) })], [L("s1", "B")], [], "A", "B", NOW), null);
  assert.equal(sharedSession([S("s1", "A", 5, { hidden: true })], [L("s1", "B")], [], "A", "B", NOW), null);
  // a no-show review between us, either way and in either shape; one about someone else doesn't count
  assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "B")], [{ session_id: "s1", reviewer_id: "B", subject_id: "A", outcome: "no_show" }], "A", "B", NOW), null);
  assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "B")], [{ session_id: "s1", from: "A", about: "B", outcome: "no_show" }], "A", "B", NOW), null);
  assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "B")], [{ session_id: "s1", reviewer_id: "A", subject_id: "C", outcome: "no_show" }, { session_id: "s1", reviewer_id: "A", subject_id: "B", outcome: "great" }], "A", "B", NOW).id, "s1");
  // a session with no host (a deleted account, C27) still counts for two partners; myself never
  assert.equal(sharedSession([S("s1", null, 5)], [L("s1", "A"), L("s1", "B")], [], "A", "B", NOW).id, "s1");
  assert.equal(sharedSession([S("s1", "A", 5)], [L("s1", "A")], [], "A", "A", NOW), null);
});

test("GC-L7 keepNext: insert, accept, again, again, answered, reuse, not_trained; canKeep only when an offer would go out", () => {
  const shared = { id: "s2" };
  const R = (from, status, session_id = "s1") => ({ requester_id: from, addressee_id: from === "me" ? "B" : "me", status, session_id });
  assert.equal(keepNext(null, "me", shared), "insert");
  assert.equal(keepNext(R("B", "pending"), "me", shared), "accept");
  assert.equal(keepNext(R("me", "pending"), "me", shared), "again");
  assert.equal(keepNext(R("B", "accepted"), "me", shared), "again");
  assert.equal(keepNext(R("me", "declined", "s2"), "me", shared), "answered");
  assert.equal(keepNext(R("B", "declined", "s2"), "me", shared), "answered", "I said Not now for this session myself");
  assert.equal(keepNext(R("me", "declined", "s1"), "me", shared), "reuse", "a newer shared session");
  assert.equal(keepNext(R("me", "ended", "s2"), "me", shared), "answered");
  assert.equal(keepNext(R("me", "withdrawn", null), "me", shared), "reuse", "an old cold request (no session) and we trained since");
  assert.equal(keepNext(null, "me", null), "not_trained");
  assert.equal(keepNext(R("B", "pending"), "me", null), "not_trained", "their old cold request still needs a shared session to keep (respond answers it)");
  assert.equal(keepNext({ from: "me", to: "B", status: "pending", session_id: "s2" }, "me", shared), "again", "the demo's link shape");
  assert.deepEqual(["insert", "reuse", "accept", "again", "answered", "not_trained"].map(canKeep), [true, true, false, false, false, false]);
  assert.equal(KEEP_NOT_TRAINED, "You can keep someone as a partner after you've trained together.");
  assert.equal(KEEP_ANSWERED, "That's been answered. Train together again to offer again.");
});

test("GC-L11 (keep) noticesFor keep: an offer is a card (keep_new, unlisted); a yes tells both, in-app only", () => {
  const AT = new Date("2026-12-15T20:00:00Z"), names = { A: "Mia R.", B: "Sam O." };
  const shared = { id: "s1", focus: "Legs", date: "2026-12-15", start_min: 1080, tz: "UTC", gym: "X" };
  const offer = noticesFor("keep", { code: "ok", now: "pending" }, { me: "A", other: "B", names, shared, at: AT });
  assert.equal(offer.length, 1); assert.equal(offer[0].to, "B"); assert.equal(offer[0].kind, "keep_new"); assert.equal(offer[0].facts.focus, "Legs");
  assert.ok(NOTICE_UNLISTED.includes("keep_new")); assert.equal(noticeLine(offer[0]), "");
  const yes = noticesFor("keep", { code: "ok", now: "accepted" }, { me: "B", other: "A", names, at: AT });
  assert.deepEqual(yes.map((n) => [n.to, n.kind, noticeLine(n)]), [["A", "keep_yes", "You and Sam O. are partners now."], ["B", "keep_yes", "You and Mia R. are partners now."]]);
  assert.equal(noticesFor("keep", { code: "ok", now: "accepted", again: true }, { me: "B", other: "A", names, at: AT }).length, 0, "an again tells nobody");
  for (const n of [...offer, ...yes]) assert.equal(noticeEmail(n, AT).policy, "never");
  assert.deepEqual(primaryOf({ answer: [{ type: "keep", from: { id: "B" }, session: { date: "2026-12-15", focus: "Legs" } }] }, [], AT), { type: "answer", id: "B" });
  assert.deepEqual(primaryOf({ answer: [{ type: "request_old", from: { id: "C" }, note: "" }] }, [], AT), { type: "answer", id: "C" });
});


test("LS7.1#23 inQuietHours: 22:00-07:00 in Los Angeles at 23:30, 06:59, 07:00 and 15:00 local; start = end never; 09:00-17:00 at noon; an unknown or empty zone is never quiet", () => {
  const la = "America/Los_Angeles";   // December: UTC-8
  assert.equal(inQuietHours(new Date("2026-12-17T07:30:00Z"), la), true, "23:30");
  assert.equal(inQuietHours(new Date("2026-12-17T14:59:00Z"), la), true, "06:59");
  assert.equal(inQuietHours(new Date("2026-12-17T15:00:00Z"), la), false, "07:00");
  assert.equal(inQuietHours(new Date("2026-12-17T23:00:00Z"), la), false, "15:00 local is 23:00 UTC: not quiet on UTC's clock");
  assert.equal(inQuietHours(new Date("2026-12-17T07:30:00Z"), la, 600, 600), false, "start equal to end");
  assert.equal(inQuietHours(new Date("2026-12-17T20:00:00Z"), la, 540, 1020), true, "09:00-17:00 at noon");
  for (const tz of ["", "Mars/Base", null]) assert.equal(inQuietHours(new Date("2026-12-17T07:30:00Z"), tz), false, String(tz));
  assert.equal(localMin(new Date("2026-12-17T07:30:00Z"), la), 23 * 60 + 30);
  assert.equal(validTz("America/Los_Angeles"), true); assert.equal(validTz(""), false); assert.equal(validTz("Mars/Base"), false);
});

test("scan#40 KNOWN#16 whenFull and every email: the calendar date and the gym's zone, never Today or Tomorrow", () => {
  assert.equal(whenFull("2026-12-15", 1080, "America/Los_Angeles"), "Tue, Dec 15 · 6:00 PM PST");
  assert.equal(whenFull("2026-07-15", 1080, "America/Los_Angeles"), "Wed, Jul 15 · 6:00 PM PDT");
  assert.equal(whenFull("2026-12-15", 420, "UTC"), "Tue, Dec 15 · 7:00 AM UTC");
  assert.equal(whenFull("2026-12-15", 420, "Mars/Base"), "Tue, Dec 15 · 7:00 AM UTC", "an unknown zone reads as UTC, named");
  const AT = new Date("2027-05-03T20:00:00Z");   // the day before: a relative label would say Tomorrow
  const f = { name: "Maya L.", focus: "Legs", gym: "Iron Works", date: "2027-05-04", start_min: 1080, tz: "America/Los_Angeles", minutes: 10, why: "host" };
  for (const kind of Object.keys(NOTICE_KINDS)) {
    const m = noticeEmail({ kind, facts: f }, AT);
    if (m.policy === "never") continue;
    assert.match(m.subject + " " + m.line, /Tue, May 4 · 6:00 PM PDT/, kind);
    assert.doesNotMatch(m.subject + " " + m.line, /Today|Tomorrow/, kind);
  }
});

test("LS7.1#27 (LK8) starts_soon and gym_new: the reminder names the host or says I'm hosting, who's coming and who's waiting; gym_new never carries the note", () => {
  const s = { id: "s1", host_id: "H", focus: "Legs", gym: "Iron Works", gym_key: "id:g0001", date: "2027-05-04", start_min: 1080, tz: "UTC", starts_at: "2027-05-04T18:00:00.000Z", level: "advanced", note: "call me 555 0100" };
  const rows = noticesFor("soon", { code: "ok" }, { session: s, locked: ["B", "C"], waiting: 2, names: { H: "Hana K.", B: "Ben P.", C: "Cal M." }, at: new Date("2027-05-04T16:00:00Z") });
  assert.deepEqual(rows.map((r) => [r.to, r.kind, r.ref]), [["H", "starts_soon", "s1:1809453600"], ["B", "starts_soon", "s1:1809453600"], ["C", "starts_soon", "s1:1809453600"]]);
  const host = noticeEmail(rows[0]), ben = noticeEmail(rows[1]);
  assert.equal(host.subject, "Lifting Tue, May 4 · 6:00 PM UTC: Legs at Iron Works");
  assert.match(host.line, /You're hosting\. Lifting with: Ben P\., Cal M\. Check in from 30 minutes before\. 2 people are waiting for your answer\.$/);
  assert.match(ben.line, /Hosted by Hana K\. Lifting with: Hana K\., Cal M\./);
  assert.doesNotMatch(ben.line, /waiting/);
  const gym = noticesFor("alert", { code: "ok" }, { session: s, to: [{ id: "M", tz: "America/Los_Angeles" }, { id: "N", tz: "" }], names: { H: "Hana K." }, levels: { H: "advanced" }, at: new Date("2027-05-04T06:30:00Z") });
  assert.deepEqual(gym.map((r) => [r.to, r.kind, r.ref]), [["M", "gym_new", "id:g0001:2027-05-03"], ["N", "gym_new", "id:g0001:2027-05-04"]], "the member's own day; the session's zone while theirs is unknown");
  assert.equal(noticeLine(gym[0], 0, new Date("2027-05-04T06:30:00Z")), "New at Iron Works: Hana K. · Legs · Today 6:00 PM.");
  assert.ok(!JSON.stringify(gym).includes("555") && !noticeEmail(gym[0]).line.includes("555"), "never the note");
  assert.equal(noticeEmail(gym[0]).line, "Hana K. (Advanced) posted Legs · Tue, May 4 · 6:00 PM UTC.");
});

test("LS7.2#83 #84 #85 (rule) mailPlan: a quiet kind is held inside quiet hours, a now kind is sent, never-kinds, no address or emails off are none", () => {
  const night = new Date("2026-12-17T07:00:00Z"), day = new Date("2026-12-17T15:01:00Z");   // 11:00 PM and 7:01 AM in Los Angeles
  const m = { email: "a@x.test", email_ok: true, tz: "America/Los_Angeles", quiet_start: 1320, quiet_end: 420 };
  assert.equal(mailPlan({ kind: "request_new" }, m, night), "held");
  assert.equal(mailPlan({ kind: "request_new" }, m, day), "send");
  for (const k of ["late", "session_off", "partner_out", "starts_soon"]) assert.equal(mailPlan({ kind: k }, m, night), "send", k);
  assert.equal(mailPlan({ kind: "here" }, m, day), "none");
  assert.equal(mailPlan({ kind: "late" }, { ...m, email_ok: false }, day), "none");
  assert.equal(mailPlan({ kind: "late" }, { ...m, email: "" }, day), "none");
  assert.equal(mailPlan({ kind: "gym_new" }, { ...m, tz: "" }, night), "send", "an unknown zone is never quiet");
  assert.equal(mailPlan({ kind: "gym_new" }, { ...m, quiet_start: 0, quiet_end: 0 }, night), "send", "quiet hours switched off");
});

test("LS7.2#81 GC-S7 (rule) wantsAlert: alerts on, the same gym key (never another branch, never an empty key), near level, not the host, not banned, can join its group", () => {
  const s = { host_id: "H", gym_key: "id:g0001", level: "intermediate", open_to: "women" };
  const m = { id: "M", alerts_on: true, home_gym_key: "id:g0001", level: "advanced", sex: "female", banned_at: null };
  assert.equal(wantsAlert(m, s), true);
  assert.equal(wantsAlert({ ...m, level: null }, s), true, "no level yet");
  for (const [why, x] of [["alerts off", { alerts_on: false }], ["another branch", { home_gym_key: "id:g0002" }], ["far level", { level: "beginner", }],
    ["the host", { id: "H" }], ["banned", { banned_at: "2026-01-01T00:00:00Z" }], ["a man, women only", { sex: "male" }]]) {
    if (why === "far level") { assert.equal(wantsAlert({ ...m, level: "elite" }, { ...s, level: "beginner" }), false, why); continue; }
    assert.equal(wantsAlert({ ...m, ...x }, s), false, why);
  }
  assert.equal(wantsAlert({ ...m, home_gym_key: "" }, { ...s, gym_key: "" }), false, "two empty keys never match");
  assert.deepEqual(ALERT, { fromMin: 10, toMin: 70, hostHours: 24, max: 200 });
});

/* ── repost (SPEC 5.3, D41; slice LK9) ── */
test("LS7.1#30 repostOf: a 6:00 PM post asked at 5:00 PM → tomorrow; 3:45 PM (exactly 135 min) → today; 3:46 PM → tomorrow; 9:00 AM → today; a Test Day and none → null; never instant", () => {
  const tz = "America/Los_Angeles";
  const last = { gym: "Sample Barbell Club · Demo City", gym_id: null, start_min: 18 * 60, tz, focus: "Legs", level: "intermediate", partners_wanted: 2, note: "Squats", open_to: "everyone" };
  const at = (h, m) => instantIn("2027-05-03", h * 60 + m, tz);
  assert.equal(REPOST_LEAD_MIN, 135);
  const a = repostOf(last, at(17, 0), tz);
  assert.equal(a.date, "2027-05-04", "5:00 PM: one hour is too close, so tomorrow");
  assert.deepEqual({ ...a, date: undefined }, { ...last, date: undefined, tz }, "everything else is the last post's");
  assert.equal(repostOf(last, at(15, 45), tz).date, "2027-05-03", "exactly 135 minutes: today");
  assert.equal(repostOf(last, at(15, 46), tz).date, "2027-05-04", "134 minutes: tomorrow");
  assert.equal(repostOf(last, at(9, 0), tz).date, "2027-05-03");
  assert.equal(repostOf({ ...last, focus: TEST_DAY }, at(9, 0), tz), null, "a Test Day is never reposted");
  assert.equal(repostOf(null, at(9, 0), tz), null);
  assert.equal(repostOf(undefined, at(9, 0), tz), null);
  // the gym's own clock when no zone is given, and a late-night post whose today is already tomorrow in UTC
  assert.equal(repostOf(last, at(17, 0)).date, "2027-05-04");
  assert.equal(repostOf({ ...last, start_min: 23 * 60 + 30 }, at(20, 0), tz).date, "2027-05-03", "11:30 PM tonight, 3.5 h away");
  for (const [h, m] of [[17, 0], [15, 45], [15, 46], [9, 0], [23, 59]]) {
    const r = repostOf(last, at(h, m), tz), now = at(h, m);
    assert.equal(isInstant(r.focus, instantIn(r.date, r.start_min, r.tz), now), false, `never instant at ${h}:${m}`);
    assert.equal(checkSession(r, now).ok, true, "the server's post check takes it");
  }
});

test("MOOD checkMood: 29 ok, 30 refused; emoji count as one (29 fit, never half of one); blank clears; one line; contact and handle words refused", () => {
  assert.equal(MOOD_MAX, 29); assert.equal(MOOD.hours, 24);
  assert.deepEqual(checkMood("a".repeat(29)), { ok: true, value: "a".repeat(29) });
  assert.deepEqual(checkMood("a".repeat(30)), { ok: false, reason: "Keep it under 30 characters." });
  assert.deepEqual(checkMood("💪".repeat(29)), { ok: true, value: "💪".repeat(29) }, "58 UTF-16 units, 29 characters");
  assert.equal(checkMood("💪".repeat(30)).ok, false);
  assert.equal(moodLength("💪💪"), 2); assert.equal(moodCut("💪".repeat(31)), "💪".repeat(29)); assert.equal(moodCut("ab💪c", 3), "ab💪");
  assert.deepEqual(checkMood("hi \ud83d"), { ok: true, value: "hi" }, "a lone half of an emoji is dropped");
  assert.equal(checkMood("👨‍👩‍👧 gym fam").value, "👨‍👩‍👧 gym fam", "a joined emoji keeps its joiners");
  for (const v of ["", "   ", null, undefined, "​​", "\n\t"]) assert.deepEqual(checkMood(v), { ok: true, value: null }, JSON.stringify(v));
  assert.deepEqual(checkMood("  Leg day,\n\nwish me luck "), { ok: true, value: "Leg day, wish me luck" });
  assert.equal(checkMood("a b").value, "a b");
  for (const [v, hit] of [["call 714 555 0134", "714 555 0134"], ["maya@gmail.com", "maya@gmail.com"], ["@mayalifts", "@mayalifts"],
    ["see mayalifts.com", "mayalifts.com"], ["ig: maya.lifts", "ig: maya.lifts"], ["dm me", "dm me"], ["onlyfans", "onlyfans"]]) {
    assert.deepEqual(checkMood(v), { ok: false, reason: `Take out "${hit}". Your mood is shown to other members.` }, v);
  }
  for (const v of ["225 x 5 today", "Snap Fitness then tacos", "Rest day 😴", "@ the gym"]) assert.equal(checkMood(v).ok, true, v);
  assert.equal(checkMood(42).ok, false, "not text");
});

test("MOOD moodLive: shown under 24 hours, gone at 24; nothing for no mood, no time or a time far ahead", () => {
  const at = "2027-03-01T08:00:00.000Z", t = Date.parse(at);
  assert.equal(moodLive("Leg day", at, new Date(t)), "Leg day");
  assert.equal(moodLive("Leg day", at, new Date(t + 24 * 36e5 - 1)), "Leg day");
  assert.equal(moodLive("Leg day", at, new Date(t + 24 * 36e5)), null);
  assert.equal(moodLive("Leg day", at, t + 30 * 36e5), null, "a number works as now");
  assert.equal(moodLive("Leg day", at, new Date(t - 3600e3)), null, "set an hour in the future: not trusted");
  assert.equal(moodLive("", at, new Date(t)), null); assert.equal(moodLive("Leg day", null, new Date(t)), null); assert.equal(moodLive("x", "nope", new Date(t)), null);
});

console.log(`levels: ${passed} tests passed`);
