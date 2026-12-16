/* Spot Me: sign-in and the data calls, live or demo, behind one interface.

   Live (js/config.js filled in): Supabase Auth's emailed magic link (the same four-call flow as the Lumevina
   site: /otp, the link lands with tokens in the hash, /user, /token refresh) and the `spotme` edge function.
   The email always comes from the verified token on the server, never from the page.

   Demo (config blank): sample sessions and a pretend sign-in, kept in localStorage. Same calls, same answers,
   so the board can't tell the difference. */

import { RELY, commitsOf, reliability, showsUp, checkPrefs, matchScore, matchReason, LEVELS, OPEN_TO, checkSession, checkName, shortName, contactIn, canJoinOpenTo, checkReview, reviewOpen, needsName, DEFAULT_NAME, NAME_FIRST, checkAsk, ASK, wantsAlert, checkMood, moodLive } from "./levels.js";
import { checkStats } from "./standards.js";
import { checkWorkout, checkComment, summarize, findPRs, statsFrom, boardScore, weekStart, todayIn, addDays, exerciseById, WLIMITS,
  flagsFor, countsOnBoards, trainingDays, checkResult, resultLooksWrong, maxesBoard, PAIR_CAP, feedLimit, feedCursor } from "./workouts.js";
import { TEST_DAY, instantIn, checkPresence, lockRules, placeVisible, PRESENCE, PRESENCE_GYM, LOCK, whenLabel, isNear,
  partnerState, partnerWhy, canAskAgain, requestCloses, noticesFor, noticeLine, NOTICE_UNLISTED, ymdIn, minutesIn, reviewReady, todoOf, nowItem, fmtTime,
  CHAT, QUICK, quickText, chatSession, chatState, chatsAfterCard, CHAT_CLOSED, CHAT_GONE, sharedSession, keepNext, canKeep, KEEP_NOT_TRAINED, KEEP_ANSWERED } from "./levels.js";
import { presencePulse, liftPost, liftJoin, liftLock, liftDrop, liftCallOff, liftEdit, liftSweep, liftRelease, liftBusy, liftCheckin, liftLate, liftBlock, liftAsk, liftAskAnswer } from "./lockin.js";
import { PHOTO, PHOTO_TEXT, photoPlace, photoLimits, photoStamp, photoAlt, stampPlace } from "./photo-rules.js";
import { putImage, imageUrl, dropImage as dropDemoImage, dropAll as dropDemoImages, forgetUrl, sampleArt } from "./photo-store.js";
import { demoSessions, demoPastTestDays, retimeOddSamples, SAMPLE_GYMS, OLD_SAMPLE_GYMS, sampleGym } from "./demo-seed.js";
export { SAMPLE_GYMS };
const [SB, SF, SR] = SAMPLE_GYMS.map((g) => g.label);

const CFG = window.SPOTME_CONFIG || {};
export const LIVE = /^https:\/\//.test(CFG.supabase || "") && !!CFG.key;
const BASE = LIVE ? CFG.supabase.replace(/\/$/, "") : "";

/* localStorage, plus this page's own copy for what the browser won't keep (storage blocked or full, scan #13/#116):
   set() says whether the browser kept it, so a write that didn't happen is never reported as done; keep() holds a value
   for this page only (the demo's samples), so reads still agree with each other while the page is open. */
const mem = new Map();
const store = {
  get(k) {
    let raw = null;   // this page's copy wins while it exists: the stored one is older (it couldn't be overwritten)
    if (mem.has(k)) raw = mem.get(k);
    else { try { raw = localStorage.getItem(k); } catch (_e) { /* storage blocked */ } }
    try { return JSON.parse(raw); } catch (_e) { return null; }
  },
  set(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); mem.delete(k); return true; }
    catch (_e) { return false; }   // the stored copy stays: after a reload an older copy beats none (the demo's whole store)
  },
  keep(k, v) { mem.set(k, JSON.stringify(v ?? null)); },
};
/** What the demo says when the browser won't save (private browsing, storage off or full). */
export const NO_SAVE = "This browser isn't letting Spot Me save. Check private browsing or storage settings.";
const fail = (reason) => { const e = new Error(reason); e.reason = reason; throw e; };
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (_e) { return "UTC"; } })();

/* ════════════ live sign-in ════════════ */
const AUTH_KEY = "spotme_auth";      // { access, refresh, expiresAt }
const NAME_KEY = "spotme_auth_name"; // the name typed before the link was sent
const KNOWN_KEY = "spotme_known";    // this device has signed in before, so the member already has a name
const STARTED_KEY = "spotme_signin_at"; // when a sign-in was started here: a link only signs in without asking within the hour (scan #67)
const LINK_MS = 3600e3;
export const EMAIL_KEY = "spotme_signin_email"; // where the code was sent, so a reload (the Home Screen app killed while in Mail) still asks for it
export const SIGNED_OUT = "You've been signed out. Sign in again.";
let auth = LIVE ? store.get(AUTH_KEY) : null;
let refreshTimer = null, refreshing = null, retry = { at: 0, token: null };   // after a 429/5xx, that refresh token isn't sent again before retry.at
let lost = () => {};
/** The page is told (once per loss) when the auth server says the session is over, so it can say so instead of quietly showing "Sign in". */
export const onSignedOut = (cb) => { lost = typeof cb === "function" ? cb : () => {}; };

const authCall = (path, body, token) => {
  const headers = { apikey: CFG.key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(BASE + "/auth/v1" + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined })
    .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) { j.status = r.status; throw j; } return j; }));
};
const keepAuth = (a) => { auth = a; reads.clear(); if (!store.set(AUTH_KEY, a)) store.keep(AUTH_KEY, a); };
const tokensFrom = (j) => ({ access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
const scheduleRefresh = () => { clearTimeout(refreshTimer); if (auth) refreshTimer = setTimeout(refresh, Math.max(5000, auth.expiresAt - Date.now() - 120000)); };
/** Another tab or window may have refreshed (the refresh token rotates) or signed out: the stored tokens win. */
function adopt() {
  const s = store.get(AUTH_KEY);
  if ((s && s.refresh) !== (auth && auth.refresh)) { auth = s && s.refresh ? s : null; reads.clear(); }
}
if (LIVE && typeof addEventListener === "function") addEventListener("storage", (e) => { if (e.key === AUTH_KEY) { mem.delete(AUTH_KEY); adopt(); scheduleRefresh(); } });
/** One refresh at a time, shared by every caller (scan #2). Only a 400/401 from the auth server ends the session; offline,
    429 and 5xx keep the tokens and try again in a minute. */
function refresh() {
  if (refreshing) return refreshing;
  const had = auth && auth.refresh;
  adopt();
  if (!auth || !auth.refresh) { clearTimeout(refreshTimer); return Promise.resolve(null); }
  if (auth.refresh !== had && auth.expiresAt - Date.now() > 60000) { scheduleRefresh(); return Promise.resolve(auth); }  // another tab just did it
  if (auth.refresh === retry.token && Date.now() < retry.at) return Promise.resolve(auth);   // the auth server said "not now": wait out the minute
  const used = auth.refresh;
  refreshing = authCall("/token?grant_type=refresh_token", { refresh_token: used }).then((j) => {
    retry = { at: 0, token: null }; keepAuth(tokensFrom(j)); scheduleRefresh(); return auth;
  }, (err) => {
    const status = err && err.status;
    if (status === 400 || status === 401) {
      adopt();
      if (auth && auth.refresh !== used) { scheduleRefresh(); return auth; }   // another tab used it first and kept the new one
      clearTimeout(refreshTimer); keepAuth(null); lost(SIGNED_OUT); return null;
    }
    retry = { at: Date.now() + 60000, token: used };
    clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { retry = { at: 0, token: null }; refresh(); }, 60000); return auth;   // keep them; try again in a minute
  }).finally(() => { refreshing = null; });
  return refreshing;
}
const token = async () => {
  adopt();   // re-read the stored token first: another tab may have refreshed or signed out
  if (!auth) return "";
  if (auth.expiresAt - Date.now() < 60000) await refresh();
  return auth ? auth.access : "";
};
/** The email inside an access token, to ask "Sign in as …?" (display only; the server checks the token itself). */
function emailIn(jwt) {
  try {
    const b = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(atob(b + "===".slice((b.length + 3) % 4))).email || "");
  } catch (_e) { return ""; }
}
/** Tokens in hand (from the link or the code): keep them, and give a first-time member the name typed before. */
async function arrived(tokens) {
  keepAuth(tokens);
  store.set(KNOWN_KEY, 1); store.set(STARTED_KEY, null); store.set(EMAIL_KEY, null);
  scheduleRefresh();
  const typed = store.get(NAME_KEY); store.set(NAME_KEY, null);
  // only a member who has no name yet gets the typed one: a returning member on a new device (or the home-screen app,
  // which has its own storage) keeps the name they already have
  if (typed) {
    try {
      const b = await call("board");
      if (!b || !b.me || needsName(b.me.name)) await call("profile_save", { name: typed });
    } catch (_e) { /* name can be set later */ }
  }
}

/** The sign-in link lands here with #access_token=… (or #error_description=…). Returns an error sentence or "".
    ask(email) → Promise<boolean>: a link from a sign-in this device didn't start in the last hour is only used if the
    member says yes (scan #67); otherwise whoever is signed in stays signed in. */
