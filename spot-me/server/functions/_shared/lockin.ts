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
//
// No edge code writes lift_partners, session_checkins, session_late, lift_asks or lifter_presence directly (I9): only the
// SQL functions do. test-lockin.mjs greps for it.

// deno-lint-ignore-file no-explicit-any
import { lockRules, noticeEmail, shortName } from "./levels.js";
import { nowDate, nowIso } from "./clock.ts";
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
