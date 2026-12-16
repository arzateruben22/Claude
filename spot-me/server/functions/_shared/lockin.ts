// Spot Me: the thin layer between the edge functions and the lock-in SQL (SPEC 3, slice LK2b).
//
//   lift(db, fn, args)   calls one of the lift_* functions with lockRules() as p_rules (the numbers live in levels.js)
//   tell(db, rows)       writes notices (noticesFor's rows) one at a time; a duplicate key means that person was already
//                        told, so a retry, a double tap or a second tab tells nobody twice (scan #84, #85). A new notice
//                        whose kind has an email goes out at once and is stamped emailed_at first (the claim), so one
//                        notice is one email at most. A joined or partner_out email goes once per person per session
//                        (sent_messages), so a join/cancel loop emails the host once each. Quiet hours and the held mail
//                        arrive with the 10-minute cron (LK8).
//   lockedIds(db, id)    the people locked in to a session (never a waiting or declined requester)
//   lockedSessionIds     the sessions a member is locked in to
//   release(db, id)      lift_release for a member being banned or deleting their account, and its notices (LK3): the
//                        people in their sessions are told while the member's name can still be read
//   takeDown(db, id)     a moderator takes a session down: lift_call_off('removed'), and everyone in it is told
//   keepFacts(db, a, b)  keep as partner (G7): the pair's connection row, the newest session both committed to that has
//                        started (sharedSession), what keep would do (keepNext) and whether a session chat is live
//   refreshRely(db, id)  recounts one member's commitments (commitsOf, reliability, showsUp in levels.js) and writes
//                        lifters.shows_up (the only fact that ever leaves the server) and lifters.rely (moderators only)
//
// No edge code writes lift_partners, session_checkins, session_late, lift_asks or lifter_presence directly (I9): only the
// SQL functions do. test-lockin.mjs greps for it.

// deno-lint-ignore-file no-explicit-any
import { chatSession, commitsOf, keepNext, lockRules, noticeEmail, noticesFor, RELY, reliability, sharedSession, shortName, showsUp } from "./levels.js";
import { nowDate, nowIso, nowMs } from "./clock.ts";
import { page, para, sendEmail, site } from "./mail.ts";

/** One lift_* call. null when the database failed (the caller answers 500 with its own sentence). */
export async function lift(db: any, fn: string, args: Record<string, unknown>): Promise<any | null> {
  const { data, error } = await db.rpc(fn, { ...args, p_rules: lockRules() });
  if (error) { console.error(fn, error); return null; }
  return data;
}

export async function lockedIds(db: any, sessionId: string): Promise<string[]> {
  const { data } = await db.from("lift_partners").select("lifter_id").eq("session_id", sessionId).eq("status", "locked");
  return (data ?? []).map((p: any) => p.lifter_id);
}

export async function lockedSessionIds(db: any, lifterId: string): Promise<string[]> {
  const { data } = await db.from("lift_partners").select("session_id").eq("lifter_id", lifterId).eq("status", "locked");
  return (data ?? []).map((p: any) => p.session_id);
}

/** Short names and levels for notices: { names: { id: "Maya L." }, levels: { id: level } }. A missing member is "Member". */
export async function peopleFacts(db: any, ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter(Boolean))] as string[];
  const { data } = list.length ? await db.from("lifters").select("id, display_name, level").in("id", list) : { data: [] };
  const names: Record<string, string> = {}, levels: Record<string, string | null> = {};
  for (const l of data ?? []) { names[l.id] = shortName(l.display_name); levels[l.id] = l.level ?? null; }
  return { names, levels };
}

const LINK: Record<string, string> = { request_new: "#sessions", joined: "#sessions", locked: "#sessions", partner_out: "#sessions", session_off: "#partners" };

/** Kinds whose email goes once per person per session, however often they join and cancel (scan #84). */
const ONCE_MAIL = ["joined", "partner_out"];