export async function arrive(ask) {
  if (!LIVE || !/access_token=|error_description=/.test(location.hash)) { if (auth) scheduleRefresh(); return ""; }
  const q = Object.fromEntries(location.hash.slice(1).split("&").map((kv) => {
    const i = kv.indexOf("="); return [decodeURIComponent(kv.slice(0, i)), decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "))];
  }));
  try { history.replaceState(null, "", location.pathname + location.search + "#board"); } catch (_e) { /* old browser */ }
  if (!q.access_token) return /expired/i.test(q.error_description || "") ? "That sign-in link has expired. Send yourself a new one." : "That sign-in link didn't work. Send yourself a new one.";
  const started = Number(store.get(STARTED_KEY)) || 0;
  if (!(Date.now() - started < LINK_MS && Date.now() >= started)) {
    let yes = false;
    try { yes = !!(ask && await ask(emailIn(q.access_token))); } catch (_e) { yes = false; }
    if (!yes) { if (auth) scheduleRefresh(); return ""; }
  }
  await arrived(tokensFrom(q));
  return "";
}

/** Live: the 6-digit code from the sign-in email (the Home Screen app can't open the link: it has its own storage, scan #1). */
export async function verifyCode(email, code) {
  email = String(email || "").trim();
  code = String(code || "").replace(/[\s-]/g, "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Add your email and we'll send the code.");
  if (!/^\d{6,10}$/.test(code)) fail("Type the 6-digit code from the email.");
  let j;
  try { j = await authCall("/verify", { type: "email", email, token: code }); }
  catch (err) {
    fail(!err || !err.status ? "You seem to be offline. Try again in a moment."
      : err.status === 429 ? "Too many tries. Wait a minute, then try again."
      : "That code didn't work. Use the newest email, or send a new code.");
  }
  if (!j || !j.access_token) fail("That code didn't work. Use the newest email, or send a new code.");
  await arrived(tokensFrom(j));
  return { ok: true };
}

/** Live: the email a code was sent to in the last hour and not yet used, so sign-in reopens on the code field ("" if none). */
export const pendingCode = () => {
  const at = Number(store.get(STARTED_KEY)) || 0, e = store.get(EMAIL_KEY);
  return LIVE && typeof e === "string" && e && Date.now() - at < LINK_MS && Date.now() >= at ? e : "";
};

/** Live: the first sign-in on a device must carry a name, so nobody starts out as "Member" (or, before, their email). */
export const nameRequired = () => LIVE && !store.get(KNOWN_KEY);

/** Sends the magic link (live) or signs straight in (demo). A bad name throws with field "name". */
export async function signIn(email, name) {
  email = String(email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(LIVE ? "Add your email and we'll send the code." : "Add your email to sign in.");
  const blank = !String(name ?? "").trim();
  const n = blank ? { ok: true, value: "" } : checkName(name);
  const nameFail = (reason) => { const e = new Error(reason); e.reason = reason; e.field = "name"; throw e; };
  if (!n.ok) nameFail(n.reason);
  if (blank && nameRequired()) nameFail(NAME_FIRST);
  if (LIVE) {
    if (n.value) store.set(NAME_KEY, n.value);
    store.set(STARTED_KEY, Date.now()); store.set(EMAIL_KEY, email);
    try {
      await authCall("/otp?redirect_to=" + encodeURIComponent(location.origin + location.pathname), { email, create_user: true, data: { name: n.value } });
    } catch (err) {
      if (err && err.status === 429) { const e = new Error("An email was just sent. Check your inbox, or try again in a minute."); e.reason = e.message; e.pending = email; throw e; }
      store.set(EMAIL_KEY, null);   // nothing was sent, so there's no code to wait for
      fail("Couldn't send the email just now. Try again in a minute.");
    }
    return { sent: true };
  }
  const db = demo();
  db.me = { id: "me", name: n.value || DEFAULT_NAME, level: null, sex: null, stats: {}, contact: "", ...(db.me || {}) };   // never the email (scan #0)
  if (n.value) db.me.name = n.value;
  // no cold requests any more (G7): an existing partner with an unread message, so the feed and PARTNERS aren't empty
  const linked = (id) => db.links.some((l) => (l.from === id && l.to === "me") || (l.from === "me" && l.to === id));
  if (!linked("h2")) {
    db.links.push({ from: "me", to: "h2", status: "accepted", note: "" });
    db.messages.push({ id: "msg" + Date.now(), from: "h2", to: "me", body: "Sample: good lifting with you last week. Bench again Thursday?", at: new Date(Date.now() - 36e5).toISOString(), read: false });
  }
  db.me.role = db.me.role || "member"; if (db.me.email_ok == null) db.me.email_ok = true;
  seedMine(db);
  seedRely(db);       // once: check-ins on the two past Test Days, so You reads "2 of 5" (SPEC 6.2 #4)
  seedDev(db);        // once per sign-in: locked in with Dev, 25 minutes out, check-in open, a late note from him (SPEC 6.2 #1)
  seedLeo(db);        // once per sign-in: locked in with Leo, 115 minutes out (SPEC 6.2 #2)
  seedPresence(db);   // once per sign-in: three sample members on, stamped now (SPEC 6.2 #6)
  seedSamAsk(db);     // once: Sam asks me to train, a moment after my first sign-in (SPEC 6.2 #3)
  seedSamKeep(db);    // once: Sam offered to keep me as a partner after a session we trained 15 days ago (GC 7)
  saveDemo(db);
  return { sent: false };
}

/* Demo: things waiting for you after sign-in, so every part of verification can be tried straight away. */
function seedMine(db, at = new Date()) {
  if (db.seededMine) return;
  db.seededMine = true;
  const today = todayIn(TZ, at), now = at.getTime();
  // Dev logged yesterday's bench session and tagged you
  db.workouts.push({ id: "w-tagme", author: "h2", sample: true, title: "Bench with a partner", done_on: addDays(today, -1), tz: TZ, gym: SB, feel: 4, visibility: "everyone",
    with: ["me"], confirmed: [], notes: "Sample: you spotted my top set. Confirm so it counts on the verified board?", lifts: [{ ex: "bench", sets: [{ reps: 3, kg: 132.5 }, { reps: 3, kg: 132.5 }, { reps: 3, kg: 132.5 }] }], cardio: [], duration_min: 60, prs: [], created_at: new Date(now - 20 * 36e5).toISOString() });
  // one you hosted (record results), one you went to (confirm other people's): when they were is in js/demo-seed.js
  const who = (p) => (p === "me" ? { ...db.me } : db.members[p]);
  const past = demoPastTestDays(at, TZ);
  for (const t of past) {
    const made = new Date(now - (t.daysAgo + 7) * 864e5).toISOString();
    db.sessions.push(sessionRow({ id: t.id, sample: true, host: who(t.host), level: "intermediate", gym: t.gym, gym_id: t.gym_id, gym_key: t.gym_key, date: t.date, start_min: t.start_min, tz: TZ, starts_at: t.starts_at,
      focus: TEST_DAY, partners_wanted: 8, note: "Sample Test Day", open_to: "everyone", created_at: made }));
    (db.partners ||= []).push(...t.partners.map((p) => lockedRow(t.id, p, made)));
  }
  const d = past.find((t) => t.id === "td-went").date;
  db.results.push(
    { id: "tr-p1", session_id: "td-went", lifter_id: "h2", event: "deadlift", value: 225, bodyweight_kg: 84, gym: SB, done_on: d, entered_by: "h4", confirmed_by: null, status: "pending", sample: true },
    { id: "tr-p2", session_id: "td-went", lifter_id: "h7", event: "squat", value: 220, bodyweight_kg: 95, gym: SB, done_on: d, entered_by: "h4", confirmed_by: null, status: "pending", sample: true },
  );
}

/* SPEC 6.2 #4: check-in rows for me and for the host on the two past Test Days that seedMine creates (on the one I hosted,
   Maya's: commitOutcome counts a check-in only when someone else checked in too), so the You tab reads "2 of 5 sessions
   kept toward your Shows up badge", and 3 once the Dev session is over with both checked in. Once per store. */
function seedRely(db) {
  if (db.seededRely) return;
  db.seededRely = true;
  db.checkins ||= [];
  for (const [sid, who] of [["td-host", "me"], ["td-host", "h1"], ["td-went", "me"], ["td-went", "h4"]]) {
    const s = db.sessions.find((x) => x.id === sid);
    if (s && !db.checkins.some((c) => c.session_id === sid && c.lifter_id === who)) db.checkins.push({ session_id: sid, lifter_id: who, at: s.starts_at, near: null });
  }
}

/* SPEC 6.2 #1: a private session with Dev (Dev hosts; his one board session stays his) starting 25 minutes after sign-in, on
   a 5-minute mark, locked two days ago, so check-in is open straight away; Dev has already said he's running 5 minutes late.
   He checks in 2.5 s after I do. Seeded again at a later sign-in only when no Dev session is ahead and nothing of mine is
   within 90 minutes of it (Leo's, seeded after it, sits exactly 90 minutes later). */
function seedDev(db, now = Date.now()) {
  const ahead = (s) => s.status === "open" && /^lk-dev/.test(s.id) && Date.parse(s.starts_at) + LOCK.checkinAfterMin * 60000 > now;
  if (db.sessions.some(ahead)) return;
  const T = new Date(Math.ceil((now + 25 * 60000) / 300000) * 300000);   // 25 to 30 minutes out
  if (liftBusy(lockStore(db), "me", T, null, lockRules(), now) != null) return;
  let id = "lk-dev", n = 2; while (db.sessions.some((s) => s.id === id)) id = `lk-dev-${n++}`;
  const made = new Date(now - 2 * 864e5).toISOString(), g = SAMPLE_GYMS[0];
  db.sessions.push(sessionRow({ id, sample: true, host: db.members.h2, level: "advanced", gym: g.label, gym_id: g.id, gym_key: "id:" + g.id,
    date: ymdIn(T, TZ), start_min: minutesIn(T, TZ), tz: TZ, starts_at: T.toISOString(), focus: "Bench", partners_wanted: 1, note: "",
    open_to: "everyone", created_at: made, visibility: "private", origin: "ask", instant: false }));
  db.partners.push(lockedRow(id, "me", made));
  (db.late ||= []).push({ session_id: id, lifter_id: "h2", minutes: 5, sent: 1, at: new Date(now - 60000).toISOString() });
}

/* SPEC 6.2 #2: a private session with Leo (an accepted ask, Leo hosts) starting 115 minutes after sign-in, locked two days
   ago, so Can't make it shows the late warning (and its reasons) without touching anything else. Seeded again at a later
   sign-in only when there is no Leo session ahead and nothing of mine is within 90 minutes of it. */
function seedLeo(db, now = Date.now()) {
  const ahead = (s) => s.status === "open" && /^lk-leo/.test(s.id) && Date.parse(s.starts_at) > now;
  if (db.sessions.some(ahead)) return;
  const T = new Date(Math.ceil((now + 115 * 60000) / 300000) * 300000);   // on a 5-minute mark, 115 to 120 minutes out
  if (liftBusy(lockStore(db), "me", T, null, lockRules(), now) != null) return;
  let id = "lk-leo", n = 2; while (db.sessions.some((s) => s.id === id)) id = `lk-leo-${n++}`;
  const made = new Date(now - 2 * 864e5).toISOString(), g = SAMPLE_GYMS[0];
  db.sessions.push(sessionRow({ id, sample: true, host: db.members.h7, level: "advanced", gym: g.label, gym_id: g.id, gym_key: "id:" + g.id,
    date: ymdIn(T, TZ), start_min: minutesIn(T, TZ), tz: TZ, starts_at: T.toISOString(), focus: "Lower", partners_wanted: 1, note: "",
    open_to: "everyone", created_at: made, visibility: "private", origin: "ask", instant: false }));
  db.partners.push(lockedRow(id, "me", made));
}

/* SPEC 6.2 #3: Sam asks me to train, the day after tomorrow at 6:00 PM at a sample gym (my home gym when it is one), as an
   auto so it arrives while I'm looking. Once per store. */
function seedSamAsk(db) {
  if (db.seededSamAsk) return;
  db.seededSamAsk = true;
  const at = Date.now() + demoDelay(1.2);
  (db.autos ||= []).push({ id: "a" + (db.seq = (db.seq | 0) + 1), at, do: "ask_in", who: "h3" });
  nextDue = Math.min(nextDue, at);
}

/* GC 7 "An offer to me": a private session Sam hosted 15 days ago at a sample gym, with me locked in (past the 14-day review
   window, and no check-ins, so it adds no review and counts toward nothing on Shows up), and Sam's offer to keep me as a
   partner from it. Once per store. */
function seedSamKeep(db, now = Date.now()) {
  if (db.seededSamKeep) return;
  db.seededSamKeep = true;
  if (linkOf(db, "me", "h3")) return;
  const T = new Date(instantIn(addDays(todayIn(TZ), -15), 18 * 60, TZ)), made = new Date(Date.parse(T.toISOString()) - 2 * 864e5).toISOString(), g = SAMPLE_GYMS[0];
  const id = "lk-sam-past";
  if (!db.sessions.some((x) => x.id === id)) {
    db.sessions.push(sessionRow({ id, sample: true, host: db.members.h3, level: "beginner", gym: g.label, gym_id: g.id, gym_key: "id:" + g.id,
      date: ymdIn(T, TZ), start_min: minutesIn(T, TZ), tz: TZ, starts_at: T.toISOString(), focus: "Full body", partners_wanted: 1, note: "",
      open_to: "everyone", created_at: made, visibility: "private", origin: "ask", instant: false }));
    db.partners.push(lockedRow(id, "me", made));
  }
  db.links.push({ from: "h3", to: "me", status: "pending", note: "", session_id: id, at: new Date(now - 36e5).toISOString() });
}

export async function signOut() {
  // presence first, while the token still works: off the list at once, Hide me kept as chosen (SPEC 2.5 P8). Best effort.
  if (LIVE) {
    if (auth) await Promise.race([send("pulse", { set: "away" }, "spotme").catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    if (auth) authCall("/logout", {}, auth.access).catch(() => {});
    clearTimeout(refreshTimer); keepAuth(null); return;
  }
  const db = demo();
  if (db.me) presencePulse(presenceStore(db), "me", "away", "", null, "", lockRules(), Date.now());
  db.me = null; saveDemo(db);
}

/* ════════════ live calls ════════════ */
/* Reads the page asks for from several places at once (boot, tab switches, counts) share one request and its answer for
   5 s (scan #23). Opening a thread (it marks it read) drops only the shared inbox; any other call except the plain look-ups
   in LOOKS is a write: it empties this, so what follows it reads fresh. */
const READS = new Set(["board", "connections", "inbox", "test_days", "to_review", "to_confirm", "reviews_wall"]);
const THREAD = "thread";   // opening a thread marks it read: only the inbox's unread counts change
const LOOKS = new Set(["feed", "comments", "progress", "member", "member_workouts", "leaderboard", "mod_flags", "mod_reports", "pulse", "photos"]);   // pulse: polled, and a status change doesn't change any shared read   // reads that aren't shared and change nothing
const READ_MS = 5000;
const reads = new Map();   // key → { at, p }
async function call(action, body = {}, fn = "spotme") {
  if (LOOKS.has(action)) return send(action, body, fn);
  if (action === THREAD) { for (const k of reads.keys()) if (k.includes("|inbox|")) reads.delete(k); return send(action, body, fn); }
  if (!READS.has(action)) { reads.clear(); try { return await send(action, body, fn); } finally { reads.clear(); } }
  const key = fn + "|" + action + "|" + JSON.stringify(body), hit = reads.get(key);
  if (hit && Date.now() - hit.at < READ_MS) return hit.p;
  const p = send(action, body, fn);
  const row = { at: Date.now(), p };
  reads.set(key, row);
  p.catch(() => { if (reads.get(key) === row) reads.delete(key); });
  return p;
}
async function send(action, body, fn) {
  const t = await token();
  const res = await fetch(BASE + "/functions/v1/" + fn, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: CFG.key, Authorization: "Bearer " + (t || CFG.key) },
    body: JSON.stringify({ action, ...body }),
  }).catch(() => null);
  if (!res) fail("You seem to be offline. Try again in a moment.");
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(j.message || "Something went wrong. Try again."); e.reason = e.message; if (typeof j.code === "string") e.code = j.code; if (typeof j.opens_at === "string") e.opens_at = j.opens_at; throw e; }
  return j;
}

/* ════════════ demo ════════════ */
const DEMO_KEY = "spotme_demo_v1";
const SEED_V = 2;   // 2: sample sessions sit at gym hours (js/demo-seed.js). Older stores are tidied in demo(), never wiped.
const STORE_V = 3;  // the store's shape (db.v): 2 = every session has gym_id / gym_key and samples train only at sample gyms;
                    // 3 = the lock-in tables (SPEC 1.5): who is in a session lives in db.partners rows, not sessions[].partners
/** A session in the store's shape (the columns of lift_sessions, plus the demo's host object and sample flag). */
const sessionRow = (s) => ({ status: "open", cancelled_at: null, hidden_at: null, cancel_code: null, visibility: "board",
  instant: s.focus === TEST_DAY, origin: "post", origin_id: null, updated_at: s.created_at || null, ...s, host_id: s.host.id });
/** Someone already in a session (seeded, or a join from before requests): a locked row, both times = when they joined. */
const lockedRow = (sid, lifter, at) => ({ session_id: sid, lifter_id: lifter, joined_at: at, status: "locked", requested_at: at, locked_at: at,
  ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
function seed(now = new Date()) {
  // sample members: made-up people with made-up numbers, metric
  const H = (id, name, level, sex, stats, contact = "") => ({ id, name, level, sex, stats: { unit: "kg", ...stats }, contact, sex_boards: true });   // sample people, on the Women's/Men's boards
  const hosts = {
    h1: H("h1", "Maya Lopez", "intermediate", "female", { height_cm: 165, weight_kg: 62, body_fat: 22, bench: 50, squat: 85, deadlift: 105, curl: 12, mile: 540, cardio: 40 }, "Sample: ig @maya.lifts"),
    h2: H("h2", "Dev Patel", "advanced", "male", { height_cm: 178, weight_kg: 84, body_fat: 14, bench: 145, squat: 190, deadlift: 220, curl: 34, mile: 450, cardio: 45 }),
    h3: H("h3", "Sam Okafor", "beginner", "male", { height_cm: 183, weight_kg: 90, body_fat: 24, bench: 70, squat: 90, deadlift: 120, mile: 660, cardio: 20 }),
    h4: H("h4", "Rhea Kim", "elite", "female", { height_cm: 160, weight_kg: 58, body_fat: 17, bench: 85, squat: 130, deadlift: 150, curl: 22, mile: 400, cardio: 90 }),
    h5: H("h5", "Jonah Reyes", "intermediate", "male", { height_cm: 175, weight_kg: 77, body_fat: 16, bench: 100, squat: 130, deadlift: 165, mile: 510, cardio: 35 }),
    h6: H("h6", "Ana Torres", "beginner", "female", { height_cm: 170, weight_kg: 66, body_fat: 27, bench: 30, squat: 50, deadlift: 70, mile: 720, cardio: 25 }),
    h7: H("h7", "Leo Brandt", "advanced", "male", { height_cm: 188, weight_kg: 95, body_fat: 15, bench: 160, squat: 215, deadlift: 250, curl: 40, mile: 480, cardio: 50 }),
  };
  // when each one happens (gym hours, always ahead of now) comes from js/demo-seed.js
  const made = now.toISOString(), partners = [];
  const sessions = demoSessions(now, TZ).map((r) => {
    partners.push(...r.partners.map((p) => lockedRow(r.id, p, made)));
    return sessionRow({ id: r.id, sample: true, host: hosts[r.host], level: r.level, gym: r.gym, gym_id: r.gym_id, gym_key: r.gym_key, date: r.date, start_min: r.start_min, tz: r.tz,
      starts_at: r.starts_at, focus: r.focus, partners_wanted: r.want, note: r.note, open_to: r.open || "everyone", created_at: made });
  });
  const training = sampleTraining(hosts, now);
  return { v: STORE_V, seedV: SEED_V, seededOn: todayIn(TZ, now), sessions, partners, asks: [], checkins: [], late: [], notices: [], autos: [], blocks: [], seq: 0,
    me: null, reports: [], members: hosts, links: training.links, messages: [], results: sampleResults(hosts, now), workouts: training.workouts, spots: training.spots, comments: training.comments };
}

/* Last month's sample Test Days: witnessed results that fill the Verified maxes board. */
function sampleResults(hosts, now) {
  const day = addDays(todayIn(TZ, now), -24), out = [];
  const at = { [SB]: ["h2", "h4", "h7", "h5"], [SF]: ["h1", "h3", "h6"] };
  let n = 0;
  for (const [gym, who] of Object.entries(at)) {
    who.forEach((id, i) => {
      // the witness is neither the lifter nor whoever entered it, the rule a real Test Day keeps (scan #22)
      const h = hosts[id], st = h.stats, bw = st.weight_kg, witness = [1, 2, 3].map((k) => who[(i + k) % who.length]).find((x) => x !== id && x !== who[0]);
      const r = (event, value) => out.push({ id: "tr" + ++n, session_id: "past-" + gym, lifter_id: id, event, value, bodyweight_kg: bw, gym, done_on: day, entered_by: who[0], confirmed_by: witness, status: "confirmed", sample: true });
      r("bench", st.bench); r("squat", st.squat); r("deadlift", st.deadlift);
      if (st.mile && st.cardio >= 35) r("mile", st.mile);
    });
  }
  return out;
}

/* Six weeks of made-up training for the sample members, built from their stats so the numbers make sense. */
function sampleTraining(hosts, now) {
  let seedN = 7; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const today = todayIn(TZ, now);
  const r25 = (kg) => Math.max(2.5, Math.round(kg / 2.5) * 2.5);
  const gyms = { h1: SF, h2: SB, h3: SR, h4: SB, h5: SF, h6: SR, h7: SF };
  const plans = {
    push: (st, f) => [{ ex: "bench", top: st.bench }, { ex: "ohp", top: st.bench * 0.62 }, { ex: "incline", top: st.bench * 0.78 }],
    pull: (st, f) => [{ ex: "deadlift", top: st.deadlift }, { ex: "row", top: st.bench * 0.8 }, { ex: "curl", top: st.curl || st.bench * 0.25 }],
    legs: (st, f) => [{ ex: "squat", top: st.squat }, { ex: "rdl", top: st.deadlift * 0.6 }, { ex: "lunge", top: st.squat * 0.3 }],
  };
  const TITLES = { push: ["Push day", "Bench + shoulders", "Upper push"], pull: ["Pull day", "Deadlifts and rows", "Back day"], legs: ["Leg day", "Squat day", "Legs, again"] };
  const NOTES = ["", "", "Felt strong today.", "Last set was a grind.", "Moved well, kept rest short.", "New shoes helped.", "Tired but got it done.", ""];
  const workouts = [];
  let n = 0;
  for (const h of Object.values(hosts)) {
    const st = h.stats, runner = st.cardio >= 40 || h.id === "h4";
    const cycle = ["push", "pull", "legs"]; let ci = Math.floor(rnd() * 3);
    for (let d = 41; d >= 0; d--) {
      if (rnd() > (h.level === "beginner" ? 0.36 : 0.52)) continue;
      const day = addDays(today, -d), wk = (41 - d) / 7, grow = 0.86 + wk * 0.022;  // slow progress over the six weeks
      const base = { id: "w" + ++n, author: h.id, sample: true, done_on: day, tz: TZ, gym: gyms[h.id], feel: 2 + Math.floor(rnd() * 4), visibility: rnd() < 0.8 ? "everyone" : "connections", with: [], lifts: [], cardio: [], created_at: new Date(Date.parse(day + "T18:00:00Z") + rnd() * 3e6).toISOString() };
      if (runner && rnd() < 0.4) {
        const km = Math.round((3 + rnd() * 7) * 10) / 10, pace = (st.mile / 1.609) * (1.12 + rnd() * 0.2) / Math.min(1.04, grow + 0.12);
        base.cardio.push({ ex: "run", km, sec: Math.round(km * pace) });
        base.title = km > 8 ? "Long run" : pick(["Easy run", "Tempo run", "Morning run"]);
        base.duration_min = Math.round((km * pace) / 60); base.gym = "";
      } else {
        const kind = cycle[ci++ % 3];
        base.lifts = plans[kind](st).map((p) => {
          const top = r25(p.top * (0.72 + rnd() * 0.08) * grow), reps = pick([3, 5, 5, 8]);
          return { ex: p.ex, sets: Array.from({ length: 3 + Math.floor(rnd() * 2) }, () => ({ reps, kg: top })) };
        });
        if (rnd() < 0.25 && st.cardio) base.cardio.push({ ex: pick(["rower", "ride", "stairs"]), km: 0, sec: 600 + Math.round(rnd() * 900) });
        base.title = pick(TITLES[kind]); base.duration_min = 45 + Math.floor(rnd() * 40);
      }
      base.notes = pick(NOTES);
      workouts.push(base);
    }
  }
  // two partner sessions, logged once and crediting both
  // partner sessions, logged once and crediting both; the partner confirmed they were there
  const PAIRS = { h1: "h6", h6: "h1", h2: "h7", h7: "h2", h4: "h2", h5: "h1", h3: "h5" };
  // at most PAIR_CAP confirmations from one member for another's workouts in a month, the rule a real member keeps; the
  // pairs who tag each other are connected (scan #22)
  const used = {};
  for (const w of workouts) {
    if (!(w.lifts.length && PAIRS[w.author] && rnd() < 0.45)) continue;
    const k = `${PAIRS[w.author]}<${w.author} ${w.done_on.slice(0, 7)}`;
    if ((used[k] || 0) >= PAIR_CAP) continue;
    used[k] = (used[k] || 0) + 1;
    w.with = [PAIRS[w.author]]; w.confirmed = [PAIRS[w.author]]; if (!w.notes) w.notes = "Partner session. Spotted each other on the top sets.";
  }
  const links = [];
  for (const [a, b] of Object.entries(PAIRS)) if (!links.some((l) => (l.from === b && l.to === a) || (l.from === a && l.to === b))) links.push({ from: a, to: b, status: "accepted", note: "" });
  // records each workout set, against that member's earlier ones
  workouts.sort((a, b) => a.done_on.localeCompare(b.done_on));
  const seen = {};
  for (const w of workouts) { w.prs = findPRs(w, seen[w.author] || []); (seen[w.author] ||= []).push(w); }
  const SAYS = ["Strong week!", "That squat is moving.", "Pace is getting quick.", "Great work.", "Save me a rack next time.", "Clean numbers.", "Rest day tomorrow, you've earned it."];
  const ids = Object.keys(hosts), spots = {}, comments = [];
  for (const w of workouts) {
    if (w.visibility !== "everyone") continue;
    spots[w.id] = ids.filter((i) => i !== w.author && rnd() < 0.3 + (w.prs.length ? 0.3 : 0));
    if (rnd() < 0.22) comments.push({ id: "c" + ++n, wid: w.id, author: pick(ids.filter((i) => i !== w.author)), body: pick(SAYS), created_at: new Date(Date.parse(w.created_at) + 36e5).toISOString() });
  }
  return { workouts, spots, comments, links };
}
function demo() {
  let db = store.get(DEMO_KEY);
  const whole = !!db && !!db.members && !!db.workouts && !!db.results && Array.isArray(db.sessions);
  if (whole && (db.v || 1) < STORE_V) { upgradeDemo(db); tidy(db); }   // first: the reseed check reads the current shape
  else if (whole && shapeSessions(db)) tidy(db);
  if (whole && !db.seededOn) { db.seededOn = todayIn(TZ); tidy(db); }    // a store from before the daily refresh: counted from today
  if (!whole || needsReseed(db)) { db = reseed(whole ? db : null); tidy(db); }
  else if (db.seedV !== SEED_V) {  // a store from before the gym-hours fix: keep everything, move a leftover "2:00 AM" sample
    db.sessions = retimeOddSamples(db.sessions, new Date(), TZ); db.seedV = SEED_V; tidy(db);
  }
  if (!db.reviews) { db.reviews = sampleReviews(); tidy(db); }
  if (runAutos(db)) tidy(db);
  return db;
}
/* The samples are rebuilt around today once a day, and whenever no sample session is ahead (a session of the visitor's own,
   however far out, never holds them back: scan #12, #44). */
const needsReseed = (db) => db.seededOn !== todayIn(TZ)
  || !db.sessions.some((s) => s.sample && s.status === "open" && s.visibility === "board" && !/^td-/.test(s.id) && Date.parse(s.starts_at) > Date.now());
/* A fresh sample board and six weeks of sample training, keeping everything of the visitor's: their profile, links,
   messages, status, their own sessions (past ones too: reviews and results hang on them) and every sample session they
   asked to join or are in, with its rows, notices, reports, reviews, results, workouts, comments and spots. A kept sample
   session that is still ahead stands in for that host's fresh one (one board session per host); a past one keeps its id
   and the fresh one takes the next free id. */
function reseed(old) {
  const db = seed();
  if (!old) return db;
  const mine = (sid) => (old.partners || []).some((p) => p.session_id === sid && p.lifter_id === "me");
  const kept = (old.sessions || []).filter((s) => s.host_id === "me" || mine(s.id));
  const keptIds = new Set(kept.map((s) => s.id)), now = Date.now();
  const ahead = (s) => s.status === "open" && Date.parse(s.starts_at) > now;
  db.sessions = db.sessions.flatMap((s) => {
    const twin = kept.find((k) => k.id === s.id);
    if (!twin) return [s];
    if (ahead(twin)) return [];   // the visitor's kept one is the host's board session
    let n = 2; while (keptIds.has(`${s.id}-${n}`)) n++;
    const id = `${s.id}-${n}`;
    db.partners.forEach((p) => { if (p.session_id === s.id) p.session_id = id; });
    return [{ ...s, id }];
  });
  db.partners = db.partners.filter((p) => !keptIds.has(p.session_id)).concat((old.partners || []).filter((p) => keptIds.has(p.session_id)));
  db.sessions.push(...kept);
  for (const k of ["me", "messages", "presence", "reviews", "reports", "notices", "asks", "checkins", "late", "blocks", "photos", "photosSeeded"]) if (old[k] !== undefined) db[k] = old[k];
  db.links = [...db.links, ...(old.links || []).filter((l) => l.from === "me" || l.to === "me")];
  db.autos = (old.autos || []).filter((a) => keptIds.has(a.session_id));
  db.seq = old.seq | 0; db.presenceSeeded = !!old.presenceSeeded; db.seededMine = !!old.seededMine; db.seededRely = !!old.seededRely;   // your Hide me stays as you chose it
  db.results.push(...(old.results || []).filter((r) => keptIds.has(r.session_id)));
  if (db.me) seedMine(db);
  if (old.workouts) {  // keep what you logged, your comments and your spots
    // what you logged, and Dev's seeded "tag me" workout (confirmed or not): seedMine runs once per sign-in, never again
    db.workouts.push(...old.workouts.filter((w) => w.author === "me" || w.id === "w-tagme"));
    db.comments.push(...(old.comments || []).filter((c) => c.author === "me" && db.workouts.some((w) => w.id === c.wid)));
    for (const [wid, who] of Object.entries(old.spots || {})) if (who.includes("me") && db.workouts.some((w) => w.id === wid)) (db.spots[wid] ||= []).push("me");
  }
  return db;
}
/* Older stores, one step per shape, each safe to run twice.
   v < 2 (before the gym directory): the old sample gym names become the sample gyms, everywhere they're printed, and every
   sample session gets its id and key. A member's own typed gyms keep their text and are keyed once the directory has
   loaded (keyDemo).
   v < 3 (before the lock-in, SPEC 1.5): who joined a session becomes a locked db.partners row (as the SQL backfill does), each
   session gets the lift_sessions columns (status, visibility, instant, ...), and the lock-in tables start empty. */
function upgradeDemo(db) {
  if ((db.v | 0) < 2) {
    const to = (name) => { const id = OLD_SAMPLE_GYMS[name]; return id ? SAMPLE_GYMS.find((g) => g.id === id).label : name; };
    for (const s of db.sessions || []) {
      if (s.sample || OLD_SAMPLE_GYMS[s.gym]) s.gym = to(s.gym);
      if (s.gym_key == null && sampleGym(s.gym).gym_id) Object.assign(s, sampleGym(s.gym));
    }
    for (const w of db.workouts || []) if (w.gym) w.gym = to(w.gym);
    for (const r of db.results || []) if (r.gym) r.gym = to(r.gym);
  }
  if ((db.v | 0) < 3) {
    db.sessions = (db.sessions || []).filter((s) => s && s.host);
    shapeSessions(db);
    for (const k of ["asks", "checkins", "late", "notices", "autos", "blocks"]) db[k] = db[k] || [];
    db.seq = db.seq | 0;
  }
  db.v = STORE_V;
}
/** Any session not in the v3 shape (an old store, or one written by hand): its partners become locked rows and it gets the
 *  lift_sessions columns. True when something changed. */
function shapeSessions(db) {
  let changed = false;
  db.partners = db.partners || [];
  db.sessions = db.sessions.map((s) => {
    if (s.status && s.host_id && !("partners" in s)) return s;
    changed = true;
    const at = s.created_at || s.starts_at;
    for (const p of s.partners || []) if (p && p.id && !db.partners.some((r) => r.session_id === s.id && r.lifter_id === p.id)) db.partners.push(lockedRow(s.id, p.id, at));
    const { partners: _p, ...rest } = s;
    return sessionRow(rest);
  });
  return changed;
}
/* Sessions with no key yet (a member's own, typed before the directory): keyed with keyOf once the list is here. Until
   then they show as before and match only by their text. */
let keying = null;
function keyDemo() {
  const db = store.get(DEMO_KEY);
  if (keying || !db || !(db.sessions || []).some((s) => s.gym_key == null)) return;
  keying = gymsReady().then(({ g, ix }) => {
    const db = demo();
    for (const s of db.sessions) if (s.gym_key == null) { const k = sampleGym(s.gym).gym_key || g.keyOf(s.gym, ix); s.gym_key = k; s.gym_id = k.startsWith("id:") ? k.slice(3) : null; }
    tidy(db);
  }, () => {}).finally(() => { keying = null; });
}
/* What the demo stores for a sent { gym_id, gym }: a sample gym by its id or label, else placeFrom over the real directory
   (the server's own rule). Without the directory (never loaded, offline) the text is kept and keyed later. */
async function demoPlace(input, stored = null) {
  const s = input || {};
  const typed = String(s.gym ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const sample = SAMPLE_GYMS.find((x) => x.id === s.gym_id) || (!s.gym_id && SAMPLE_GYMS.find((x) => x.label.toLowerCase() === typed));
  if (sample) return { gym: sample.label, gym_id: sample.id, gym_key: "id:" + sample.id };
  let d; try { d = await gymsReady(); } catch (_e) { return null; }
  const r = d.g.placeFrom({ gym_id: s.gym_id, gym: s.gym }, d.ix, stored);
  if (!r.ok) fail(r.reason);
  return r.value;
}

/* ════════════ the gym directory (js/gyms-data.js + js/gyms.js), loaded once, lazily ════════════
   Never imported by index.html: it's ~130 KB. Loaded when the picker opens, when a post is saved, or in idle time after the
   first paint, and precached by sw.js so it works offline after one visit. A failed import() can stay failed for the life
   of the page, so a failure is remembered and the picker offers a reload (GYMS_CONNECT_SPEC 3). */
let gymsP = null, gymsLoaded = null;
export function gymsReady() {
  return gymsP ||= Promise.all([import("./gyms-data.js"), import("./gyms.js")])
    .then(([d, g]) => (gymsLoaded = { g, ix: g.makeIndex(d.default), data: d.default }));
}
/** The directory if it has already loaded, else null (never starts a load). */
export const gymsNow = () => gymsLoaded;
/* Demo: partner reviews between sample members, as if they'd trained together. */
function sampleReviews() {
  const at = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const R = (id, from, about, outcome, tags, note, d) => ({ id, session_id: "sample", from, about, outcome, tags, note, hidden: false, at: at(d), sample: true });
  return [
    R("rv1", "h6", "h1", "great", ["spotter", "easy"], "Maya talked me through my first 60 kg squat. Felt safe the whole time.", 1),
    R("rv2", "h7", "h2", "great", ["pushed", "on_time"], "Dev doesn't let you skip the last set. Best push day in months.", 2),
    R("rv3", "h1", "h5", "good", ["on_time", "form"], "Jonah fixed my deadlift setup in two minutes.", 3),
    R("rv4", "h2", "h4", "great", ["spotter", "pushed"], "Rhea spots bench like a pro and keeps the pace up.", 2),
    R("rv5", "h5", "h3", "good", ["easy"], "Sam was easy to train with and showed up early.", 5),
    R("rv6", "h4", "h7", "great", ["form", "spotter"], "Leo's cues on squat depth helped a lot.", 4),
    R("rv7", "h3", "h6", "great", ["easy", "on_time"], "Ana kept it fun. Already booked our next leg day.", 6),
    R("rv8", "h1", "h2", "great", ["spotter"], "Spotted my heavy single and called the lift-off perfectly.", 7),
    R("rv9", "h2", "h7", "good", ["pushed"], "Good energy, we hit every set we planned.", 8),
  ];
}
function reviewsAbout(db, id, self) {
  const rows = (db.reviews || []).filter((r) => r.about === id && r.outcome !== "no_show" && !r.hidden).sort((a, b) => b.at.localeCompare(a.at));
  const tags = {}; rows.forEach((r) => r.tags.forEach((t) => { tags[t] = (tags[t] || 0) + 1; }));
  return { count: rows.length, great: rows.filter((r) => r.outcome === "great").length, tags,
    recent: rows.filter((r) => r.note).slice(0, 5).map((r) => ({ ...(self ? { id: r.id } : {}), from: shortName((personOf(db, r.from) || { name: "Member" }).name), outcome: r.outcome, tags: r.tags, note: r.note, at: r.at, sample: !!r.sample })) };
}
/** A change the member made: if the browser won't keep it, say so rather than report it done (scan #116). */
const saveDemo = (db) => { if (!store.set(DEMO_KEY, db)) fail(NO_SAVE); };
/** Samples and tidying: kept for this page even when the browser won't store them. */
const tidy = (db) => { if (!store.set(DEMO_KEY, db)) store.keep(DEMO_KEY, db); };
/* Shows up (LK5): counted from the store with the server's own commitsOf, so a late cancel or a no-show here moves it the
   same way. Maya and Dev (SPEC 6.2) bring a sample record of sessions from before the store, added to what the store
   counts, so their badge, the Moderate card's record and a no-show here all agree (LK5 review). */
const SAMPLE_RELY = { h1: { kept: 6, late: 0, no_show: 0, counted: 6, partners: 3 }, h2: { kept: 5, late: 0, no_show: 0, counted: 5, partners: 2 } };
const relyOf = (db, id) => {
  const r = reliability(commitsOf(id, { sessions: db.sessions || [], partners: db.partners || [], checkins: db.checkins || [],
    reviews: (db.reviews || []).map((x) => ({ session_id: x.session_id, reviewer_id: x.from, subject_id: x.about, outcome: x.outcome })) }));
  const b = SAMPLE_RELY[id];
  return b ? { kept: b.kept + r.kept, late: b.late + r.late, no_show: b.no_show + r.no_show, counted: b.counted + r.counted, partners: Math.max(b.partners, r.partners) } : r;
};
const showsUpOf = (db, id) => showsUp(relyOf(db, id));
const meOut = (me, db) => { const { home_gym_since: _s, place_at: _p, shows_up: _u, kept: _k, onboarded_at: _o, tz: _t, mood_saves: _ms, ...m } = me; const r = db ? relyOf(db, me.id) : null;
  return { ...m, ...moodOf(me), feed: !!me.feed, sex_boards: me.sex_boards === true, home_gym: me.home_gym || "", home_gym_id: me.home_gym_id || null, home_gym_key: me.home_gym_key || "",
    shows_up: !!r && showsUp(r), kept: r ? Math.min(RELY.minKept, r.kept) : 0,
    usual_times: Array.isArray(me.usual_times) ? me.usual_times : [], asks_from: me.asks_from || "everyone", onboarded: !!me.onboarded_at,
    // alerts (LK8): the demo sends no email, so mail is off (quiet hours stay hidden) unless a test turns spotme.demo.mail on
    alerts_on: me.alerts_on === true, quiet_start: Number.isInteger(me.quiet_start) ? me.quiet_start : 1320, quiet_end: Number.isInteger(me.quiet_end) ? me.quiet_end : 420,
    mail: store.get("spotme.demo.mail") === 1 || store.get("spotme.demo.mail") === "1" }; };
/* Best matches (SPEC 4.5): the server's matchScore / matchReason on the same view, from my settings and my partners only */
function withMatch(db, views) {
  const me = db.me; if (!me) return views;
  const self = meOut(me, db);
  return views.map((v) => {
    if (v.mine) return v;
    const link = v.host && v.host.id ? linkOf(db, me.id, v.host.id) : null, ctx = { connected: !!link && link.status === "accepted" };
    return { ...v, match: { score: matchScore(self, v, ctx), reason: matchReason(self, v, ctx) } };
  });
}
const PLACE_WAIT = "You just changed gyms. Try again in a few minutes.";
/** How a member is feeling (slice MOOD), as the server's moodOut: { mood, mood_at } while under 24 hours old, else nulls. */
const moodOf = (p) => { const mood = p ? moodLive(p.mood, p.mood_at, new Date()) : null; return { mood, mood_at: mood ? p.mood_at : null }; };
/** The line under a name on feed cards and Online rows: nothing for a blocked pair or a banned member (the server's rule). */
const moodFor = (db, id) => (blockedSet(db).has(id) || isBanned(db, id) ? null : moodOf(personOf(db, id)).mood);
/** Sample moods (slice MOOD): stamped with the sample presence, so they are always under a day old. Sample members only. */
const SAMPLE_MOODS = { h1: "Leg day, wish me luck", h2: "Chasing a bench PR 💪", h4: "Deload week, still showing up", h6: "First time squatting heavy" };
const pub = (p) => ({ id: p.id, name: shortName(p.name), level: p.level || null });
/** Who is in a session: the host and the people locked in (never a waiting or declined requester), as the server's peopleIn. */
const lockedIds = (db, sid) => (db.partners || []).filter((p) => p.session_id === sid && p.status === "locked").map((p) => p.lifter_id);
const peopleIn = (db, s) => [s.host_id, ...lockedIds(db, s.id)].filter(Boolean);
const inSession = (db, s, id) => peopleIn(db, s).includes(id);
/** Both checked in to that session (the review gate). */
const bothHere = (db, sid, a, b) => [a, b].every((id) => (db.checkins || []).some((c) => c.session_id === sid && c.lifter_id === id));
/** A session the way the server's decorate() sends it (SessionView, SPEC 3.1): partners locked in only; my row read through
 *  partnerState; requests waiting, on my own sessions only. */
function view(db, s, me, now = new Date()) {
  const rows = (db.partners || []).filter((p) => p.session_id === s.id);
  const partners = rows.filter((p) => p.status === "locked").map((p) => personOf(db, p.lifter_id)).filter(Boolean).map(pub);
  const row = me ? rows.find((p) => p.lifter_id === me.id) || null : null;
  const state = row ? partnerState(row, s, now) : "none", my = state === "none" ? null : state;
  const hosting = !!me && s.host_id === me.id;
  const { partners: _old, ...rest } = s;
  return {
    ...rest, host: { ...pub(personOf(db, s.host_id) || s.host), shows_up: showsUpOf(db, s.host_id) }, gym_id: s.gym_id ?? null, gym_key: s.gym_key ?? "", note: s.note ?? "", open_to: s.open_to || "everyone",
    partners, mine: hosting, joined: my === "locked", instant: !!s.instant, private: s.visibility === "private",
    spots_left: Math.max(0, s.partners_wanted - partners.length), closes_at: s.instant ? null : new Date(requestCloses(s.starts_at)).toISOString(),
    my, my_why: my === "declined" || my === "out" ? partnerWhy(row, s, now) : null, can_again: canAskAgain(row),
    requests: hosting ? rows.filter((p) => partnerState(p, s, now) === "requested").length : 0, match: null,
  };
}
const needMe = (db) => { if (!db.me) fail("Sign in first."); return db.me; };
const isBanned = (db, id) => !!(personOf(db, id) || {}).banned;
/** A session that was called off or taken down (demo: deleted, or hidden by reports or a moderator). */
const offBoard = (db, s) => !!s.hidden || isBanned(db, s.host_id);
/** The server's needGood: a banned member can't post, edit, join, answer, connect or review (scan #120). */
const BANNED = "Your account can't post or join right now. Contact the moderators if you think that's a mistake.";
const needGood = (db) => { const me = needMe(db); if (me.banned) fail(BANNED); return me; };
/** On the Women's/Men's boards: you once you opt in; sample people are on them unless marked otherwise. */
const onSexBoard = (p) => (p.id === "me" ? p.sex_boards === true : p.sex_boards !== false);
const HIDE_AFTER_REPORTS = 3;
/** A Women only / Men only session is hosted by someone in that group (scan #59). */
function hostGroup(openTo, me) {
  if (canJoinOpenTo(openTo, me.sex || null)) return;
  const o = OPEN_TO.find((x) => x.id === openTo);
  fail(`To host a ${o.name.replace(" only", "-only").replace(/^./, (ch) => ch.toLowerCase())} session, your profile has to say ${o.sex === "female" ? "Women" : "Men"}.`);
}

const linkOf = (db, a, b) => db.links.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
function memberOf(db, id) {
  const me = db.me, m = id === "me" ? me : db.members[id];
  if (!m) return null;
  const link = me && id !== "me" ? linkOf(db, me.id, id) : null;
  const connection = id === (me && me.id) ? "self" : !me || !link ? "none"
    : link.status === "accepted" ? "connected" : link.status === "pending" ? (link.from === me.id ? "outgoing" : "incoming")
    : link.status === "declined" && link.from === me.id && !link.ended ? "outgoing" : "none";
  const open = connection === "self" || connection === "connected";
  // SPEC 3.2 `member` (LK7), as the server: may I ask them to train, the ask waiting between us, their open board session
  let ask = null, session = null, canAsk = false;
  if (me && id !== me.id) {
    const now = Date.now();
    const a = (db.asks || []).find((x) => x.status === "pending" && ((x.from_id === me.id && x.to_id === id) || (x.from_id === id && x.to_id === me.id)));
    if (a) ask = askOut(db, a);
    const from = m.asks_from || "everyone";
    canAsk = !me.banned && !m.banned && !a && (from === "everyone" || (from === "connections" && connection === "connected")) && !!me.onboarded_at
      && (connection === "connected" || (db.asks || []).filter((x) => x.to_id === id && x.status === "pending" && Date.parse(x.expires_at) > now && x.from_id !== me.id && !isConnected(db, x.from_id, id)).length < ASK.strangerMax);
    const theirs = m.banned ? null : db.sessions.filter((x) => x.host_id === id && x.status === "open" && x.visibility === "board" && !offBoard(db, x) && Date.parse(x.starts_at) > now)
      .sort((x, y) => Date.parse(x.starts_at) - Date.parse(y.starts_at))[0];
    if (theirs) session = view(db, theirs, me);
  }
  // keep as partner (G7), as the server's member: may I offer, whose offer waits, the chat between us
  let keep = null, canKeepNow = false, thread = "none";
  if (me && id !== me.id) {
    const k = keepOf(db, id);
    canKeepNow = canKeep(k.next) && !me.banned && !m.banned;
    keep = link && link.status === "pending" ? (link.from === me.id ? "mine" : "theirs") : null;
    thread = link && link.status === "accepted" ? "partner" : k.live ? "session" : "none";
  }
  return { id: m.id, name: shortName(m.name), level: m.level || null, connection, shows_up: showsUpOf(db, id), ...(m.banned && id !== (me && me.id) ? { mood: null, mood_at: null } : moodOf(m)), note: connection === "incoming" ? link.note : "", sample: id !== "me",
    can_ask: canAsk, ask, session, place: null, can_keep: canKeepNow, keep, thread,
    ...(open ? { stats: m.stats || {}, contact: m.contact || "" } : {}), ...(connection === "self" ? { sex: m.sex || null } : {}), reviews: reviewsAbout(db, m.id, connection === "self") };
}

/** keepFacts (the server's, _shared/lockin.ts) on the demo store: the pair's link, the newest session we both committed to
 *  that has started (sharedSession), what keep would do (keepNext), and whether a session chat between us is live. */
function keepOf(db, other) {
  const st = lockStore(db), row = linkOf(db, "me", other) || null;
  const shared = sharedSession(st.sessions, st.partners, db.reviews || [], "me", other, new Date());
  const chat = chatSession(st.sessions, st.partners.filter((p) => p.locked_at && (p.lifter_id === other || p.lifter_id === "me")), "me", other, new Date());
  return { row, shared, next: keepNext(row, "me", shared), live: !!(chat && chat.live) };
}
/** Samples who keep back (GC 7): Maya does, 2.5 s later; Dev and the rest never do, so the one-sided case can be seen. */
const KEEPS_BACK = new Set(["h1"]);

/* ── training (demo) ── */
const personOf = (db, id) => (id === "me" ? db.me : db.members[id]);
const isConnected = (db, a, b) => { const l = linkOf(db, a, b); return !!l && l.status === "accepted"; };
/** What another member may see: yours always; theirs if public, or connections-only and you're connected. Hidden ones vanish. */
const canSee = (db, w) => !w.hidden && (w.author === (db.me && db.me.id) || w.visibility === "everyone" || (w.visibility === "connections" && db.me && isConnected(db, db.me.id, w.author)));
function workoutView(db, w) {
  const me = db.me, author = personOf(db, w.author) || { id: w.author, name: "Member" };
  const spots = (db.spots[w.id] || []);
  return {
    id: w.id, sample: !!w.sample, author: { ...pub(author), mood: moodFor(db, w.author) }, mine: !!me && w.author === me.id, title: w.title, done_on: w.done_on, created_at: w.created_at,
    gym: w.gym || "", notes: w.notes || "", feel: w.feel ?? null, visibility: w.visibility, kind: w.kind || (w.lifts.length && w.cardio.length ? "mixed" : w.lifts.length ? "lift" : "cardio"),
    lifts: w.lifts, cardio: w.cardio, duration_min: w.duration_min ?? null, prs: w.prs || [],
    with: (w.with || []).map((id) => personOf(db, id)).filter(Boolean).map(pub),
    spots: spots.length, spotted: !!me && spots.includes(me.id), comments: db.comments.filter((c) => c.wid === w.id && !c.hidden).length,
    verified: (w.confirmed || []).length > 0, confirmed_by: (w.confirmed || []).map((id) => personOf(db, id)).filter(Boolean).map(pub),
    can_confirm: !!me && w.author !== me.id && (w.with || []).includes(me.id) && !(w.confirmed || []).includes(me.id) && !w.rejected && w.visibility !== "only_me",
    flags: !!me && (w.author === me.id || me.role === "moderator") ? (w.flags || []) : [], cleared: !!w.cleared,
  };
}
const newest = (a, b) => b.done_on.localeCompare(a.done_on) || String(b.created_at).localeCompare(String(a.created_at));
function demoReply(db, to) {
  const lines = ["Sample reply: sounds good, see you there.", "Sample reply: I'm in. Bring chalk.", "Sample reply: can't this week, next one?", "Sample reply: nice! what did you hit?"];
  setTimeout(() => {
    const d = demo(); if (!d.me || !isConnected(d, "me", to)) return;
    d.messages.push({ id: "msg" + Date.now(), from: to, to: "me", body: lines[Math.floor(Math.random() * lines.length)], at: new Date().toISOString(), read: false });
    tidy(d); document.dispatchEvent(new CustomEvent("spotme:messages"));
  }, 2200);
}
/* ── the session chat and blocks (G6), as the server's chatOf / stateOf ── */
/** Blocked either way with me: the people the demo leaves out of the board, presence, profiles and Sessions. */
const blockedSet = (db) => new Set((db.blocks || []).flatMap((b) => (b.blocker_id === "me" ? [b.blocked_id] : b.blocked_id === "me" ? [b.blocker_id] : [])));
function demoChat(db, other) {
  const st = lockStore(db);
  const rows = st.partners.filter((p) => p.locked_at && (p.lifter_id === other || p.lifter_id === "me"));
  const mine = (db.blocks || []).find((b) => b.blocker_id === "me" && b.blocked_id === other) || null;
  const theirs = (db.blocks || []).find((b) => b.blocker_id === other && b.blocked_id === "me") || null;
  return { chat: chatSession(st.sessions, rows, "me", other, new Date()), partner: isConnected(db, "me", other), mine, theirs };
}
const pairMsgs = (db, other) => db.messages.filter((m) => (m.from === "me" && m.to === other) || (m.from === other && m.to === "me"))
  .sort((a, b) => a.at.localeCompare(b.at) || String(a.id).localeCompare(String(b.id)));
const demoState = (f, all, other) => chatState({ partner: f.partner, session: f.chat, blocked: !!(f.mine || f.theirs),
  msgs: f.chat && f.chat.live && !f.partner ? all.filter((m) => m.session_id === f.chat.session.id) : [], me: "me", other, now: new Date() });
/** Demo (GYMS_CONNECT_SPEC 7): 2.2 s after my first quick reply in a session chat, the sample answers with one, so typing
 *  opens. Through the same send rules (chatState), so a closed or blocked chat gets nothing. */
function sampleChip(to) {
  setTimeout(() => {
    const d = demo(); if (!d.me) return;
    const f = demoChat(d, to), all = pairMsgs(d, to), st = demoState(f, all, "me");
    if (st.mode !== "session" || all.some((m) => m.from === to)) return;
    d.messages.push({ id: "msg" + Date.now(), from: to, to: "me", body: QUICK.see_you, quick: "see_you", session_id: f.chat.session.id, at: new Date().toISOString(), read: false });
    tellDemo(d, "send", { code: "ok" }, null, { me: to, target: "me", first_id: d.messages.at(-1).id, text: QUICK.see_you });
    tidy(d); document.dispatchEvent(new CustomEvent("spotme:messages"));
  }, demoDelay(0.88));
}

function sampleReports(db) {
  const w = db.workouts.find((x) => x.sample && x.visibility === "everyone");
  const c = db.comments[0];
  const s = db.sessions[1];
  return [
    { id: "r1", kind: "session", subject: s && s.id, reason: "Spam or fake", text: "Sample report: this host never shows up.", at: new Date(Date.now() - 72e5).toISOString(), reporter: "h5", count: 2, status: "open" },
    { id: "r2", kind: "comment", subject: c && c.id, reason: "Unsafe or harassing", text: "", at: new Date(Date.now() - 36e5).toISOString(), reporter: "h6", count: 1, status: "open" },
    { id: "r3", kind: "workout", subject: w && w.id, reason: "Wrong level or misleading", text: "Sample report: these numbers look made up.", at: new Date(Date.now() - 18e5).toISOString(), reporter: "h3", count: 1, status: "open" },
    { id: "r4", kind: "user", subject: "h7", reason: "Something else", text: "Sample report: asked for my number in a comment.", at: new Date(Date.now() - 9e5).toISOString(), reporter: "h1", count: 1, status: "open" },
  ].filter((r) => r.subject);
}
function reportSubject(db, r) {
  if (r.kind === "session") { const s = db.sessions.find((x) => x.id === r.subject); return s ? { label: `Session: ${s.focus} at ${s.gym}`, body: s.note, member: pub(personOf(db, s.host_id) || s.host), hidden: !!s.hidden } : null; }
  if (r.kind === "workout") { const w = db.workouts.find((x) => x.id === r.subject); return w ? { label: `Workout: ${w.title}`, body: w.notes, member: pub(personOf(db, w.author)), hidden: !!w.hidden } : null; }
  if (r.kind === "comment") { const c = db.comments.find((x) => x.id === r.subject); return c ? { label: "Comment", body: c.body, member: pub(personOf(db, c.author)), hidden: !!c.hidden } : null; }
  if (r.kind === "message") { const m = db.messages.find((x) => x.id === r.subject); return m ? { label: "Message", body: m.body, member: pub(personOf(db, m.from)), hidden: false } : null; }
  if (r.kind === "photo") { const ph = (db.photos || []).find((x) => x.id === r.subject); return ph ? { label: "Photo", body: ph.stamp, photo: ph.sample ? sampleArt(ph.art) : "", member: pub(personOf(db, ph.lifter_id) || { id: ph.lifter_id, name: "Member" }), hidden: !!ph.hidden } : null; }
  // a reported member's Shows up counts, for moderators only (LK5), as the server's queue item
  const m = personOf(db, r.subject); if (!m) return null;
  const { kept, late, no_show, counted } = relyOf(db, r.subject);
  return { label: "Member", body: m.mood ? `Mood: ${m.mood}` : "", mood: !!m.mood, member: pub(m), hidden: false, rely: { kept, late, no_show, counted } };
}
function testDayView(db, s) {
  const me = db.me, people = peopleIn(db, s);
  return {
    id: s.id, gym: s.gym, date: s.date, start_min: s.start_min, tz: s.tz, starts_at: s.starts_at, sample: !!s.sample, host: pub(personOf(db, s.host_id) || s.host), mine: !!me && s.host_id === me.id,
    attendees: people.map((id) => ({ ...pub(personOf(db, id) || { id, name: "Member" }), me: !!me && id === me.id })),
    results: db.results.filter((r) => r.session_id === s.id).map((r) => ({
      id: r.id, lifter_id: r.lifter_id, event: r.event, value: r.value, bodyweight_kg: r.bodyweight_kg, status: r.status,
      confirmed_by: r.confirmed_by ? pub(personOf(db, r.confirmed_by) || { id: r.confirmed_by, name: "Member" }) : null,
      can_confirm: !!me && r.status === "pending" && r.lifter_id !== me.id && r.entered_by !== me.id,
      can_remove: !!me && r.entered_by === me.id && r.status !== "confirmed",
    })),
  };
}
/** A witness confirms: a plausible result counts at once (and raises the lifter's stats); an outlandish one waits for a moderator. */
function settleResult(db, r, witnessId) {
  const p = personOf(db, r.lifter_id) || {};
  r.confirmed_by = witnessId;
  r.status = resultLooksWrong(r, p.sex) ? "flagged" : "confirmed";
  if (r.status === "confirmed") raiseFromResult(p, r);
}
function raiseFromResult(p, r) {
  if (!p) return;
  const st = (p.stats ||= {});
  if (r.event === "mile") { if (!st.mile || r.value < st.mile) st.mile = r.value; }
  else if (!st[r.event] || r.value > st[r.event]) st[r.event] = r.value;
}
const needMod = (db) => { const me = needMe(db); if (me.role !== "moderator") fail("Moderators only."); return me; };

/* ── presence in the demo (SPEC 6.2 #6): the same twin as the server (js/lockin.js) on db.presence, and the same placeVisible.
   Three sample members, stamped at sign-in: Maya at the gym, Dev asking for a spotter (it really ends after 45 minutes and
   falls back to At the gym), Rhea online (her heartbeat is refreshed on each pulse). Only you see your status. ── */
function seedPresence(db, now = Date.now()) {
  const at = (m) => new Date(now + m * 60000).toISOString();
  const g = (i) => ({ gym: SAMPLE_GYMS[i].label, gym_id: SAMPLE_GYMS[i].id, gym_key: "id:" + SAMPLE_GYMS[i].id });
  const row = (id, extra) => ({ lifter_id: id, seen_at: at(0), hidden: false, picked: true, gym: "", gym_id: null, gym_key: "", gym_until: null, spot_until: null, beats: 0, beats_from: at(0), ...extra });
  db.presence = (db.presence || []).filter((r) => !/^h\d$/.test(r.lifter_id));
  db.presence.push(
    row("h1", { ...g(1), gym_until: at(PRESENCE.gymMin) }),
    row("h2", { ...g(0), gym_until: at(PRESENCE.gymMin), spot_until: at(PRESENCE.spotMin) }),
    row("h4", {}),
  );
  for (const [id, mood] of Object.entries(SAMPLE_MOODS)) if (db.members && db.members[id]) Object.assign(db.members[id], { mood, mood_at: at(0) });
  db.presenceSeeded = true;
}
const presenceStore = (db) => ({
  presence: (db.presence ||= []),
  lifter: (id) => { const p = personOf(db, id); return p ? { display_name: p.name, level: p.level || null, banned_at: p.banned ? "banned" : null } : null; },
});
/** Is someone in a session with me (host or locked in) that starts within PRESENCE.partnerHours, or started under 90 min ago? */
function sharesSoon(db, id, now) {
  return db.sessions.some((s) => {
    const t = Date.parse(s.starts_at);
    if (s.status !== "open" || s.hidden || t < now - LOCK.sessionMin * 60000 || t > now + PRESENCE.partnerHours * 36e5) return false;
    const locked = lockedIds(db, s.id), inIt = locked.length ? [s.host_id, ...locked] : [];
    return inIt.includes("me") && inIt.includes(id);
  });
}

/* ── the lock-in in the demo (SPEC 6.1): the same twin functions as the server (js/lockin.js) on the demo store, the same
   notices (noticesFor), and sample people who answer on a script. What a sample person will do is stored (db.autos) with
   the time it happens, and done by runAutos on the next read or by the 1-second ticker (demoTicker), so a reply survives a
   reload and happens even if the tab was closed in between. Nothing random: who does what is fixed by their id. ── */
const GONE = "That session is no longer on the board.";
const STARTED_OUT = "It's already started. Say how it went in the review.";
const FAILED = "Couldn't save that just now. Nothing was changed. Try again.";
// the server's sentences for lift_join / lift_edit (server/functions/spotme/index.ts JOIN_SAYS, EDIT_SAYS)
const JOIN_SAYS = {
  gone: GONE, started: "This session has already started.", host: "You're hosting this one.",
  not_again: "This one's closed to you. There are others on the board.", full: "This session is full.",
  open_to: "This session is for one group only. Set Men or Women on your profile if it applies to you.",
  closing: "Requests for this one have closed. It starts within the hour.",
  crowded: "A few people are already waiting on this one. Try another, or look again later.",
  too_many: "You have 5 requests waiting. Withdraw one first.",
};
const EDIT_SAYS = {
  not_host: "Only the host can edit this session.", gone: GONE,
  private: "A session you set up by asking can't be edited. Call it off and ask again.",
  started: "This session has already started, so it can't be changed.",
  frozen: "People are waiting or locked in, so who it's for can't change now.",
};
/** What each sample does with my request to join their session: Maya and the others lock me in, Rhea passes, Jonah never answers. */
const REPLY = { h1: "lock", h2: "lock", h3: "lock", h4: "decline", h5: null, h6: "lock", h7: "lock" };
/** What each sample does with my ask to train (SPEC 6.1, GC 7): yes, except Rhea, who answers Another time once (her own ask
 *  back arrives after the delay), and Jonah, who never answers. Only for an ask at a sample gym (GC Δ L18). */
const ASK_REPLY = { h1: "ask_yes", h2: "ask_yes", h3: "ask_yes", h4: "ask_other", h5: null, h6: "ask_yes", h7: "ask_yes" };
/** Sample people ask to join my post at a sample gym: Sam after 4 s, Rhea after 7 s (two people, one spot). */
const ASKERS = [["h3", 1.6], ["h4", 2.8]];
/** How long a sample person takes: 2.5 s, or 50 ms with localStorage["spotme.demo.fast"] = "1" (the browser test sets it). */
const demoDelay = (k = 1) => (store.get("spotme.demo.fast") === 1 || store.get("spotme.demo.fast") === "1" ? 50 * k : Math.round(2500 * k));

/** The demo store in the shape js/lockin.js reads (the same columns as Postgres). */
function lockStore(db) {
  const now = new Date().toISOString();
  for (const s of db.sessions) {   // the demo hides by a flag (reports, moderators); the twin reads hidden_at
    if (!s.host_id && s.host) s.host_id = s.host.id;
    s.hidden_at = s.hidden ? s.hidden_at || now : null;
  }
  return {
    sessions: db.sessions, partners: (db.partners ||= []), asks: (db.asks ||= []), blocks: (db.blocks ||= []), presence: (db.presence ||= []),
    checkins: (db.checkins ||= []), late: (db.late ||= []),
    // the demo's connections (db.links) as lift_connections rows, read-only here: an accepted one makes two people partners
    connections: (db.links || []).map((l) => ({ requester_id: l.from, addressee_id: l.to, status: l.status })),
    lifter: (id) => { const p = personOf(db, id); return p ? { display_name: p.name, level: p.level || null, sex: p.sex || null, banned_at: p.banned ? "banned" : null, asks_from: p.asks_from || "everyone", created_at: null, onboarded_at: p.onboarded_at || (id === "me" ? null : "2025-01-01T00:00:00Z") } : null; },
    newId: () => "m" + Date.now().toString(36) + (db.seq = (db.seq | 0) + 1),
  };
}
const nameOf = (db, id) => shortName((personOf(db, id) || {}).name);
const whenOf = (s) => whenLabel(s.date, s.start_min, new Date(), s.tz || TZ, TZ);
/** "busy": the clash is one of my own sessions, so its time can be named (the server's busySay). */
function busyFail(db, withId) {
  const x = db.sessions.find((y) => y.id === withId);
  fail(x ? `You're locked in at ${whenOf(x)} then. You can't be in two places.` : "You're locked in at that time. You can't be in two places.");
}
/** The notices a twin's answer turns into (noticesFor, as the server's notify), kept for me only: sample people read nothing.
 *  One row per person, kind and ref, as the lift_notices key, so a retry or a second tab tells nobody twice. */
function tellDemo(db, event, r, s, extra = {}, at = Date.now()) {
  if (!r || (!Array.isArray(r) && (r.code !== "ok" || r.again))) return;   // release answers a list
  const people = [db.me, ...Object.values(db.members)].filter(Boolean);
  const names = Object.fromEntries(people.map((p) => [p.id, shortName(p.name)])), levels = Object.fromEntries(people.map((p) => [p.id, p.level || null]));
  const sessions = Object.fromEntries(db.sessions.map((x) => [x.id, x]));
  const rows = noticesFor(event, r, { me: "me", names, levels, sessions, session: s, at: new Date(at), ...extra });
  db.notices ||= [];
  for (const n of rows) {
    if (n.to !== "me" || db.notices.some((x) => x.kind === n.kind && x.ref === n.ref)) continue;
    db.notices.push({ id: "n" + (db.seq = (db.seq | 0) + 1), lifter_id: "me", kind: n.kind, ref: n.ref, session_id: n.session_id, actor_id: n.actor_id,
      facts: n.facts, created_at: new Date(at).toISOString(), read_at: null });
  }
}
/* Test Days I hosted or am in that started in the last 14 days, still open and not hidden: the server's myTestDayIds. The
   confirm count and the Test Day list both read it, so the count never names results no list shows (scan #12). */
function myTestDays(db, me, now = Date.now()) {
  const since = now - 14 * 864e5;
  return db.sessions.filter((s) => s.focus === TEST_DAY && s.status === "open" && !s.hidden && Date.parse(s.starts_at) <= now && Date.parse(s.starts_at) >= since && inSession(db, s, me));
}
let nextDue = Infinity, autoRan = false;   // when the ticker next has something to do; whether a read just did something
function addAuto(db, what, who, sid, k = 1) {
  const at = Date.now() + demoDelay(k);
  (db.autos ||= []).push({ id: "a" + (db.seq = (db.seq | 0) + 1), at, do: what, who, session_id: sid });
  nextDue = Math.min(nextDue, at);
}
/** Does what sample people have due (each at its own time, through the twin a real tap would use), then closes my requests
 *  whose hour has come (the server's pulse and cron, lift_sweep) and tells me once. True when anything changed. */
function runAutos(db, now = Date.now()) {
  let changed = false;
  const due = (db.autos || []).filter((a) => a.at <= now).sort((a, b) => a.at - b.at);
  if (due.length) { db.autos = db.autos.filter((a) => a.at > now); changed = true; }
  for (const a of due) {
    if (a.ask_id || a.do === "ask_in") { if (db.me) askAuto(db, a); continue; }
    if (a.do === "gym_post") { if (db.me) gymPost(db, a.at); continue; }
    if (a.do === "keep_back") {
      // a sample keeps me back (GC 7): my offer, still waiting, becomes a partnership, and I'm told as the server would
      const l = db.me && linkOf(db, "me", a.who);
      if (l && l.status === "pending" && l.from === "me" && !blockedSet(db).has(a.who)) {
        Object.assign(l, { status: "accepted", responded: new Date(a.at).toISOString() });
        tellDemo(db, "keep", { code: "ok", now: "accepted" }, null, { me: a.who, other: "me" }, a.at);
      }
      continue;
    }
    const s = db.sessions.find((x) => x.id === a.session_id);
    if (!s) continue;
    const st = lockStore(db), rules = lockRules();
    const row = db.partners.find((p) => p.session_id === s.id && p.lifter_id === "me");
    if (a.do === "lock") tellDemo(db, "lock", liftLock(st, s.id, a.who, "me", rules, a.at), s, { me: a.who, target: "me", requested_at: row && row.requested_at, with: nameOf(db, a.who) }, a.at);
    // a sample person checks in a moment after I do (SPEC 6.1): the same lift_checkin a real tap runs
    else if (a.do === "checkin") tellDemo(db, "checkin", liftCheckin(st, s.id, a.who, null, rules, a.at), s, { me: a.who, others: peopleIn(db, s).filter((x) => x !== a.who) }, a.at);
    else if (a.do === "decline") tellDemo(db, "decline", liftDrop(st, s.id, a.who, "me", "requested", null, rules, a.at), s, { me: a.who, target: "me", requested_at: row && row.requested_at }, a.at);
    // a post moved to a real gym, or made instant, since the ask was queued gets no sample asks (GC Δ L18)
    else if (a.do === "request") { if (s.host_id !== "me" || s.instant || s.status !== "open" || !SAMPLE_GYMS.some((g) => g.id === s.gym_id)) continue; const r = liftJoin(st, s.id, a.who, rules, null, a.at); tellDemo(db, "join", r, s, { me: a.who, locked: lockedIds(db, s.id).length }, a.at); }
  }
  if (db.me) {
    const sw = liftSweep(lockStore(db), "me", lockRules(), now);
    if (sw.requests.length || sw.asks.length) { tellDemo(db, "sweep", { code: "ok", ...sw }, null, {}, now); changed = true; }
  }
  // the next moment something is due: an auto, or one of my requests (or one on my session) reaching its hour
  const closes = (db.partners || []).filter((p) => p.status === "requested").map((p) => {
    const x = db.sessions.find((y) => y.id === p.session_id);
    return x && !x.instant && (p.lifter_id === "me" || x.host_id === "me") ? requestCloses(x.starts_at) : Infinity;
  });
  nextDue = Math.min(...(db.autos || []).map((a) => a.at), ...closes);
  if (changed) autoRan = true;
  return changed;
}
/** A sample person's part in an ask (runAutos): Sam's ask to me (ask_in), a yes, or Another time with their ask back
 *  (ask_other, then ask_back after the delay). Each goes through the twin a real tap runs, and tells me as the server would. */
function askAuto(db, a) {
  const st = lockStore(db), rules = lockRules();
  const row = (db.asks || []).find((x) => x.id === a.ask_id);
  if (a.do === "ask_in" || a.do === "ask_back") {
    const base = a.do === "ask_back" ? row : null;
    if (a.do === "ask_back" && !base) return;
    const g = base ? { gym: base.gym, gym_id: base.gym_id, gym_key: base.gym_key } : samplePlaceFor(db);
    // Sam: the day after tomorrow at 6:00 PM; an ask back: the same hour the next day (or two hours later on the 14th day)
    const at = base ? new Date(Date.parse(base.starts_at) + 864e5) : new Date(instantIn(addDays(todayIn(TZ), 2), 18 * 60, TZ));
    const T = at.getTime() > a.at + ASK.daysAhead * 864e5 ? new Date(Date.parse(base.starts_at) + 2 * 3600000) : at;
    const body = { ...g, date: ymdIn(T, TZ), start_min: minutesIn(T, TZ), tz: TZ, starts_at: T.toISOString(), focus: base ? base.focus : "Full body" };
    if (a.do === "ask_in") st.newId = () => "ak-sam-" + (db.seq = (db.seq | 0) + 1);
    const r = liftAsk(st, a.who, "me", body, rules, a.at);
    if (r.code === "ok") tellDemo(db, "ask", r, null, { me: a.who, ask: db.asks.find((x) => x.id === r.id) }, a.at);
    return;
  }
  if (!row || row.status !== "pending") return;
  if (a.do === "ask_yes") {
    const r = liftAskAnswer(st, row.id, a.who, "accept", rules, a.at);
    tellDemo(db, "ask_answer", r, r.session_id ? db.sessions.find((x) => x.id === r.session_id) : null, { me: a.who, ask: { ...row }, with: nameOf(db, a.who) }, a.at);
  } else if (a.do === "ask_other") {
    const before = { ...row };
    const r = liftAskAnswer(st, row.id, a.who, "decline", rules, a.at, "another_time");
    tellDemo(db, "ask_answer", r, null, { me: a.who, ask: before, code: "another_time", back: true }, a.at);
    if (r.code === "ok") { const at = a.at + demoDelay(); (db.autos ||= []).push({ id: "a" + (db.seq = (db.seq | 0) + 1), at, do: "ask_back", who: a.who, ask_id: row.id }); nextDue = Math.min(nextDue, at); }
  }
}
/* The demo's alert (LK8): Kai, a sample member who posts only for this, puts up a session at my sample home gym (tomorrow
   at 6:00 PM, at my level) through the same lift_post a real post runs, and I'm told the way the cron tells a member whose
   alerts are on (gym_new, one a day per gym). */
const ALERT_HOST = "h8";
function gymPost(db, at) {
  const me = db.me, g = me && me.alerts_on && SAMPLE_GYMS.find((x) => x.id === me.home_gym_id);
  if (!g) return;
  db.members[ALERT_HOST] ||= { id: ALERT_HOST, name: "Kai Morgan", level: "intermediate", sex: "male", stats: { unit: "kg", height_cm: 180, weight_kg: 80, bench: 95, squat: 125, deadlift: 160 }, contact: "", sex_boards: true };
  const day = addDays(todayIn(TZ, at), 1), T = instantIn(day, 18 * 60, TZ);
  const st = lockStore(db);
  st.newId = () => "gp-" + (db.seq = (db.seq | 0) + 1);
  const r = liftPost(st, ALERT_HOST, { level: me.level || "intermediate", gym: g.label, gym_id: g.id, gym_key: "id:" + g.id, date: day, start_min: 18 * 60, tz: TZ,
    starts_at: T.toISOString(), focus: "Upper", partners_wanted: 2, note: "Sample: bench and rows, then arms. Spotter welcome.", open_to: "everyone" }, lockRules(), at);
  if (!r.id) return;
  const s = db.sessions.find((x) => x.id === r.id);
  Object.assign(s, { sample: true, host: db.members[ALERT_HOST] });
  if (wantsAlert({ ...me, id: "me" }, s)) tellDemo(db, "alert", { code: "ok" }, s, { to: [{ id: "me", tz: TZ }] }, at);
}
/** Where a sample person asks me: my home gym when it's a sample gym, else the first sample gym (never a real place, C18). */
function samplePlaceFor(db) {
  const home = db.me && SAMPLE_GYMS.find((g) => g.id === db.me.home_gym_id);
  const g = home || SAMPLE_GYMS[0];
  return { gym: g.label, gym_id: g.id, gym_key: "id:" + g.id };
}
/** An ask the way the server's askViewOf sends it (AskView, SPEC 3.1). */
function askOut(db, a) {
  const other = a.from_id === db.me.id ? a.to_id : a.from_id, p = personOf(db, other);
  return { id: a.id, mine: a.from_id === db.me.id, with: { id: other, name: p ? shortName(p.name) : "Member", level: (p && p.level) || null, shows_up: showsUpOf(db, other), sample: other !== "me" },
    gym: a.gym, gym_id: a.gym_id ?? null, date: String(a.date).slice(0, 10), start_min: a.start_min, tz: a.tz, starts_at: a.starts_at, focus: a.focus,
    status: a.status, expires_at: a.expires_at, session_id: a.session_id ?? null };
}
/** The server's ask_respond / ask_withdraw refusals, in its words. */
function askAnswerFail(db, r, other) {
  if (r.code === "busy") busyFail(db, r.with);
  const name = nameOf(db, other);
  if (r.code === "gone") fail(r.status === "accepted" ? `${name} already said yes. You're locked in.` : r.status === "withdrawn" ? `${name} took the ask back.` : "That ask is closed.");
  fail({ not_yours: "That ask isn't yours to answer.", expired: "That ask ran out." }[r.code] || "That ask is closed.");
}
/** Demo only: every second, if something is due, do it and call onChange (the page redraws). The live site never runs it. */
export function demoTicker(onChange) {
  if (LIVE) return;
  setInterval(() => {
    if (Date.now() < nextDue && !autoRan) return;
    if (Date.now() >= nextDue) { try { demo(); } catch (_e) { return; } }
    if (autoRan) { autoRan = false; onChange(); }
  }, 1000);
}

/** Demo only (SPEC 6.3, labelled on the page, never on the live site): a session I asked to join now starts in 59 minutes,
 *  so my request's hour has come and the same sweep a real clock would run closes it. Moves only starts_at, date and
 *  start_min (in the session's own zone); every consequence comes from the rules. */
export function demoRunOut(id) {
  if (LIVE) return false;
  const db = demo(), s = db.sessions.find((x) => x.id === id);
  if (!s || s.host_id === "me") return false;
  const T = new Date(Date.now() + 59 * 60000);
  Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz || TZ), start_min: minutesIn(T, s.tz || TZ) });
  runAutos(db); saveDemo(db);
  return true;
}

/** Demo only (SPEC 6.3, labelled on the page, never on the live site): a locked session of mine jumps in time. "checkin": it
 *  starts in 20 minutes (check-in is open); "end": it started 31 minutes ago (check-in has closed, the card leaves and the
 *  review opens). Rewrites starts_at, date and start_min together (D47), so the card's day and time agree with its countdown. */
export function demoJump(id, to) {
  if (LIVE) return false;
  const db = demo(), s = db.sessions.find((x) => x.id === id);
  if (!s || !inSession(db, s, "me") || !["checkin", "end"].includes(to)) return false;
  const T = new Date(Math.round((Date.now() + (to === "checkin" ? 20 : -31) * 60000) / 60000) * 60000);
  Object.assign(s, { starts_at: T.toISOString(), date: ymdIn(T, s.tz || TZ), start_min: minutesIn(T, s.tz || TZ) });
  runAutos(db); saveDemo(db);
  return true;
}

/** Sessions in one read (SPEC 3.3, the server's inbox()): what needs my answer, what I'm locked into, what I'm waiting on,
 *  my post while nobody is locked in, Recently from my notices. Derived from the rows at read time, never from notices. */
function demoInbox(db) {
  const me = db.me, now = new Date(), n = now.getTime();
  const from = n - LOCK.checkinAfterMin * 60000;
  const myRows = db.partners.filter((p) => p.lifter_id === me.id);
  const open = (x) => x.status === "open" && Date.parse(x.starts_at) >= from;
  const hosted = db.sessions.filter((x) => x.host_id === me.id && open(x)).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const rowSids = new Set(myRows.filter((r) => r.status === "requested" || r.status === "locked").map((r) => r.session_id));
  const joinedS = db.sessions.filter((x) => rowSids.has(x.id) && open(x) && x.host_id !== me.id);
  const onMine = db.partners.filter((p) => hosted.some((x) => x.id === p.session_id));
  const person = (id) => { const p = personOf(db, id); return { id, name: p ? shortName(p.name) : "Member", level: (p && p.level) || null, shows_up: showsUpOf(db, id), sample: id !== "me" }; };
  const all = [...hosted, ...joinedS];
  const views = new Map(all.map((x) => [x.id, view(db, x, me, now)]));
  const isLocked = (x) => (x.host_id === me.id ? onMine : myRows).some((r) => r.session_id === x.id && r.status === "locked");
  const committed = all.filter((x) => Date.parse(x.starts_at) + LOCK.checkinAfterMin * 60000 >= n && isLocked(x));
  const hidden = blockedSet(db);   // a blocked pair is left out on both sides (G6)
  const unreadFrom = (id) => db.messages.filter((m) => m.from === id && m.to === me.id && !m.read).length;
  const answer = [];
  for (const x of hosted) {
    const waiting = onMine.filter((r) => r.session_id === x.id && partnerState(r, x, now) === "requested" && !hidden.has(r.lifter_id)).sort((a, b) => Date.parse(a.requested_at) - Date.parse(b.requested_at));
    for (const r of waiting) answer.push({ type: "request", session: views.get(x.id), from: person(r.lifter_id), requested_at: r.requested_at, closes_at: views.get(x.id).closes_at, rivals: waiting.length - 1 });
  }
  const liveAsk = (a) => a.status === "pending" && Date.parse(a.expires_at) > n;
  for (const a of (db.asks || []).filter((x) => x.to_id === me.id && liveAsk(x) && !hidden.has(x.from_id))) answer.push({ type: "ask", ask: askOut(db, a) });
  const deadline = (i) => Date.parse(i.type === "ask" ? i.ask.expires_at : i.closes_at || i.session.starts_at);
  answer.sort((a, b) => deadline(a) - deadline(b));
  // keep as partner (G7, the server's inbox()): offers to me and old requests wait under the ones with a clock; PARTNERS
  // lists my partners and my own offers still waiting, a blocked pair never
  const otherOf = (l) => (l.from === me.id ? l.to : l.from);
  const links = (db.links || []).filter((l) => (l.from === me.id || l.to === me.id) && (l.status === "pending" || l.status === "accepted") && !hidden.has(otherOf(l)) && personOf(db, otherOf(l)));
  for (const l of links.filter((x) => x.status === "pending" && x.to === me.id && !(personOf(db, x.from) || {}).banned).sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")))) {
    const x = l.session_id ? db.sessions.find((y) => y.id === l.session_id) : null;
    if (l.session_id) answer.push({ type: "keep", from: person(l.from), session: x ? { date: String(x.date).slice(0, 10), focus: x.focus } : null });
    else answer.push({ type: "request_old", from: person(l.from), note: l.note || "" });
  }
  const partners = links.filter((l) => l.status === "accepted" || l.from === me.id).map((l) => {
    const id = otherOf(l), msgs = l.status === "accepted" ? db.messages.filter((m) => (m.from === id && m.to === me.id) || (m.from === me.id && m.to === id)).sort((a, b) => b.at.localeCompare(a.at)) : [];
    const x = l.session_id ? db.sessions.find((y) => y.id === l.session_id) : null, last = msgs[0];
    return { person: person(id), offered: l.status === "pending", unread: l.status === "accepted" ? unreadFrom(id) : 0,
      last: last ? { body: last.body, at: last.at, mine: last.from === me.id } : null, since: x ? String(x.date).slice(0, 10) : null,
      at: last ? last.at : l.responded || l.at || "" };
  }).sort((a, b) => Number(a.offered) - Number(b.offered) || String(b.at).localeCompare(String(a.at)));
  const here = db.checkins || [], late = db.late || [];
  const locked = committed.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).map((x) => {
    const T = Date.parse(x.starts_at), lateOf = (id) => late.find((l) => l.session_id === x.id && l.lifter_id === id) || null;
    const hereOf = (id) => here.some((h) => h.session_id === x.id && h.lifter_id === id);
    const others = peopleIn(db, x).filter((id) => id !== me.id && !hidden.has(id));
    return { session: views.get(x.id), role: x.host_id === me.id ? "host" : "partner",
      people: others.map((id) => ({ ...person(id), here: hereOf(id), late: (lateOf(id) || {}).minutes ?? null, unread: unreadFrom(id) })),
      unread: others.reduce((k, id) => k + unreadFrom(id), 0),
      me_here: hereOf(me.id), me_late: (lateOf(me.id) || {}).minutes ?? null, late_left: Math.max(0, LOCK.lateMax - ((lateOf(me.id) || {}).sent || 0)),
      my_locked_at: x.host_id === me.id ? null : (myRows.find((r) => r.session_id === x.id) || {}).locked_at || null,   // the server's inbox(), identical
      opens_at: new Date(T - LOCK.checkinBeforeMin * 60000).toISOString(), closes_at: new Date(T + LOCK.checkinAfterMin * 60000).toISOString() };
  });
  // session chats still open once the Locked in card has gone (T + 30 min to T + 3 h), as the server's inbox()
  const chats = chatsAfterCard(db.sessions, db.partners, me.id, now).filter((c) => !hidden.has(c.other) && personOf(db, c.other)).map((c) => {
    const x = c.session, p = person(c.other);
    return { session: { id: x.id, focus: x.focus, gym: x.gym, date: String(x.date).slice(0, 10), start_min: x.start_min, tz: x.tz, starts_at: x.starts_at },
      with: { id: p.id, name: p.name, level: p.level, sample: p.sample }, unread: unreadFrom(c.other),
      closes_at: new Date(Date.parse(x.starts_at) + CHAT.sessionAfterMin * 60000).toISOString() };
  });
  const waiting = joinedS.filter((x) => Date.parse(x.starts_at) > n && partnerState(myRows.find((r) => r.session_id === x.id), x, now) === "requested")
    .map((x) => ({ type: "request", session: views.get(x.id), closes_at: views.get(x.id).closes_at }));
  for (const a of (db.asks || []).filter((x) => x.from_id === me.id && liveAsk(x) && !hidden.has(x.to_id))) waiting.push({ type: "ask", ask: askOut(db, a) });
  const post = hosted.find((x) => x.visibility === "board" && !x.hidden && Date.parse(x.starts_at) > n && !lockedIds(db, x.id).length);
  const notes = (db.notices || []).filter((x) => x.lifter_id === me.id && !NOTICE_UNLISTED.includes(x.kind) && !(x.actor_id && hidden.has(x.actor_id))).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  const near = me.level ? db.sessions.filter((x) => x.status === "open" && x.visibility === "board" && !offBoard(db, x) && Date.parse(x.starts_at) > n && x.host_id !== me.id && isNear(me.level, x.level)).length : 0;
  const recent = notes.slice(0, 20).map((x) => ({ id: x.id, kind: x.kind, at: x.created_at, read: !!x.read_at, session_id: x.session_id, actor: x.actor_id ? person(x.actor_id) : null, line: noticeLine(x, near, now) })).filter((x) => x.line);
  const news = notes.filter((x) => !x.read_at && noticeLine(x, 0, now)).length;
  const lastS = db.sessions.filter((x) => x.host_id === me.id && x.visibility === "board" && !x.hidden && !/^td-/.test(x.id)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  const last = lastS ? { gym: lastS.gym, gym_id: lastS.gym_id ?? null, start_min: lastS.start_min, tz: lastS.tz, focus: lastS.focus, level: lastS.level, partners_wanted: lastS.partners_wanted, note: lastS.note || "", open_to: lastS.open_to || "everyone" } : null;
  const todo = todoOf({ answer, locked }, now);   // answers waiting, plus check-ins open that I haven't done (the server's inbox(), identical)
  return { now: now.toISOString(), todo, news, answer, locked, waiting, chats, hosting: post ? views.get(post.id) : null, recent, last, partners };
}

/* ── gym photos in the demo (slice PHOTO): the server's rules (js/photo-rules.js) on db.photos, the images in IndexedDB
   (js/photo-store.js). No provider: the screen is simulated (every photo passes) and the answer says so. Maya and Dev
   have drawn sample photos (plates, no people), marked Sample. ── */
function seedPhotos(db, now = Date.now()) {
  if (db.photosSeeded) return;
  const at = (h) => new Date(now - h * 36e5).toISOString();
  const rows = [["h1", 0, 0, 20], ["h1", 1, 0, 50], ["h1", 2, 1, 120], ["h2", 3, 0, 30], ["h2", 4, 0, 98]];
  db.photos = [...(db.photos || []).filter((p) => !p.sample), ...rows.map(([who, art, g, h], i) => {
    const place = SAMPLE_GYMS[g].label, taken = at(h);
    return { id: `sp${i + 1}`, lifter_id: who, gym_id: SAMPLE_GYMS[g].id, place, stamp: photoStamp(place, taken), taken_at: taken, status: "live", hidden: false, deleted: false, sample: true, art, created_at: taken };
  })];
  db.photosSeeded = true;
}
async function photoOut(p, self) {
  const url = p.sample ? sampleArt(p.art) : await imageUrl(p.id);
  return { id: p.id, url, stamp: p.stamp, place: p.place, at: p.taken_at, alt: photoAlt(p.place, p.taken_at), w: p.w || null, h: p.h || null, sample: !!p.sample, ...(self ? { status: p.status, hidden: !!p.hidden } : {}) };
}

const demoApi = {
  async board() {
    const db = demo(); keyDemo();
    const month = Date.now() - 30 * 864e5;
    const hidden = blockedSet(db);   // a host I blocked: their sessions are left out (G6)
    const listed = (s) => s.status === "open" && s.visibility === "board" && !offBoard(db, s) && !hidden.has(s.host_id);
    const typed = [...new Set(db.sessions.filter((s) => !s.gym_id && String(s.gym_key || "").startsWith("tx:") && listed(s) && Date.parse(s.starts_at) > month).map((s) => s.gym))].slice(0, 300);
    return { now: new Date().toISOString(), me: db.me ? meOut(db.me, db) : null, sessions: withMatch(db, db.sessions.filter((s) => Date.parse(s.starts_at) > Date.now() && listed(s)).map((s) => view(db, s, db.me))), typed };
  },
  async saveProfile({ name, level, stats, contact, sex_boards, home_gym, home_gym_id, usual_times, asks_from, tz, onboarded, alerts_on, quiet_start, quiet_end }) {
    // my training settings: the server's checkPrefs, before anything else is saved (a bad value refuses the whole save)
    const pref = checkPrefs({ usual_times, asks_from, tz, onboarded, alerts_on, quiet_start, quiet_end }); if (!pref.ok) fail(pref.reason);
    // the home gym: the server's rule (demoPlace), and its 1-per-10-minutes limit on a new key (the first ever is free)
    const homeSent = home_gym !== undefined || home_gym_id !== undefined;
    const clearHome = homeSent && !String(home_gym ?? "").trim() && !home_gym_id;
    const home = homeSent && !clearHome ? await demoPlace({ gym: home_gym, gym_id: home_gym_id }, (needMe(demo()).home_gym_id) || null) : null;
    const db = demo(); const me = needMe(db);
    if (homeSent) {
      if (!clearHome && !home) fail("The gym list didn't load. Check your connection and try again.");
      const v = clearHome ? { gym: "", gym_id: null, gym_key: "" } : home;
      if (v.gym_key !== (me.home_gym_key || "")) {
        // timed from the last NEW gym (place_at, the twin of the server's counted("place")): clearing doesn't restart it
        if (v.gym_key && me.home_gym_since && Date.now() - (Date.parse(me.place_at || 0) || 0) < 10 * 60e3) fail(PLACE_WAIT);
        me.home_gym_since = new Date().toISOString();
        if (v.gym_key) me.place_at = me.home_gym_since;
      }
      Object.assign(me, { home_gym: v.gym, home_gym_id: v.gym_id || null, home_gym_key: v.gym_key });
    }
    if (name != null) {
      const n = checkName(name); if (!n.ok) fail(n.reason);
      if (me.banned && n.value !== me.name) fail("Your account can't change its name right now. Contact the moderators if you think that's a mistake.");
      me.name = n.value;
    }
    if (sex_boards !== undefined) me.sex_boards = sex_boards === true;
    if (level !== undefined) { if (level && !LEVELS.some((l) => l.id === level)) fail("Pick a level."); me.level = level || null; }
    if (stats !== undefined) {
      const st = checkStats(stats); if (!st.ok) fail(st.reason); const { sex, ...rest } = st.value;
      // a one-group session needs a host in that group, after posting too (scan #59)
      if ("sex" in stats && (sex || null) !== (me.sex || null) && db.sessions.some((s) => s.host_id === me.id && s.status === "open" && Date.parse(s.starts_at) > Date.now() && !canJoinOpenTo(s.open_to, sex || null)))
        fail("You're hosting a one-group session. Change it to Everyone first.");
      me.stats = rest; if ("sex" in stats) me.sex = sex || null;
    }
    if (contact !== undefined) me.contact = String(contact || "").replace(/\s+/g, " ").trim().slice(0, 80);
    const pv = pref.value;
    if (pv.usual_times) me.usual_times = pv.usual_times;
    if (pv.asks_from) me.asks_from = pv.asks_from;
    if (pv.tz) me.tz = pv.tz;
    if (pv.onboarded && !me.onboarded_at) me.onboarded_at = new Date().toISOString();   // once: the first run never opens again
    // alerts (LK8): when they go on (or my gym changes with them on) and my home gym is a sample gym, a sample member posts
    // there a moment later and the alert arrives as the cron would send it. A real gym gets no sample posts (GC Δ L18)
    const before = { on: me.alerts_on === true, key: me.home_gym_key || "" };
    for (const k of ["alerts_on", "quiet_start", "quiet_end"]) if (pv[k] !== undefined) me[k] = pv[k];
    let note = "";
    if (me.alerts_on && (!before.on || before.key !== (me.home_gym_key || "")) && me.home_gym_key) {
      if (SAMPLE_GYMS.some((g) => g.id === me.home_gym_id)) addAuto(db, "gym_post", ALERT_HOST, null, 1.4);
      else note = "Sample members only post at sample gyms in the demo.";
    }
    db.sessions.forEach((s) => { if (s.host_id === me.id) s.host = { ...me }; });
    saveDemo(db); return note ? { me: meOut(me, db), note } : { me: meOut(me, db) };
  },
  /* how I'm feeling (slice MOOD): the server's checkMood, its 20 an hour, and a banned member may only clear it */
  async moodSave(mood) {
    const db = demo(); const me = needMe(db);
    if (mood != null && typeof mood !== "string") fail("Write how you're feeling, or leave it blank to clear it.");
    const c = checkMood(mood); if (!c.ok) fail(c.reason);
    if (c.value && me.banned) fail(BANNED);
    const now = Date.now(), recent = (me.mood_saves || []).filter((t) => now - t < 3600e3);
    if (recent.length >= 20) fail("That's a lot in a short time. Try again in an hour.");
    me.mood_saves = [...recent, now];
    Object.assign(me, { mood: c.value, mood_at: c.value ? new Date(now).toISOString() : null });
    saveDemo(db); return { me: meOut(me, db) };
  },
  async photos(id) {
    const db = demo();
    if (!db.me) return { photos: [] };
    if (blockedSet(db).has(id)) fail(CHAT_GONE);
    const self = id === db.me.id, who = personOf(db, id);
    if (!who) fail("That member isn't here.");
    seedPhotos(db); tidy(db);
    if (who.banned && !self) return { photos: [] };
    const rows = (db.photos || []).filter((p) => p.lifter_id === id && !p.deleted && (self ? p.status !== "refused" : p.status === "live" && !p.hidden))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, PHOTO.max);
    return { photos: await Promise.all(rows.map((p) => photoOut(p, self))) };
  },
  async photoAdd({ gym_id, lat, lng, accuracy, image } = {}) {
    let db = demo(); const me = needGood(db);
    if (needsName(me.name)) fail(NAME_FIRST);
    const mine = (db.presence || []).find((r) => r.lifter_id === "me"), now = Date.now();
    if (!mine || mine.hidden || !mine.gym_until || Date.parse(mine.gym_until) <= now || !mine.gym_id) fail(PHOTO_TEXT.notAtGym);
    if (mine.gym_id !== gym_id) fail(PHOTO_TEXT.wrongGym);
    let g = null;
    if (/^g[0-9a-z]{4}$/.test(String(gym_id))) { try { g = (await gymsReady()).ix.all.get(gym_id) || null; } catch (_e) { fail("The gym list didn't load. Check your connection and try again."); } }
    if (!g || g.closed) fail(PHOTO_TEXT.noPlace);
    const at = photoPlace({ lat: g.lat, lng: g.lng, label: g.label }, { lat, lng, accuracy });
    if (!at.ok) fail(at.reason);
    db = demo();
    const recent = (db.photos || []).filter((p) => p.lifter_id === "me" && Date.parse(p.created_at) > now - PHOTO.windowHours * 36e5);
    const lim = photoLimits({ kept: (db.photos || []).filter((p) => p.lifter_id === "me" && !p.deleted && p.status !== "refused").length, today: recent.length,
      refusedAts: recent.filter((p) => p.status === "refused").map((p) => p.created_at) }, now);
    if (!lim.ok) fail(lim.reason);
    if (!image || typeof image.size !== "number" || image.size > PHOTO.maxBytes || (image.type && image.type !== "image/jpeg")) fail(PHOTO_TEXT.bad);
    const id = "ph" + now.toString(36), taken = new Date(now).toISOString(), place = stampPlace(g);
    try { await putImage(id, image); } catch (_e) { fail(NO_SAVE); }
    db = demo();
    const row = { id, lifter_id: "me", gym_id, place, stamp: photoStamp(place, taken), taken_at: taken, status: "live", hidden: false, deleted: false, created_at: taken };
    (db.photos ||= []).push(row);
    saveDemo(db);
    return { photo: await photoOut(row, true), screen: "sample", message: PHOTO_TEXT.sample };
  },
  async photoDelete(id) {
    const db = demo(); needMe(db);
    const p = (db.photos || []).find((x) => x.id === id);
    if (!p || p.lifter_id !== "me" || p.deleted) fail(PHOTO_TEXT.gone);
    p.deleted = true; forgetUrl(id); await dropDemoImage(id);
    saveDemo(db); return { ok: true };
  },
  async pulse(input = {}) {
    const c = checkPresence(input); if (!c.ok) fail(c.reason);
    const set = c.value.set;
    let db = demo();
    const out = (r, me, people) => ({ now: new Date().toISOString(), code: r.code, me, people, counts: r.counts, inbox: null });
    // the sample people: stamped again once their 90 minutes are over (the same phone hours later still sees a demo with
    // people in it), and Rhea's heartbeat is refreshed on every pulse, signed in or not
    const t = Date.now();
    if (!db.presenceSeeded || !(db.presence || []).some((r) => /^h\d$/.test(r.lifter_id) && Date.parse(r.gym_until || 0) > t)) seedPresence(db, t);
    const rhea = (db.presence || []).find((r) => r.lifter_id === "h4");
    if (rhea) rhea.seen_at = new Date(t).toISOString();   // a sample who stays online while you look
    tidy(db);
    if (!db.me || db.me.banned) {
      if (db.me && (set === "online" || set === "gym" || set === "spot")) fail("Your account can't post or join right now. Contact the moderators if you think that's a mistake.");
      return out(presencePulse(presenceStore(db), db.me && (set === "hidden" || set === "away") ? "me" : null, db.me ? set : null, "", null, "", lockRules(), Date.now()), null, []);
    }
    // the gym: the server's rule (demoPlace); a new gym is 1 per 10 minutes, shared with the home gym, unless it is the
    // home gym or the one already shown
    let place = null, newPlace = false;
    if ((set === "gym" || set === "spot") && (c.value.gym || input.gym_id)) {
      place = await demoPlace({ gym: c.value.gym, gym_id: input.gym_id });
      if (!place) fail("The gym list didn't load. Check your connection and try again.");
      db = demo();
      const mine = (db.presence || []).find((r) => r.lifter_id === "me");
      if (place.gym_key !== ((mine && mine.gym_key) || "") && place.gym_key !== (db.me.home_gym_key || "")) {
        if (Date.now() - (Date.parse(db.me.place_at || 0) || 0) < 10 * 60e3) fail(PLACE_WAIT);
        newPlace = true;
      }
    }
    const now = Date.now();
    const r = presencePulse(presenceStore(db), "me", set, place ? place.gym : "", place ? place.gym_id : null, place ? place.gym_key : "", lockRules(), now);
    if (r.code === "need_gym") fail(PRESENCE_GYM);
    if (newPlace && r.code === "ok") db.me.place_at = new Date(now).toISOString();
    const viewer = { home_gym_key: db.me.home_gym_key || "", home_gym_since: db.me.home_gym_since || null, gym_key: r.me.status === "gym" || r.me.status === "spot" ? r.me.gym_key : "" };
    const rank = { spot: 0, gym: 1, online: 2 };
    const hidden = blockedSet(db);
    const people = r.people.filter((p) => !hidden.has(p.id)).map((p) => {
      const base = { id: p.id, name: shortName(p.display_name), level: p.level, mood: moodFor(db, p.id), sample: /^h\d$/.test(p.id) };
      return placeVisible(viewer, p, { connected: isConnected(db, "me", p.id), partner: sharesSoon(db, p.id, now) }, now)
        ? { ...base, status: p.status, gym: p.gym, gym_id: p.gym_id, until: p.until }
        : { ...base, status: "online", gym: "", until: null };
    }).sort((a, b) => rank[a.status] - rank[b.status] || (a.status === "online" ? a.name.localeCompare(b.name) : 0));
    tidy(db);
    const m = r.me;
    // the Sessions badge comes back with the list (my requests whose hour has come were closed by demo()'s sweep)
    const box = r.code === "slow" ? null : demoInbox(db);
    return { ...out(r, { status: m.status, gym: m.gym, gym_id: m.gym_id, until: m.until, hidden: m.hidden, picked: m.picked }, people), inbox: box && { todo: box.todo, news: box.news, bar: nowItem(box, new Date()) } };
  },
  async post(input) {
    needGood(demo());
    const place = await demoPlace(input);   // the directory may load first; the store is read after it
    const db = demo(); const me = needGood(db);
    const c = checkSession({ ...input, tz: TZ }, new Date(), place); if (!c.ok) fail(c.reason);
    hostGroup(c.value.open_to, me);
    const r = liftPost(lockStore(db), me.id, c.value, lockRules(), Date.now());
    if (r.reason === "open_exists") fail("You already have an open session. Edit or delete it to post a new one.");
    if (r.reason === "busy") busyFail(db, r.with);
    const s = db.sessions.find((x) => x.id === r.id);
    s.host = { ...me };
    if (!place) { delete s.gym_id; delete s.gym_key; }   // no directory here yet: keyed once it loads
    // sample people ask to join only a post at a sample gym, never one at a real place (GC Δ L18), and only one that takes
    // requests: on an instant post a join would lock them in without the host's say
    const sample = SAMPLE_GYMS.some((g) => g.id === s.gym_id);
    if (sample && !s.instant) for (const [who, k] of ASKERS) addAuto(db, "request", who, s.id, k);
    saveDemo(db); return { session: view(db, s, me), samples: sample };
  },
  async edit(id, input) {
    const was = demo().sessions.find((x) => x.id === id);
    const place = await demoPlace(input, was ? was.gym_id || null : null);
    const db = demo(); const me = needGood(db);
    const s = db.sessions.find((x) => x.id === id);
    if (!s || s.host_id !== me.id) fail("Only the host can edit this session.");
    const c = checkSession({ ...input, tz: s.tz || TZ }, new Date(), place); if (!c.ok) fail(c.reason);
    hostGroup(c.value.open_to, me);
    // no directory here yet: the same text is the same gym; other text is keyed once the list loads
    const same = !place && String(c.value.gym).trim().toLowerCase() === String(s.gym).trim().toLowerCase();
    const row = same ? { ...c.value, gym: s.gym, gym_id: s.gym_id, gym_key: s.gym_key } : c.value;
    const r = liftEdit(lockStore(db), id, me.id, row, lockRules(), Date.now());
    if (r.code === "busy") busyFail(db, r.with);
    if (r.code === "locked_in") {
      const list = lockedIds(db, id).map((x) => nameOf(db, x));
      const who = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] || "your partner";
      fail(`You're locked in with ${who}, so the time and place are fixed. Change the note or the spots, or call it off.`);
    }
    if (r.code === "below_locked") { const k = lockedIds(db, id).length; fail(`${k} ${k === 1 ? "person is" : "people are"} locked in. Spots can't go below that.`); }
    if (r.code !== "ok") fail(EDIT_SAYS[r.code] || "Couldn't save that.");
    if (!place && !same) { delete s.gym_id; delete s.gym_key; }
    if (s.instant || !SAMPLE_GYMS.some((g) => g.id === s.gym_id)) db.autos = (db.autos || []).filter((a) => !(a.session_id === id && a.do === "request"));
    tellDemo(db, "edit", r, s);
    saveDemo(db); return { session: view(db, s, me), closed: (r.closed || []).length };
  },
  async remove(id) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === id);
    // once it has started it stays: calling off a finished Test Day would wipe its witnessed results (scan #7)
    if (s && s.host_id === me.id && s.status === "open" && Date.parse(s.starts_at) <= Date.now()) fail(STARTED_OUT);
    const r = liftCallOff(lockStore(db), id, me.id, "host", lockRules(), Date.now());
    if (r.code === "gone") fail(GONE);
    if (r.code === "not_host") fail("Only the host can delete this session.");
    if (r.code === "started") fail(STARTED_OUT);
    if (r.code !== "ok") fail(FAILED);
    tellDemo(db, "call_off", r, s);
    db.results = db.results.filter((x) => x.session_id !== id);   // a called-off Test Day keeps no results (scan #7)
    db.autos = (db.autos || []).filter((a) => a.session_id !== id);
    saveDemo(db); return { ok: true, late: !!r.late };
  },
  /** Spot me: a request the host locks in, or in at once on an instant session (a Test Day, or under 2 hours away). seen:
   *  the start time the page showed, so a session that just moved asks first. */
  async join(id, seen) {
    const db = demo(); const me = needGood(db);
    if (needsName(me.name)) fail(NAME_FIRST);
    const s = db.sessions.find((x) => x.id === id);
    if (!s || offBoard(db, s)) fail(GONE);
    const r = liftJoin(lockStore(db), id, me.id, lockRules(), seen || null, Date.now());
    if (r.code === "busy") busyFail(db, r.with);
    if (r.code === "moved") fail(`${nameOf(db, s.host_id)} just moved this to ${whenOf(s)}. Still want it?`);
    if (r.code !== "ok") fail(JOIN_SAYS[r.code] || "Couldn't join that session.");
    tellDemo(db, "join", r, s, { locked: lockedIds(db, id).length });
    if (!r.again && r.status === "requested" && REPLY[s.host_id]) addAuto(db, REPLY[s.host_id], s.host_id, id);
    saveDemo(db); return { session: view(db, s, me), status: r.status };
  },
  /** Ask to train (SPEC 2.3, slice LK7): a listed or sample gym, or a typed one they use (their open session's), as the server's
   *  placeFrom with allow. instead_of: their ask I answer with Another time (declined with no cool-off, then mine goes back). */
  async ask(to, body = {}) {
    const db = demo(); const me = needGood(db);
    if (needsName(me.name)) fail(NAME_FIRST);
    if (!me.level) fail("Set your level first.");
    const them = personOf(db, to);
    if (!them || to === me.id) fail(to === me.id ? "That's you." : "That member isn't here.");
    if (blockedSet(db).has(to)) fail(`${nameOf(db, to)} isn't taking asks right now.`);
    const allow = db.sessions.filter((x) => x.host_id === to && x.status === "open" && x.visibility === "board" && Date.parse(x.starts_at) > Date.now()).map((x) => x.gym_key).filter(Boolean);
    const prevAsk = body.instead_of ? (db.asks || []).find((x) => x.id === body.instead_of && x.to_id === me.id && x.from_id === to) : null;
    if (prevAsk && prevAsk.gym_key) allow.push(prevAsk.gym_key);   // Another time keeps their ask's gym
    const sample = SAMPLE_GYMS.find((g) => g.id === body.gym_id);
    let place;
    if (sample) place = { gym: sample.label, gym_id: sample.id, gym_key: "id:" + sample.id };
    else {
      let d; try { d = await gymsReady(); } catch (_e) { fail("The gym list needs a connection the first time. Try again."); }
      const r = d.g.placeFrom({ gym_id: body.gym_id, gym: body.gym }, d.ix, null, allow);
      if (!r.ok) fail(r.reason);
      place = r.value;
    }
    const c = checkAsk(body, new Date(), place); if (!c.ok) fail(c.reason);
    const st = lockStore(db), rules = lockRules(), now = Date.now();
    let before = null, answered = null;
    if (body.instead_of) {
      before = (db.asks || []).find((x) => x.id === body.instead_of);
      if (!before || before.to_id !== me.id || before.from_id !== to) fail("That ask isn't yours to answer.");
      before = { ...before };
      answered = liftAskAnswer(st, before.id, me.id, "decline", rules, now, "another_time");
      if (answered.code !== "ok") askAnswerFail(db, answered, to);
    }
    const r = liftAsk(st, me.id, to, c.value, rules, now);
    if (answered) tellDemo(db, "ask_answer", answered, null, { ask: before, code: "another_time", back: r.code === "ok" });
    if (r.code === "busy") { saveDemo(db); busyFail(db, r.with); }
    const nm = nameOf(db, to);
    const SAYS = { self: "That's you.", closed: `${nm} isn't taking asks right now.`, too_new: "New accounts can ask a day after joining.",
      too_soon: "Pick a time at least 2 hours from now.", too_far: "Pick a time in the next 14 days.",
      pending: r.theirs ? `${nm} already asked you. Answer that one.` : `You've already asked ${nm.replace(/\.$/, "")}. Wait for the answer or withdraw it.`,
      cooling: `You asked ${nm} recently. Give it a few days.`, too_many: `You have ${ASK.maxPending} asks waiting. Withdraw one first.` };
    if (r.code !== "ok") { saveDemo(db); fail(SAYS[r.code] || FAILED); }
    const row = db.asks.find((x) => x.id === r.id);
    tellDemo(db, "ask", r, null, { ask: row });
    // sample people answer only an ask at a sample gym (GC Δ L18): yes, Another time (Rhea), or never (Jonah)
    if (ASK_REPLY[to] && SAMPLE_GYMS.some((g) => g.id === row.gym_id)) {
      const at = now + demoDelay();
      (db.autos ||= []).push({ id: "a" + (db.seq = (db.seq | 0) + 1), at, do: ASK_REPLY[to], who: to, ask_id: row.id });
      nextDue = Math.min(nextDue, at);
    }
    saveDemo(db); return { ask: askOut(db, row) };
  },
  /** Yes (I'm locked in with them: a private session) or no ("Can't"; code "another_time": no cool-off) to an ask to me. */
  async askRespond(id, accept, code = null) {
    const db = demo(); const me = accept ? needGood(db) : needMe(db);
    const a = (db.asks || []).find((x) => x.id === id);
    if (!a) fail("That ask is closed.");
    const before = { ...a }, cd = !accept && code === "another_time" ? "another_time" : null;
    const r = liftAskAnswer(lockStore(db), id, me.id, accept ? "accept" : "decline", lockRules(), Date.now(), cd);
    if (r.code !== "ok") { saveDemo(db); askAnswerFail(db, r, a.from_id); }
    const s = r.session_id ? db.sessions.find((x) => x.id === r.session_id) : null;
    tellDemo(db, "ask_answer", r, accept ? s : null, { ask: before, code: cd, with: shortName(me.name) });
    saveDemo(db); return { ask: askOut(db, a), session: s ? view(db, s, me) : null };
  },
  /** The asker takes it back. */
  async askWithdraw(id) {
    const db = demo(); const me = needMe(db);
    const a = (db.asks || []).find((x) => x.id === id);
    if (!a) fail("That ask is closed.");
    const before = { ...a };
    const r = liftAskAnswer(lockStore(db), id, me.id, "withdraw", lockRules(), Date.now());
    if (r.code !== "ok") askAnswerFail(db, r, a.to_id);
    tellDemo(db, "ask_answer", r, null, { ask: before });
    db.autos = (db.autos || []).filter((x) => x.ask_id !== id);
    saveDemo(db); return { ok: true };
  },
  /** The host locks a request in (my post, a sample asked). */
  async lock(id, lifter) {
    const db = demo(); const me = needGood(db);
    const row = db.partners.find((p) => p.session_id === id && p.lifter_id === lifter);
    const r = liftLock(lockStore(db), id, me.id, lifter, lockRules(), Date.now());
    const name = nameOf(db, lifter);
    const SAYS = { gone: GONE, not_host: "Only the host can lock people in.", started: "This session has already started.",
      no_request: r.why === "filled" ? "That spot is taken. Raise the spots if you want both." : `${name} isn't waiting any more.`,
      expired: "That request ran out. Requests close an hour before the start.", full: `Every spot is locked in. Raise the spots to add ${name}.`,
      busy: `${name} got locked in somewhere else for that time.` };
    if (r.code === "host_busy") busyFail(db, r.with);
    if (r.code !== "ok") fail(SAYS[r.code] || FAILED);
    const s = db.sessions.find((x) => x.id === id);
    tellDemo(db, "lock", r, s, { target: lifter, requested_at: row && row.requested_at, with: shortName(me.name) });
    saveDemo(db); return { session: view(db, s, me), closed: (r.closed || []).length };
  },
  /** "Not this time": the host passes on a request. */
  async decline(id, lifter) {
    const db = demo(); const me = needGood(db);
    if (!lifter || lifter === me.id) fail("Only the host can do that.");
    const row = db.partners.find((p) => p.session_id === id && p.lifter_id === lifter);
    const r = liftDrop(lockStore(db), id, me.id, lifter, "requested", null, lockRules(), Date.now(), true);
    if (r.code === "gone") fail(GONE);
    if (r.code === "not_host") fail("Only the host can do that.");
    if (r.code === "changed") fail(`${nameOf(db, lifter)} is already locked in.`);
    if (r.code === "no_row") fail(`${nameOf(db, lifter)} isn't waiting any more.`);
    if (r.code !== "ok") fail(FAILED);
    tellDemo(db, "decline", r, db.sessions.find((x) => x.id === id), { target: lifter, requested_at: row && row.requested_at });
    saveDemo(db); return { ok: true };
  },
  /** Withdraw my request, or Can't make it on a lock (only: what the page showed), or, with opts.lifter, the host removes a
   *  locked partner. Backing out is allowed to a banned member. Nothing changes once the session has started. */
  async cancel(id, opts = {}) {
    const db = demo(); const me = needMe(db);
    const removing = opts.lifter != null && opts.lifter !== me.id;
    const only = removing ? "locked" : opts.only === "requested" || opts.only === "locked" ? opts.only : null;
    const target = removing ? opts.lifter : me.id;
    const reason = typeof opts.reason === "string" ? opts.reason : null;
    const r = liftDrop(lockStore(db), id, me.id, target, only, removing ? null : reason, lockRules(), Date.now(), opts.late_ok === true);   // unwarned = not late-ok, as the server
    if (r.code === "gone") fail(GONE);
    if (r.code === "not_host") fail("Only the host can do that.");
    if (r.code === "no_row") fail("You're not in this session.");
    if (r.code === "started") fail(STARTED_OUT);
    if (r.code === "would_be_late") { const e = new Error("That's a late cancel now."); e.reason = e.message; e.code = "would_be_late"; throw e; }
    const s = db.sessions.find((x) => x.id === id);
    if (r.code === "changed") fail(removing ? `${nameOf(db, opts.lifter)} isn't locked in any more.` : r.was === "locked" ? `${nameOf(db, s && s.host_id)} just locked you in. If you can't make it, tap Can't make it.` : "That's already been cancelled.");
    if (r.code !== "ok") fail(FAILED);
    tellDemo(db, removing ? "remove" : "cancel", r, s, { target, reason });
    db.autos = (db.autos || []).filter((a) => !(a.session_id === id && !removing && a.who === s.host_id));   // nothing left to answer
    saveDemo(db); return { ok: true, late: !!r.late, session: s ? view(db, s, me) : null };
  },
  /** The old name for cancel (whatever my row is). */
  async leave(id, opts = {}) { return demoApi.cancel(id, opts); },
  async sessions() { const db = demo(); needMe(db); return demoInbox(db); },
  /* check-in and running late (SPEC 2.4, slice LK4): the twins of lift_checkin / lift_late, the server's sentences; a sample
     partner checks in a moment after I do (SPEC 6.1); sample people read nothing, so nobody else is told */
  async checkin(id) {
    const db = demo(); needGood(db);
    const s = db.sessions.find((x) => x.id === id);
    const r = liftCheckin(lockStore(db), id, "me", null, lockRules(), Date.now());
    if (r.code === "gone") fail("This session was called off.");
    if (r.code === "not_in") fail("You're not locked in to this session.");
    if (r.code === "closed") fail("Check-in closed 30 minutes after the start.");
    if (r.code === "early") { const e = new Error(`Check-in opens at ${fmtTime(minutesIn(new Date(r.opens_at), s.tz || TZ))}.`); e.reason = e.message; e.code = "early"; e.opens_at = r.opens_at; throw e; }
    if (!r.again) for (const who of peopleIn(db, s)) if (who !== "me" && !(db.checkins || []).some((c) => c.session_id === id && c.lifter_id === who)) addAuto(db, "checkin", who, id);
    saveDemo(db);
    return { ok: true, again: !!r.again, here: r.here, need: r.need, everyone: !!r.everyone };
  },
  async late(id, minutes) {
    const db = demo(); needGood(db);
    const r = liftLate(lockStore(db), id, "me", [5, 10, 15].includes(minutes) ? minutes : null, lockRules(), Date.now());
    const says = { bad: "Pick 5, 10 or 15 minutes.", gone: "This session was called off.", not_in: "You're not locked in to this session.", closed: "Check-in closed 30 minutes after the start.",
      early: "You can send this from 2 hours before.", here: "You're checked in already.", enough: "You've told them three times. See you there." };
    if (says[r.code]) { const e = new Error(says[r.code]); e.reason = e.message; e.code = r.code; throw e; }
    saveDemo(db);
    return { ok: true, minutes: r.minutes, sent: r.sent };
  },
  async seen() {
    const db = demo(); const me = needMe(db), at = new Date().toISOString();
    for (const x of db.notices || []) if (x.lifter_id === me.id && !x.read_at) x.read_at = at;
    saveDemo(db); return { ok: true };
  },
  async report(kind, id, reason, text) {
    const db = demo(); needMe(db);
    // what's hidden (by reports or a moderator) can't be reported back into the queue (scan #75)
    if (kind === "comment") { const c = db.comments.find((x) => x.id === id); if (!c || c.hidden) fail("That comment is gone."); }
    if (kind === "session") { const s = db.sessions.find((x) => x.id === id); if (!s || offBoard(db, s)) fail("That session is no longer on the board."); }
    if (kind === "workout") { const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone."); }
    if (kind === "message") { const m = db.messages.find((x) => x.id === id); if (!m || m.to !== db.me.id) fail("You can report messages sent to you."); }
    if (kind === "photo") { const ph = (db.photos || []).find((x) => x.id === id); if (!ph || ph.status !== "live" || ph.hidden || ph.deleted || ph.lifter_id === db.me.id || isBanned(db, ph.lifter_id) || blockedSet(db).has(ph.lifter_id)) fail("That photo is gone."); }
    if (db.reports.some((r) => r.kind === kind && r.subject === id && r.reporter === db.me.id)) return { ok: true };   // once per person
    db.reports.push({ id: "r" + Date.now(), kind, subject: id, reason, text: String(text || "").slice(0, 280), at: new Date().toISOString(), reporter: db.me.id, count: 1, status: "open" });
    // three open reports from members in good standing hide it; a banned reporter's never count (scan #63)
    const good = new Set(db.reports.filter((r) => r.status === "open" && r.kind === kind && r.subject === id && !isBanned(db, r.reporter)).map((r) => r.reporter));
    const list = { session: db.sessions, workout: db.workouts, comment: db.comments, photo: db.photos }[kind];
    const item = list && list.find((x) => x.id === id);
    if (item && good.size >= HIDE_AFTER_REPORTS) item.hidden = true;
    saveDemo(db); return { ok: true };
  },
  /* demo: there's no real calendar feed, so no link; the page still shows the once-only flow */
  async calendarLink() {
    const db = demo(); const me = needMe(db);
    if (me.feed) fail("You already have a feed link. Replace it if you need a new one (the old one stops working).");
    me.feed = true; saveDemo(db); return { url: "" };
  },
  async calendarReset() { const db = demo(); const me = needMe(db); me.feed = true; saveDemo(db); return { url: "" }; },
  async toReview() {
    const db = demo(), me = needMe(db);
    const done = new Set((db.reviews || []).filter((r) => r.from === me.id).map((r) => `${r.session_id}:${r.about}`));
    const items = db.sessions.filter((s) => s.status !== "cancelled" && reviewOpen(s.starts_at) && inSession(db, s, me.id))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
      .map((s) => ({ session: { id: s.id, focus: s.focus, gym: s.gym, date: s.date, start_min: s.start_min, tz: s.tz, starts_at: s.starts_at,
          me_here: (db.checkins || []).some((c) => c.session_id === s.id && c.lifter_id === me.id) },
        // the review gate (SPEC 4.4, the server's to_review): from the start when we both checked in, else after T + 30
        people: peopleIn(db, s).filter((id) => id !== me.id && !done.has(`${s.id}:${id}`) && reviewReady(s.starts_at, bothHere(db, s.id, me.id, id), new Date()))
          .map((id) => personOf(db, id)).filter(Boolean).map(pub) }))
      .filter((i) => i.people.length);
    return { items };
  },
  async review(sessionId, subjectId, input) {
    /* e2e only (demo mode): a slow or failing send, to check the sheet that started it is the one that answers */
    const t = typeof window !== "undefined" && window.__rvTest;
    if (t && t.delay) await new Promise((ok) => setTimeout(ok, t.delay));
    if (t && t.fail) fail(t.fail);
    const db = demo(), me = needGood(db);
    if (subjectId === me.id) fail("You can't review yourself.");
    const c = checkReview(input); if (!c.ok) fail(c.reason);
    const s = db.sessions.find((x) => x.id === sessionId);
    if (!s || s.status === "cancelled") fail("That session isn't there anymore.");
    if (!reviewOpen(s.starts_at)) fail(Date.parse(s.starts_at) > Date.now() ? "You can review once the session has started." : "Reviews close 14 days after a session.");
    const people = peopleIn(db, s);
    if (!people.includes(me.id) || !people.includes(subjectId)) fail("You can only review people you were in a session with.");
    if (!reviewReady(s.starts_at, bothHere(db, s.id, me.id, subjectId), new Date())) fail("Reviews open 30 minutes after the start, or at the start once you've both checked in.");
    if ((db.reviews || []).some((r) => r.session_id === s.id && r.from === me.id && r.about === subjectId)) fail("You've already reviewed them for this session.");
    (db.reviews ||= []).push({ id: "rv" + Date.now(), session_id: s.id, from: me.id, about: subjectId, ...c.value, hidden: false, at: new Date().toISOString() });
    // a no-show reaches the Moderate tab, as the server's lift_reports row (scan #65, #92): one per reviewer and member,
    // open again as this no-show once a moderator has closed it
    if (c.value.outcome === "no_show") {
      const had = (db.reports ||= []).find((r) => r.kind === "lifter" && r.subject === subjectId && r.reporter === me.id);
      if (!had) db.reports.push({ id: "r" + Date.now(), kind: "lifter", subject: subjectId, reason: "No-show", text: c.value.note || "", at: new Date().toISOString(), reporter: me.id, count: 1, status: "open" });
      else if (had.status !== "open") Object.assign(had, { status: "open", reason: "No-show", text: c.value.note || "", at: new Date().toISOString(), resolution: "" });
    }
    saveDemo(db);
    // the Done step's one coral (C22), as the server: Keep when an offer would go out now, or theirs waits
    const k = c.value.outcome === "no_show" || me.banned ? null : keepOf(db, subjectId);
    return { ok: true, can_keep: !!k && (canKeep(k.next) || k.next === "accept") && !blockedSet(db).has(subjectId) };
  },
  async reviewHide(id) {
    const db = demo(), me = needMe(db);
    const r = (db.reviews || []).find((x) => x.id === id);
    if (!r || r.about !== me.id) fail("You can only hide reviews about you.");
    r.hidden = true; saveDemo(db); return { ok: true };
  },
  async reviewsWall() {
    const db = demo();
    return { reviews: (db.reviews || []).filter((r) => r.outcome !== "no_show" && !r.hidden && r.note).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 24).map((r) => {
      const a = personOf(db, r.from) || { id: r.from, name: "Member" }, b = personOf(db, r.about) || { id: r.about, name: "Member" };
      return { from: pub(a), about: pub(b), outcome: r.outcome, tags: r.tags, note: r.note, at: r.at, sample: !!r.sample };
    }) };
  },
  async member(id) { const db = demo(); if (db.me && blockedSet(db).has(id)) fail(CHAT_GONE); const m = memberOf(db, id); if (!m) fail("That member isn't here."); return { member: m }; },
  /** Keep as partner (G7), as the server's keep: after training together only; an offer, or a yes to theirs. No note. */
  async keep(id) {
    const db = demo(); const me = needGood(db);
    if (needsName(me.name)) fail(NAME_FIRST);
    if (id === me.id) fail("That's you.");
    if (!db.members[id] || db.members[id].banned || blockedSet(db).has(id)) fail(CHAT_GONE);
    const k = keepOf(db, id);
    if (k.next === "not_trained") fail(KEEP_NOT_TRAINED);
    if (k.next === "answered") fail(KEEP_ANSWERED);
    let now = null;
    const at = new Date().toISOString();
    if (k.next === "insert") { db.links.push({ from: me.id, to: id, status: "pending", note: "", session_id: k.shared.id, at }); now = "pending"; }
    else if (k.next === "reuse") { Object.assign(k.row, { from: me.id, to: id, status: "pending", note: "", session_id: k.shared.id, ended: false, at }); now = "pending"; }
    else if (k.next === "accept") { Object.assign(k.row, { status: "accepted", ended: false, responded: at }); now = "accepted"; }
    if (now) tellDemo(db, "keep", { code: "ok", now }, null, { me: "me", other: id, shared: k.shared });
    if (now === "pending" && KEEPS_BACK.has(id)) {
      const due = Date.now() + demoDelay(1);
      (db.autos ||= []).push({ id: "a" + (db.seq = (db.seq | 0) + 1), at: due, do: "keep_back", who: id });
      nextDue = Math.min(nextDue, due);
    }
    saveDemo(db);
    const l = linkOf(db, me.id, id);
    return { member: memberOf(db, id), now: l && l.status === "accepted" ? "accepted" : "pending" };
  },
  /** The old Connect, for one release: an alias of keep that ignores the note (no cold requests, scan #14). */
  async connect(id) { return demoApi.keep(id); },
  async respond(id, accept) {
    const db = demo(); const me = needMe(db);
    if (blockedSet(db).has(id)) fail(CHAT_GONE);
    const link = db.links.find((l) => l.from === id && l.to === me.id && l.status === "pending");
    if (!link) fail("That request is gone.");
    if (accept && me.banned) fail(BANNED);   // a banned member may decline, never accept (GC-S17)
    link.status = accept ? "accepted" : "declined"; link.responded = new Date().toISOString();
    if (accept) tellDemo(db, "keep", { code: "ok", now: "accepted" }, null, { me: "me", other: id });
    saveDemo(db); return { member: memberOf(db, id) };
  },
  /** Cancel my request (withdrawn) or end a connection (ended). Nothing is deleted and nobody is told. */
  async disconnect(id) {
    const db = demo(); const me = needMe(db); const l = linkOf(db, me.id, id);
    if (l && l.status === "accepted") l.status = "ended";
    else if (l && l.status === "pending" && l.from === me.id) l.status = "withdrawn";
    else if (l && l.status === "declined" && l.from === me.id) l.ended = true;
    saveDemo(db); return { ok: true };
  },
  async connections() {
    const db = demo(); const me = needMe(db);
    const all = db.links.filter((l) => l.from === me.id || l.to === me.id).map((l) => memberOf(db, l.from === me.id ? l.to : l.from)).filter(Boolean);
    return { incoming: all.filter((m) => m.connection === "incoming"), outgoing: all.filter((m) => m.connection === "outgoing"), connected: all.filter((m) => m.connection === "connected") };
  },

  /* ── training ── */
  async logWorkout(input) {
    const db = demo(); const me = needMe(db);
    if (me.banned) fail("Your account can't post right now.");
    const c = checkWorkout(input, { tz: TZ }); if (!c.ok) fail(c.reason);
    const bad = c.value.with.find((id) => !isConnected(db, me.id, id)); if (bad) fail("You can tag people you're connected with.");
    const history = db.workouts.filter((w) => w.author === me.id);
    const w = { id: "mw" + Date.now(), author: me.id, ...c.value, created_at: new Date().toISOString() };
    w.prs = findPRs(w, history);
    w.flags = flagsFor(w, history, { sex: me.sex, weight_kg: (me.stats || {}).weight_kg });
    const patch = statsFrom(w, me.stats || {});
    if (Object.keys(patch).length) me.stats = { ...(me.stats || {}), ...patch };
    db.workouts.push(w); saveDemo(db);
    return { workout: workoutView(db, w), prs: w.prs, stats: patch, me: meOut(me, db) };
  },
  async deleteWorkout(id) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id); if (!w || w.author !== me.id) fail("Only you can delete your workout.");
    db.workouts = db.workouts.filter((x) => x !== w); db.comments = db.comments.filter((c) => c.wid !== id); delete db.spots[id];
    saveDemo(db); return { ok: true };
  },
  /* a page of the feed, newest logged first; `next` goes back as `before` for the page after (null at the end), as on the server */
  async feed(scope = "all", { limit, before } = {}) {
    const db = demo(); const me = db.me; const n = feedLimit(limit), cur = before == null ? null : feedCursor(before);
    if (before != null && !cur) fail("That page of the feed doesn't exist.");
    let list = db.workouts.filter((w) => canSee(db, w));
    if (scope === "mine") list = me ? list.filter((w) => w.author === me.id || (w.with || []).includes(me.id)) : [];
    else if (scope === "connections") list = me ? list.filter((w) => w.author === me.id || isConnected(db, me.id, w.author)) : [];
    list = list.filter((w) => !cur || w.created_at < cur.at || (w.created_at === cur.at && w.id < cur.id))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id < b.id ? 1 : -1));
    const page = list.slice(0, n);
    return { workouts: page.map((w) => workoutView(db, w)), next: list.length > n ? { at: page[n - 1].created_at, id: page[n - 1].id } : null };
  },
  async comments(id) {
    const db = demo(); const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    const me = db.me;
    return { comments: db.comments.filter((c) => c.wid === id && !c.hidden && (c.author === (me && me.id) || !isBanned(db, c.author))).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((c) => ({
      id: c.id, body: c.body, created_at: c.created_at, author: pub(personOf(db, c.author) || { id: c.author, name: "Member" }),
      mine: !!me && c.author === me.id, can_delete: !!me && (c.author === me.id || w.author === me.id) })) };
  },
  async spot(id, on) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    if (w.author === me.id) fail("You can't spot your own workout.");
    const list = (db.spots[id] ||= []);
    if (on && !list.includes(me.id)) list.push(me.id);
    if (!on) db.spots[id] = list.filter((x) => x !== me.id);
    saveDemo(db); return { spots: db.spots[id].length, spotted: !!on };
  },
  async comment(id, body) {
    const db = demo(); const me = needMe(db);
    if (me.banned) fail("Your account can't post right now.");
    const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    const c = checkComment(body, WLIMITS.comment, { contact: true }); if (!c.ok) fail(c.reason);
    db.comments.push({ id: "mc" + Date.now(), wid: id, author: me.id, body: c.value, created_at: new Date().toISOString() });
    saveDemo(db); return { ok: true };
  },
  async deleteComment(id) {
    const db = demo(); const me = needMe(db);
    const c = db.comments.find((x) => x.id === id); const w = c && db.workouts.find((x) => x.id === c.wid);
    if (!c || (c.author !== me.id && (!w || w.author !== me.id))) fail("You can delete your own comments, and comments on your workouts.");
    db.comments = db.comments.filter((x) => x !== c); saveDemo(db); return { ok: true };
  },
  async progress() {
    const db = demo(); const me = needMe(db);
    return { workouts: db.workouts.filter((w) => w.author === me.id).sort(newest).map((w) => workoutView(db, w)) };
  },
  async memberWorkouts(id) {
    const db = demo();
    if (id !== (db.me && db.me.id) && isBanned(db, id)) return { workouts: [] };   // a banned member's workouts aren't served (scan #47)
    return { workouts: db.workouts.filter((w) => w.author === id && canSee(db, w)).sort(newest).slice(0, 30).map((w) => workoutView(db, w)) };
  },
  /** kind: maxes | week | consistency | connections. opts: { metric, event, sex, gym } */
  async leaderboard(kind = "maxes", opts = {}) {
    const db = demo(); const me = db.me; const today = todayIn(TZ), start = weekStart(today);
    const ok = (p) => p && !p.banned && (!opts.sex || (p.sex === opts.sex && onSexBoard(p)));   // opt-in only (scan #21)
    const row = (p, value, extra = {}) => ({ member: pub(p), me: !!me && p.id === me.id, sample: p.id !== "me", value, ...extra });
    const everyone = [...Object.values(db.members), ...(me ? [me] : [])];
    if (kind === "maxes") {
      const event = opts.event || "total";
      const gone = (r) => { const s = db.sessions.find((x) => x.id === r.session_id); return !!s && !!s.hidden; };   // a Test Day taken down counts for nothing
      const res = db.results.filter((r) => r.status === "confirmed" && !gone(r) && (!opts.gym || r.gym === opts.gym));
      const rows = maxesBoard(res, event).map((r) => ({ r, p: personOf(db, r.lifter_id) })).filter(({ p }) => ok(p)).map(({ r, p }) => row(p, r.score, r));
      return { rows, gyms: [...new Set(db.results.filter((r) => r.status === "confirmed").map((r) => r.gym))].sort(), week_start: start };
    }
    if (kind === "week") {
      const metric = opts.metric || "volume_bw";
      const rows = everyone.filter(ok).map((p) => row(p, boardScore(db.workouts.filter((w) => w.author === p.id && w.done_on >= start && !w.hidden && !w.rejected && w.visibility === "everyone" && (w.confirmed || []).length), metric, (p.stats || {}).weight_kg),
        { noWeight: metric === "volume_bw" && !(p.stats || {}).weight_kg })).filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
      return { rows, week_start: start };
    }
    if (kind === "consistency") {
      const rows = everyone.filter(ok).map((p) => row(p, trainingDays(db.workouts.filter((w) => w.author === p.id && w.visibility === "everyone" && countsOnBoards({ ...w, verified: (w.confirmed || []).length })), today)))
        .filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
      return { rows, week_start: start };
    }
    if (!me) return { rows: [], week_start: start };
    const metric = opts.metric || "volume_bw";
    const rows = everyone.filter((p) => ok(p) && (p.id === me.id || isConnected(db, me.id, p.id))).map((p) => {
      const ws = db.workouts.filter((w) => w.author === p.id && w.done_on >= start && w.visibility !== "only_me" && countsOnBoards({ ...w, verified: (w.confirmed || []).length }));
      return row(p, boardScore(ws, metric, (p.stats || {}).weight_kg), { noWeight: metric === "volume_bw" && !(p.stats || {}).weight_kg });
    }).filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
    return { rows, week_start: start };
  },

  /* ── verification ── */
  async confirmWorkout(id) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id);
    if (!w || !(w.with || []).includes(me.id) || w.author === me.id || w.visibility === "only_me") fail("Only a partner tagged on this workout can confirm it.");
    if (w.rejected) fail("A moderator kept this workout off the boards.");
    if (!isConnected(db, me.id, w.author)) fail("You can confirm workouts for people you're connected with.");
    if ((w.confirmed || []).includes(me.id)) return { workout: workoutView(db, w) };
    const month = w.done_on.slice(0, 7);
    const used = db.workouts.filter((x) => x.author === w.author && x.done_on.slice(0, 7) === month && (x.confirmed || []).includes(me.id)).length;
    if (used >= PAIR_CAP) fail(`You've confirmed ${PAIR_CAP} of ${shortName(personOf(db, w.author).name)}'s workouts this month. The limit keeps the boards honest.`);
    (w.confirmed ||= []).push(me.id); saveDemo(db);
    return { workout: workoutView(db, w) };
  },
  async toConfirm() {
    const db = demo(); const me = needMe(db);
    const since = addDays(todayIn(TZ), -14);
    const workouts = db.workouts.filter((w) => w.done_on >= since && w.author !== me.id && (w.with || []).includes(me.id) && !(w.confirmed || []).includes(me.id) && w.visibility !== "only_me" && !w.rejected && !w.hidden).map((w) => workoutView(db, w));
    const mineIn = new Set(myTestDays(db, me.id).map((s) => s.id));   // the same window as the Test Day list (scan #12)
    const results = db.results.filter((r) => r.status === "pending" && mineIn.has(r.session_id) && r.lifter_id !== me.id && r.entered_by !== me.id).length;
    return { workouts, results };
  },
  /** Test Days you hosted or joined that have started (last 14 days), with attendees and results. */
  async testDays() {
    const db = demo(); const me = needMe(db);
    const list = myTestDays(db, me.id);
    return { testDays: list.sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map((s) => testDayView(db, s)) };
  },
  async recordResult(sessionId, input) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === sessionId);
    if (!s || s.focus !== TEST_DAY || s.host_id !== me.id) fail("Only the host records Test Day results.");
    if (s.hidden) fail("That Test Day was called off.");
    if (Date.parse(s.starts_at) > Date.now()) fail("Record results once the Test Day has started.");
    if (Date.now() - Date.parse(s.starts_at) > 7 * 864e5) fail("Results can be added for 7 days after a Test Day.");
    if (!inSession(db, s, input.lifter_id)) fail("Pick someone who was at this Test Day.");
    const c = checkResult(input); if (!c.ok) fail(c.reason);
    const r = { id: "r" + Date.now(), session_id: s.id, lifter_id: input.lifter_id, ...c.value, gym: s.gym, done_on: s.date, entered_by: me.id, confirmed_by: null, status: "pending" };
    db.results = db.results.filter((x) => !(x.session_id === s.id && x.lifter_id === r.lifter_id && x.event === r.event && x.status !== "confirmed"));
    db.results.push(r); saveDemo(db);
    // demo: another sample attendee confirms after a moment, so you can see the whole flow
    const witness = peopleIn(db, s).map((id) => personOf(db, id)).find((p) => p && p.id !== me.id && p.id !== r.lifter_id && db.members[p.id]);
    if (witness) setTimeout(() => { const d = demo(); const x = d.results.find((y) => y.id === r.id); if (x && x.status === "pending") { settleResult(d, x, witness.id); tidy(d); document.dispatchEvent(new CustomEvent("spotme:results")); } }, 2500);
    return { testDay: testDayView(db, s) };
  },
  async removeResult(id) {
    const db = demo(); const me = needMe(db);
    const r = db.results.find((x) => x.id === id);
    if (!r || r.entered_by !== me.id || r.status === "confirmed") fail("You can remove results you entered that aren't confirmed yet.");
    db.results = db.results.filter((x) => x !== r); saveDemo(db); return { ok: true };
  },
  async confirmResult(id) {
    const db = demo(); const me = needMe(db);
    const r = db.results.find((x) => x.id === id);
    const s = r && db.sessions.find((x) => x.id === r.session_id);
    if (!r || !s || !inSession(db, s, me.id)) fail("Only someone who was at the Test Day can confirm.");
    if (s.hidden) fail("That Test Day was called off.");
    if (r.lifter_id === me.id) fail("Someone else has to confirm your own result.");
    if (r.entered_by === me.id) fail("Another attendee has to confirm the results you entered.");
    if (r.status !== "pending") return { ok: true, status: r.status };
    settleResult(db, r, me.id); saveDemo(db);
    return { ok: true, status: r.status };
  },
  async inbox() {
    // partner threads only (an accepted connection), a blocked pair never (the server's inbox)
    const db = demo(); const me = needMe(db);
    const threads = new Map(), hidden = blockedSet(db);
    for (const m of db.messages) {
      if (m.from !== me.id && m.to !== me.id) continue;
      const other = m.from === me.id ? m.to : m.from;
      if (!isConnected(db, me.id, other) || hidden.has(other)) continue;
      const t = threads.get(other) || { member: pub(personOf(db, other) || { id: other, name: "Member" }), unread: 0, last: null };
      if (!t.last || m.at > t.last.at) t.last = { body: m.body, at: m.at, mine: m.from === me.id };
      if (m.to === me.id && !m.read) t.unread++;
      threads.set(other, t);
    }
    const list = [...threads.values()].sort((a, b) => b.last.at.localeCompare(a.last.at));
    return { threads: list, unread: list.reduce((n, t) => n + t.unread, 0) };
  },
  async thread(id) {
    const db = demo(); const me = needMe(db);
    const them = id !== me.id && personOf(db, id);
    if (!them) fail(CHAT_GONE);
    const f = demoChat(db, id);
    if (f.theirs) fail(CHAT_GONE);
    const all = pairMsgs(db, id), st = demoState(f, all, id);
    const readable = f.partner || !!f.chat || (!!f.mine && Date.now() < Date.parse(f.mine.created_at) + CHAT.readDays * 864e5);
    const shown = readable ? all.slice(-200) : [];
    shown.forEach((m) => { if (m.to === me.id) m.read = true; });
    saveDemo(db);
    const s0 = f.chat ? f.chat.session : null;
    const kn = !f.partner && !f.mine && !me.banned && s0 ? keepOf(db, id).next : "";   // the server's thread: Keep in a chat after training
    return { member: { ...pub(them), sample: id !== "me" }, connected: f.partner, mode: st.mode, can_type: st.can_type && !me.banned, wait: st.wait, full: st.full, closes_at: st.closes_at,
      session: s0 ? { id: s0.id, focus: s0.focus, date: s0.date, start_min: s0.start_min, tz: s0.tz, starts_at: s0.starts_at } : null, can_keep: canKeep(kn) || kn === "accept", blocked: !!f.mine, quick: QUICK,
      messages: shown.map((m) => ({ id: m.id, body: m.body, at: m.at, mine: m.from === me.id, quick: m.quick || null })) };
  },
  /** body: typed words, or { quick: id } for a quick reply (the server writes its text). */
  async send(id, body) {
    const db = demo(); const me = needGood(db);
    if (needsName(me.name)) fail(NAME_FIRST);
    const them = id !== me.id && personOf(db, id);
    if (!them) fail(CHAT_CLOSED);
    const f = demoChat(db, id), all = pairMsgs(db, id), st = demoState(f, all, id);
    if (st.mode === "closed") fail(CHAT_CLOSED);
    const name = shortName(them.name);
    const quick = body && typeof body === "object" ? String(body.quick ?? "") : null;
    let text = "";
    if (quick != null) { text = quickText(quick) || ""; if (!text) fail("Pick one of the quick replies."); }
    if (st.wait) fail(`Wait for ${name} to answer.`);
    if (st.full) fail("That's the limit for this chat. Pick it up at the gym.");
    if (quick == null) {
      if (st.mode === "session" && !st.can_type) fail(`Quick replies until ${name} answers.`);
      const c = checkComment(body, st.mode === "partner" ? CHAT.partnerMax : CHAT.sessionMax); if (!c.ok) fail(c.reason);
      const hit = st.mode === "session" ? contactIn(c.value) : "";
      if (hit) fail(`Take out "${hit}". Contact details are for partners you keep.`);
      text = c.value;
    }
    const m = { id: "msg" + Date.now(), from: me.id, to: id, body: text, quick, session_id: st.mode === "session" ? f.chat.session.id : null, at: new Date().toISOString(), read: false };
    db.messages.push(m); saveDemo(db);
    if (db.members[id]) { if (st.mode === "session") sampleChip(id); else demoReply(db, id); }
    return { message: { id: m.id, body: m.body, at: m.at, mine: true, quick } };
  },
  /** Block (G6): silent, through the twin the server runs; what it released goes to sample people (who read nothing). */
  async block(id) {
    const db = demo(); const me = needMe(db);
    if (id === me.id) fail("That's you.");
    if (!personOf(db, id) || (db.blocks || []).some((b) => b.blocker_id === id && b.blocked_id === me.id)) fail(CHAT_GONE);
    const r = liftBlock(lockStore(db), me.id, id, Date.now());
    const l = linkOf(db, me.id, id);   // the demo's own connection rows (lift_connections on the server)
    if (l && (l.status === "accepted" || l.status === "pending")) { l.status = l.status === "accepted" ? "ended" : "withdrawn"; l.ended = true; }
    saveDemo(db);
    return { ok: true, again: !!r.again };
  },
  async unblock(id) {
    const db = demo(); const me = needMe(db);
    db.blocks = (db.blocks || []).filter((b) => !(b.blocker_id === me.id && b.blocked_id === id));
    saveDemo(db); return { ok: true };
  },
  async blocks() {
    const db = demo(); const me = needMe(db);
    return { blocks: (db.blocks || []).filter((b) => b.blocker_id === me.id && personOf(db, b.blocked_id)).sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((b) => ({ ...pub(personOf(db, b.blocked_id)), at: b.created_at, sample: b.blocked_id !== "me",
        chat: pairMsgs(db, b.blocked_id).length > 0 && Date.now() < Date.parse(b.created_at) + CHAT.readDays * 864e5 })) };   // as the server's blocks
  },
  async saveSettings({ email_ok }) {
    const db = demo(); const me = needMe(db);
    me.email_ok = !!email_ok; saveDemo(db); return { me: meOut(me, db) };
  },
  async deleteAccount() {
    const db = demo(); const me = needMe(db);
    liftRelease(lockStore(db), me.id, lockRules(), Date.now());   // what the server runs first (its notices go to sample people)
    db.sessions = db.sessions.filter((s) => s.host_id !== me.id);
    db.partners = (db.partners || []).filter((p) => p.lifter_id !== me.id && db.sessions.some((s) => s.id === p.session_id));
    db.notices = []; db.autos = [];
    db.workouts = db.workouts.filter((w) => w.author !== me.id);
    db.comments = db.comments.filter((c) => c.author !== me.id);
    for (const k of Object.keys(db.spots)) db.spots[k] = db.spots[k].filter((x) => x !== me.id);
    db.messages = db.messages.filter((m) => m.from !== me.id && m.to !== me.id);
    db.results = db.results.filter((r) => r.lifter_id !== me.id);
    db.links = db.links.filter((l) => l.from !== me.id && l.to !== me.id);
    db.blocks = (db.blocks || []).filter((b) => b.blocker_id !== me.id && b.blocked_id !== me.id);
    db.photos = (db.photos || []).filter((p) => p.lifter_id !== me.id); await dropDemoImages();   // their gym photos, images too (slice PHOTO)
    db.me = null; saveDemo(db); return { ok: true };
  },
  /** Demo only: six weeks of sample training in your name, so the charts have something to show. */
  async demoHistory() {
    const db = demo(); const me = needMe(db);
    const st = { weight_kg: 80, bench: 90, squat: 120, deadlift: 150, curl: 16, mile: 510, cardio: 45, ...(me.stats || {}) };
    const t = sampleTraining({ me: { id: "me", level: me.level || "intermediate", sex: me.sex, stats: st } }, new Date());
    db.workouts = db.workouts.filter((w) => !(w.author === "me" && w.sample));
    db.workouts.push(...t.workouts.map((w) => ({ ...w, id: "mh-" + w.id, gym: w.gym || "", sample: true, with: [] })));
    saveDemo(db); return { ok: true };
  },
  /** Demo only: try the moderator tools with sample reports. */
  async demoModerator(on) {
    const db = demo(); const me = needMe(db);
    me.role = on ? "moderator" : "member";
    if (on && !db.reports.some((r) => r.status === "open")) db.reports.push(...sampleReports(db));
    // and one flagged workout and one flagged Test Day result to review
    if (on && !db.workouts.some((w) => w.id === "w-flag")) {
      db.workouts.push({ id: "w-flag", author: "h3", sample: true, title: "Huge day??", done_on: todayIn(TZ), tz: TZ, gym: SR, visibility: "everyone", with: [], confirmed: [], notes: "Sample: new deadlift PR",
        lifts: [{ ex: "deadlift", sets: [{ reps: 3, kg: 300 }] }], cardio: [], duration_min: 50, prs: [], created_at: new Date().toISOString(), flags: [{ ex: "deadlift", why: "above_elite", value: 330, limit: 324 }] });
      db.results.push({ id: "tr-flag", session_id: "past-x", lifter_id: "h6", event: "bench", value: 140, bodyweight_kg: 66, gym: SR, done_on: addDays(todayIn(TZ), -4), entered_by: "h1", confirmed_by: "h3", status: "flagged", sample: true });
    }
    saveDemo(db); return { me: meOut(me, db) };
  },
  async modFlags() {
    const db = demo(); needMod(db);
    const workouts = db.workouts.filter((w) => (w.flags || []).length && !(w.confirmed || []).length && !w.cleared && !w.rejected).map((w) => workoutView(db, w));
    const results = db.results.filter((r) => r.status === "flagged").map((r) => ({ id: r.id, event: r.event, value: r.value, bodyweight_kg: r.bodyweight_kg, gym: r.gym, done_on: r.done_on,
      member: pub(personOf(db, r.lifter_id) || { id: r.lifter_id, name: "Member" }), confirmed_by: pub(personOf(db, r.confirmed_by) || { id: r.confirmed_by, name: "Member" }) }));
    return { workouts, results };
  },
  async modClear(type, id, ok) {
    const db = demo(); needMod(db);
    if (type === "workout") { const w = db.workouts.find((x) => x.id === id); if (!w) fail("That workout is gone."); if (ok) w.cleared = true; else w.rejected = true; }
    else { const r = db.results.find((x) => x.id === id); if (!r) fail("That result is gone."); r.status = ok ? "confirmed" : "rejected"; if (ok) raiseFromResult(personOf(db, r.lifter_id), r); }
    saveDemo(db); return { ok: true };
  },
  async modReports() {
    const db = demo(); needMod(db);
    const open = db.reports.filter((r) => r.status === "open");
    return { reports: open.map((r) => ({ id: r.id, kind: r.kind, reason: r.reason, text: r.text || "", at: r.at, count: open.filter((x) => x.kind === r.kind && x.subject === r.subject).length,
      reporter: pub(personOf(db, r.reporter) || { id: r.reporter, name: "Member" }), subject: reportSubject(db, r) })).sort((a, b) => b.at.localeCompare(a.at)) };
  },
  async modResolve(id, { outcome, hide, ban, note }) {
    const db = demo(); needMod(db);
    const r = db.reports.find((x) => x.id === id); if (!r) fail("That report is gone.");
    const sub = reportSubject(db, r);
    const list = { session: db.sessions, workout: db.workouts, comment: db.comments, photo: db.photos }[r.kind];
    const item = list && list.find((x) => x.id === r.subject);
    // a moderator taking a session down ends it for everyone in it and tells them (S6b); three reports only hid it (S6a)
    if (item && hide && r.kind === "session") {
      const res = liftCallOff(lockStore(db), item.id, null, "removed", lockRules(), Date.now());
      item.hidden = true; item.hidden_at = item.hidden_at || new Date().toISOString();
      tellDemo(db, "call_off", res, item, { me: null, why: "taken_down" });
      db.autos = (db.autos || []).filter((a) => a.session_id !== item.id);
    } else if (item && hide) item.hidden = true;
    else if (hide && r.kind === "user" && personOf(db, r.subject)) Object.assign(personOf(db, r.subject), { mood: null, mood_at: null });   // a reported mood (slice MOOD)
    // Dismiss puts back what the reports hid (scan #53), never what a moderator took down (scan #75)
    else if (item && outcome === "dismissed" && !db.reports.some((x) => x.kind === r.kind && x.subject === r.subject && x.status === "actioned")) item.hidden = false;
    // a ban releases everything the member had ahead of them, as the server's lift_release (scan #9, #47, #76)
    if (ban && sub && sub.member && db.members[sub.member.id]) {
      const who = sub.member.id;
      db.members[who].banned = true;
      tellDemo(db, "release", liftRelease(lockStore(db), who, lockRules(), Date.now()), null, { me: who });
      db.autos = (db.autos || []).filter((a) => a.who !== who);
    }
    // one decision closes every open report on the same thing
    db.reports.forEach((x) => { if (x.status === "open" && x.kind === r.kind && x.subject === r.subject) { x.status = outcome === "dismissed" ? "dismissed" : "actioned"; x.resolution = String(note || "").slice(0, 200); } });
    saveDemo(db); return { ok: true };
  },
};

const liveApi = {
  board: () => call("board"),
  saveProfile: (p) => call("profile_save", p),
  moodSave: (mood) => call("mood_save", { mood }),
  post: (s) => call("post", { session: { ...s, tz: TZ } }),
  edit: (id, s) => call("edit", { id, session: s }),
  remove: (id) => call("delete", { id }),
  // seen: the start time the page showed, so a session the host just moved answers "moved" instead of a silent request
  join: (id, seen) => call("join", seen ? { id, seen } : { id }),
  leave: (id, opts = {}) => call("leave", { id, ...opts }),
  // the lock-in (SPEC 3.2, slice LK2b): the host locks a request in or passes; cancel withdraws a request, says "Can't make
  // it" on a lock (only: what the page showed), or with `lifter` removes a partner. Their demo twins arrive in LK2c.
  lock: (id, lifter) => call("lock", { id, lifter }),
  decline: (id, lifter) => call("decline", { id, lifter }),
  cancel: (id, opts = {}) => call("cancel", { id, ...opts }),
  sessions: () => call("sessions"),
  checkin: (id) => call("checkin", { id }),
  late: (id, minutes) => call("late", { id, minutes }),
  seen: () => call("seen"),
  calendarLink: () => call("calendar_link"),
  calendarReset: () => call("calendar_reset"),
  member: (id) => call("member", { id }),
  ask: (to, body = {}) => call("ask", { ...body, to }),
  askRespond: (id, accept, code = null) => call("ask_respond", { id, accept: !!accept, ...(code ? { code } : {}) }),
  askWithdraw: (id) => call("ask_withdraw", { id }),
  keep: (id) => call("keep", { id }),
  connect: (id) => call("keep", { id }),
  respond: (id, accept) => call("respond", { id, accept }),
  disconnect: (id) => call("disconnect", { id }),
  connections: () => call("connections"),
  toReview: () => call("to_review"),
  review: (sessionId, subjectId, r) => call("review", { session_id: sessionId, subject_id: subjectId, ...r }),
  reviewHide: (id) => call("review_hide", { id }),
  reviewsWall: () => call("reviews_wall"),
  pulse: (p = {}) => call("pulse", p),
  logWorkout: (w) => call("log_workout", { workout: { ...w, tz: TZ } }, "spotme-train"),
  deleteWorkout: (id) => call("delete_workout", { id }, "spotme-train"),
  feed: (scope, { limit, before } = {}) => call("feed", { scope, limit, before }, "spotme-train"),
  comments: (id) => call("comments", { id }, "spotme-train"),
  spot: (id, on) => call("spot", { id, on }, "spotme-train"),
  comment: (id, body) => call("comment", { id, body }, "spotme-train"),
  deleteComment: (id) => call("delete_comment", { id }, "spotme-train"),
  progress: () => call("progress", {}, "spotme-train"),
  memberWorkouts: (id) => call("member_workouts", { id }, "spotme-train"),
  leaderboard: (kind, opts) => call("leaderboard", { kind, ...opts, tz: TZ }, "spotme-train"),
  confirmWorkout: (id) => call("confirm_workout", { id }, "spotme-train"),
  toConfirm: () => call("to_confirm", {}, "spotme-train"),
  testDays: () => call("test_days", {}, "spotme-train"),
  recordResult: (session_id, r) => call("record_result", { session_id, ...r }, "spotme-train"),
  removeResult: (id) => call("remove_result", { id }, "spotme-train"),
  confirmResult: (id) => call("confirm_result", { id }, "spotme-train"),
  modFlags: () => call("mod_flags", {}, "spotme-train"),
  modClear: (type, id, ok) => call("mod_clear", { type, id, ok }, "spotme-train"),
  inbox: () => call("inbox", {}, "spotme-train"),
  thread: (id) => call("thread", { id }, "spotme-train"),
  send: (id, body) => call("send", body && typeof body === "object" ? { id, quick: body.quick } : { id, body }, "spotme-train"),
  block: (id) => call("block", { id }),
  unblock: (id) => call("unblock", { id }),
  blocks: () => call("blocks"),
  saveSettings: (p) => call("settings_save", p, "spotme-train"),
  deleteAccount: () => call("delete_account", {}, "spotme-train"),
  modReports: () => call("mod_reports", {}, "spotme-train"),
  modResolve: (id, p) => call("mod_resolve", { id, ...p }, "spotme-train"),
  // gym photos (slice PHOTO): the image goes as base64 JPEG; the server strips it, stamps it and screens it
  photos: (id) => call("photos", { id }),
  photoAdd: async ({ gym_id, lat, lng, accuracy, image }) => call("photo_add", { gym_id, lat, lng, accuracy, image: await blobB64(image) }),
  photoDelete: (id) => call("photo_delete", { id }),
};
/** A Blob as base64 (no data: prefix). */
function blobB64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
liveApi.report = (kind, id, reason, text) => call("report", { kind, id, reason, text }, kind === "session" || kind === "user" ? "spotme" : "spotme-train");

export const api = LIVE ? liveApi : demoApi;
export const signedIn = () => (LIVE ? (adopt(), !!auth) : !!(store.get(DEMO_KEY) || {}).me);
export const viewerTz = TZ;