/** Writes each notice once; returns how many were new. */
export async function tell(db: any, rows: any[]): Promise<number> {
  let told = 0;
  for (const r of rows) {
    const { data, error } = await db.from("lift_notices").insert({
      lifter_id: r.to, kind: r.kind, ref: String(r.ref).slice(0, 160), session_id: r.session_id ?? null, actor_id: r.actor_id ?? null, facts: r.facts ?? {},
    }).select("id").single();
    if (error) { if (error.code !== "23505") console.error("tell", error); continue; }
    told++;
    const mail = noticeEmail(r, nowDate());
    if (mail.policy === "never") continue;
    const { data: who } = await db.from("lifters").select("email, email_ok").eq("id", r.to).maybeSingle();
    if (!who?.email || who.email_ok === false) continue;
    // the claim: only the call that stamps it sends it
    const { data: mine } = await db.from("lift_notices").update({ emailed_at: nowIso() }).eq("id", data.id).is("emailed_at", null).select("id");
    if (!mine?.length) continue;
    // a join/cancel loop writes a notice each time (the feed stays true) but emails the host once per person per session
    if (ONCE_MAIL.includes(r.kind) && r.session_id && r.actor_id) {
      const { error: dup } = await db.from("sent_messages").insert({ kind: `${r.kind}_mail`, ref: `${r.session_id}:${r.actor_id}` });
      if (dup) { if (dup.code !== "23505") console.error("tell ledger", dup); continue; }
    }
    await sendEmail(who.email, mail.subject, page(mail.subject, para(mail.line),
      site() ? { href: `${site()}/${LINK[r.kind] ?? "#sessions"}`, label: "Open Sessions" } : undefined));
  }
  return told;
}

/** Everything a member had ahead of them ends (SPEC R10, S9), and the people it involved are told (session_off,
 *  request_closed, partner_out, ask_closed). Runs before the member's row goes, so each notice keeps their name. */
export async function release(db: any, lifterId: string): Promise<any[] | null> {
  const r = await lift(db, "lift_release", { p_lifter: lifterId });
  if (!r) return null;
  const sids = [...new Set(r.filter((c: any) => c.session_id).map((c: any) => c.session_id))];
  const { data: rows } = sids.length ? await db.from("lift_sessions").select("*").in("id", sids) : { data: [] };
  const sessions: Record<string, any> = {};
  for (const x of rows ?? []) sessions[x.id] = x;
  const { names, levels } = await peopleFacts(db, [lifterId, ...Object.values(sessions).map((x: any) => x.host_id)]);
  await tell(db, noticesFor("release", r, { me: lifterId, sessions, names, levels, at: nowDate() }));
  return r;
}

/** A moderator takes a session down (S6b): before the start every live row ends (never late) and each person is told. */
export async function takeDown(db: any, sessionId: string): Promise<any | null> {
  const r = await lift(db, "lift_call_off", { p_session: sessionId, p_actor: null, p_code: "removed" });
  if (!r) return null;
  const { data: s } = await db.from("lift_sessions").select("*").eq("id", sessionId).maybeSingle();
  if (s) {
    const { names, levels } = await peopleFacts(db, [s.host_id]);
    await tell(db, noticesFor("call_off", r, { session: s, names, levels, at: nowDate(), why: "taken_down" }));
  }
  return r;
}

/** A member's own profile as both functions answer it (board, profile_save, log_workout, settings_save): one shape, so a
 *  write on either never drops a field the page shows. Shows up (LK5): the badge, and my own kept count capped at
 *  RELY.minKept (SPEC 3.1); the other counts in lifters.rely are moderators' only and never leave here. */
export function meView(me: any) {
  return { id: me.id, name: me.display_name, level: me.level ?? null, sex: me.sex ?? null, stats: me.stats ?? {}, contact: me.contact ?? "", role: me.role ?? "member", email_ok: me.email_ok !== false, feed: !!me.feed_token_hash, sex_boards: me.show_on_sex_boards === true, home_gym: me.home_gym ?? "", home_gym_id: me.home_gym_id ?? null, home_gym_key: me.home_gym_key ?? "",
    shows_up: me.shows_up === true, kept: Math.min(RELY.minKept, Math.max(0, Number(me.rely?.kept) || 0)),
    usual_times: Array.isArray(me.usual_times) ? me.usual_times : [], asks_from: me.asks_from ?? "everyone", onboarded: !!me.onboarded_at };
}

/** SPEC 3.6 refreshRely: that member's commitments in the last RELY.days (partner rows of theirs that were ever locked, and
 *  sessions they hosted that ever had someone locked in), with the check-ins and the reviews written about them. Writes
 *  lifters.shows_up and lifters.rely; idempotent. Called after a locked row ends, a call-off, a review, and by the cron
 *  for sessions whose check-in window has closed (before then every outcome is still pending). */
export async function refreshRely(db: any, lifterId: string | null | undefined): Promise<any | null> {
  if (!lifterId) return null;
  const since = new Date(nowMs() - RELY.days * 864e5).toISOString();
  // a read that fails writes nothing (zeros would take a badge away until the next refresh); id lists go 100 at a time,
  // so a long-time member's list never outgrows the request URL (LK5 review)
  let failed = false;
  const read = (r: any) => { if (r?.error) { failed = true; console.error("refreshRely", r.error); } return r?.data ?? []; };
  const chunked = async (ids: string[], q: (part: string[]) => any) => { const out: any[] = []; for (let i = 0; i < ids.length && !failed; i += 100) out.push(...read(await q(ids.slice(i, i + 100)))); return out; };
  const mine = read(await db.from("lift_partners").select("session_id, locked_at").eq("lifter_id", lifterId).not("locked_at", "is", null));
  const hosted = read(await db.from("lift_sessions").select("id").eq("host_id", lifterId).gte("starts_at", since));
  if (failed) return null;
  const ids = [...new Set([...mine.filter((p: any) => p.locked_at).map((p: any) => p.session_id), ...hosted.map((h: any) => h.id)])] as string[];
  const sessions = await chunked(ids, (part) => db.from("lift_sessions").select("id, host_id, starts_at, status, cancel_code").in("id", part).gte("starts_at", since));
  const sids = sessions.map((s: any) => s.id);
  const partners = await chunked(sids, (part) => db.from("lift_partners").select("session_id, lifter_id, status, locked_at, ended_by, late_cancel").in("session_id", part));
  const checkins = await chunked(sids, (part) => db.from("session_checkins").select("session_id, lifter_id").in("session_id", part));
  const reviews = await chunked(sids, (part) => db.from("lift_reviews").select("session_id, reviewer_id, subject_id, outcome").in("session_id", part).eq("subject_id", lifterId));
  if (failed) return null;
  const now = nowDate();
  const r = reliability(commitsOf(lifterId, { sessions, partners, checkins, reviews }), now);
  const rely = { ...r, at: now.toISOString() };
  const { error } = await db.from("lifters").update({ shows_up: showsUp(r), rely }).eq("id", lifterId);
  if (error) { console.error("refreshRely", error); return null; }
  return { ...rely, shows_up: showsUp(r) };
}

/** Keep as partner (GC 5, 6; slice G7), for `keep`, `member`, `review` and `thread`: the pair's one connection row, the newest
 *  session the two both committed to that has started, with no no-show between them (sharedSession), what `keep` would do
 *  with that (keepNext), and whether a session chat between them is live now (chatSession). Reads only the two members'
 *  locked rows and those sessions, 100 ids at a time. */
export async function keepFacts(db: any, a: string, b: string) {
  const { data: r1 } = await db.from("lift_connections").select("*").eq("requester_id", a).eq("addressee_id", b).maybeSingle();
  const { data: r2 } = r1 ? { data: null } : await db.from("lift_connections").select("*").eq("requester_id", b).eq("addressee_id", a).maybeSingle();
  const row = r1 ?? r2 ?? null;
  const { data: locks } = await db.from("lift_partners").select("session_id, lifter_id, status, locked_at").in("lifter_id", [a, b]).eq("status", "locked");
  const sids = [...new Set((locks ?? []).map((l: any) => l.session_id))] as string[];
  const sessions: any[] = [], reviews: any[] = [];
  for (let i = 0; i < sids.length; i += 100) {
    const part = sids.slice(i, i + 100);
    const { data: ss } = await db.from("lift_sessions").select("id, host_id, status, hidden_at, cancel_code, starts_at, date, start_min, tz, focus, gym").in("id", part);
    sessions.push(...(ss ?? []));
    const { data: rv } = await db.from("lift_reviews").select("session_id, reviewer_id, subject_id, outcome").in("session_id", part).eq("outcome", "no_show");
    reviews.push(...(rv ?? []));
  }
  const now = nowDate();
  const shared = sharedSession(sessions, locks ?? [], reviews, a, b, now);
  const chat = chatSession(sessions, locks ?? [], a, b, now);
  return { row, shared, next: keepNext(row, a, shared), live: !!(chat && chat.live) };
}
