// Spot Me: Supabase Edge Function `spotme-reminders`. Run every 10 minutes by pg_cron (schema.sql, bottom; C16).
//
// Each step is safe to repeat: what it tells goes through tell() and the lift_notices once-only key (lifter, kind, ref), so
// a run that overlaps another, or one that stopped halfway, tells nobody twice.
//   1  sweep       lift_sweep(null): requests whose hour has come and asks that ran out close; the people are told
//   1b alerts      a board post made 10 to 70 minutes ago by a host whose account is a day old: members with alerts on at
//                  that gym (equal gym_key, GC Δ L9) hear it, once a day per gym (gym_new; SPEC 3.5, wantsAlert)
//   2  reminders   starts_soon to the host and the people locked in, for sessions starting within REMIND_HOURS (default 3)
//                  that have someone locked in; once per person per start time (a moved session reminds again, scan #35/#74)
//   3  reconcile   the last 24 hours, only what a row proves was due (a crash between the write and the notice): a host's
//                  lock (origin post, not instant, locked_at after requested_at) → `locked`; an accepted ask → `ask_yes`; a
//                  partner who couldn't make it → `partner_out`; a called-off session → `session_off`. Never `joined`, so a
//                  legacy row or an accepted ask is never told "locked you in"
//   4  deliver     notices from the last 48 hours whose email is still waiting (held through quiet hours): sent once the
//                  member's quiet hours are over, dropped if no longer true (the request closed, the ask was answered, it started)
//   5  Shows up    refreshRely for everyone committed to a session whose check-in closed in the last 24 hours, and badge
//                  holders not recounted in a day (LK5)
//   6  keying      up to 500 sessions stored before the gym directory (gym_key '') get their key (keyOf; the text unchanged)
//   7  late exits  a Block that ended a lock less than 2 hours before the start, 3 times in 30 days by one member, puts that
//                  member on the moderators' list (GC-S38); nobody else is told anything
//   8  purge       notices after 60 days; running-late notes and presence rows after 30 (lift_purge); session chat between
//                  two people who didn't keep each other 30 days after the session (or a block, if later), never while a
//                  report on one of those messages is open (GC 6)
//   9  photos      gym photos still pending (the image screen couldn't answer at upload; slice PHOTO) are screened again,
//                  20 a run, the oldest first; a refusal deletes the image and may pause the member's uploads (photos.ts)
//
// POST {} + x-cron-key: <CRON_KEY>  → { swept, alerted, reminded, reconciled, emailed, held, refreshed, keyed, flagged, purged, screened }
// Deploy:  supabase functions deploy spotme-reminders --no-verify-jwt
// Secrets: CRON_KEY (24+ characters), REMIND_HOURS (optional), RESEND_API_KEY, FROM_EMAIL, SITE_URL

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { cronGate } from "../_shared/cron.ts";
import { nowDate, nowIso } from "../_shared/clock.ts";
import { deliver, lift, lockedIds, mailOn, MAIL_COLS, peopleFacts, refreshRely, tell } from "../_shared/lockin.ts";
import { ALERT, CHAT, LOCK, NOTICE_KINDS, noticesFor, requestOpen, shortName, wantsAlert } from "../_shared/levels.js";
import gymsData from "../_shared/gyms-data.js";
import { keyOf, makeIndex } from "../_shared/gyms.js";
import { afterRefusal, screenPhoto } from "../_shared/photos.ts";

let gymIndex: any = null;
const gyms = () => (gymIndex ??= makeIndex(gymsData as any));
const H = 36e5, DAY = 864e5;
/** GC 6: a Block that ends a lock this close to the start is a late exit by another door; this many in this many days. */
const LATE_EXIT = { beforeMin: 120, days: 30, count: 3 };
const AUTO_REASON = "Late exits by Block";
const CALLED_OFF: Record<string, string> = { host: "host", account: "account", removed: "taken_down" };

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const g = await cronGate(db, req);
  if (g) return new Response(JSON.stringify({ reason: g.reason }), { status: g.status });

  const now = nowDate(), n = now.getTime();
  const out = { swept: 0, alerted: 0, reminded: 0, reconciled: 0, emailed: 0, held: 0, refreshed: 0, keyed: 0, flagged: 0, purged: 0, screened: 0 };
  const sessionsById = async (ids: (string | null)[]) => {
    const list = [...new Set(ids.filter(Boolean))] as string[];
    const map: Record<string, any> = {};
    for (let i = 0; i < list.length; i += 100) {
      const { data } = await db.from("lift_sessions").select("*").in("id", list.slice(i, i + 100));
      for (const s of data ?? []) map[s.id] = s;
    }
    return map;
  };

  // 1 sweep: everyone's requests whose hour has come, and asks that ran out
  const sw = await lift(db, "lift_sweep", { p_lifter: null });
  if (sw && ((sw.requests ?? []).length || (sw.asks ?? []).length)) {
    const sessions = await sessionsById((sw.requests ?? []).map((r: any) => r.session_id));
    const { names, levels } = await peopleFacts(db, [...Object.values(sessions).map((s: any) => s.host_id), ...(sw.asks ?? []).map((a: any) => a.to_id)]);
    out.swept = await tell(db, noticesFor("sweep", { code: "ok", ...sw }, { sessions, names, levels, at: now }));
  }

  // 1b gym alerts (SPEC 3.5): a board post 10 to 70 minutes old, still open and taking requests, at a keyed gym
  const { data: fresh } = await db.from("lift_sessions").select("*").eq("status", "open").eq("visibility", "board").is("hidden_at", null)
    .neq("gym_key", "").gte("created_at", new Date(n - ALERT.toMin * 60000).toISOString()).lte("created_at", new Date(n - ALERT.fromMin * 60000).toISOString())
    .gt("starts_at", now.toISOString()).order("created_at").limit(200);
  for (const s of fresh ?? []) {
    if (!s.host_id || !requestOpen(s, now)) continue;
    const { data: host } = await db.from("lifters").select("id, created_at, banned_at, display_name, level").eq("id", s.host_id).maybeSingle();
    if (!host || host.banned_at || Date.parse(host.created_at) > n - ALERT.hostHours * H) continue;   // a throwaway account alerts nobody
    const { data: fans } = await db.from("lifters").select("id, alerts_on, home_gym_key, level, sex, banned_at, tz, created_at")
      .eq("alerts_on", true).eq("home_gym_key", s.gym_key).is("banned_at", null).neq("id", s.host_id).order("created_at").limit(ALERT.max);
    const want = (fans ?? []).filter((m: any) => wantsAlert(m, s));
    if (!want.length) continue;
    // a block either way: they never hear about each other's sessions (G6)
    const { data: b1 } = await db.from("lift_blocks").select("blocked_id").eq("blocker_id", s.host_id);
    const { data: b2 } = await db.from("lift_blocks").select("blocker_id").eq("blocked_id", s.host_id);
    const blocked = new Set([...(b1 ?? []).map((b: any) => b.blocked_id), ...(b2 ?? []).map((b: any) => b.blocker_id)]);
    const to = want.filter((m: any) => !blocked.has(m.id)).map((m: any) => ({ id: m.id, tz: m.tz ?? "" }));
    out.alerted += await tell(db, noticesFor("alert", { code: "ok" }, { session: s, to, names: { [host.id]: shortName(host.display_name) }, levels: { [host.id]: host.level ?? null }, at: now }));
  }

  // 2 reminders: starts_soon to the host and the people locked in (a waiting request is not a plan)
  const hours = Math.min(48, Math.max(1, Number(Deno.env.get("REMIND_HOURS") ?? 3) || 3));
  const { data: soon } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null)
    .gt("starts_at", now.toISOString()).lte("starts_at", new Date(n + hours * H).toISOString());
  for (const s of soon ?? []) {
    const ids = await lockedIds(db, s.id);
    if (!ids.length || !s.host_id) continue;
    const { data: host } = await db.from("lifters").select("banned_at").eq("id", s.host_id).maybeSingle();
    if (!host || host.banned_at) continue;   // a banned host's session is off the board: no reminders for it (scan #47)
    const { data: waiting } = await db.from("lift_partners").select("lifter_id").eq("session_id", s.id).eq("status", "requested");
    const { names } = await peopleFacts(db, [s.host_id, ...ids]);
    out.reminded += await tell(db, noticesFor("soon", { code: "ok" }, { session: s, locked: ids, waiting: (waiting ?? []).length, names, at: now }));
  }

  // 3 reconcile the last 24 hours
  const dayAgo = new Date(n - DAY).toISOString();
  const { data: locks } = await db.from("lift_partners").select("*").eq("status", "locked").gte("locked_at", dayAgo).limit(500);
  const { data: ends } = await db.from("lift_partners").select("*").eq("status", "cancelled").in("end_code", ["cant_make_it", "session_off"]).gte("ended_at", dayAgo).limit(500);
  const { data: yes } = await db.from("lift_asks").select("*").eq("status", "accepted").gte("responded_at", dayAgo).limit(500);
  const rows = [...(locks ?? []), ...(ends ?? [])];
  const rs = await sessionsById([...rows.map((p: any) => p.session_id), ...(yes ?? []).map((a: any) => a.session_id)]);
  const { names: rn, levels: rl } = await peopleFacts(db, [...rows.map((p: any) => p.lifter_id), ...Object.values(rs).map((s: any) => s.host_id), ...(yes ?? []).map((a: any) => a.to_id)]);
  const due: any[] = [];
  for (const p of locks ?? []) {
    const s = rs[p.session_id];
    if (!s || s.origin !== "post" || s.instant || !(Date.parse(p.locked_at) > Date.parse(p.requested_at))) continue;
    due.push(...noticesFor("lock", { code: "ok" }, { me: s.host_id, target: p.lifter_id, requested_at: p.requested_at, session: s, names: rn, levels: rl, at: now }));
  }
  for (const p of ends ?? []) {
    const s = rs[p.session_id];
    if (!s || !p.locked_at || !s.host_id) continue;
    if (p.end_code === "session_off") {
      due.push(...noticesFor("call_off", { code: "ok", told: [{ lifter_id: p.lifter_id, was_locked: true }] }, { session: s, names: rn, levels: rl, at: now, why: CALLED_OFF[s.cancel_code] ?? "host" }));
      continue;
    }
    if (p.ended_by !== "partner") continue;
    // partner_out's ref carries the moment it was told, so look for any partner_out about this person since they left
    const { data: had } = await db.from("lift_notices").select("id").eq("lifter_id", s.host_id).eq("kind", "partner_out").eq("session_id", s.id).eq("actor_id", p.lifter_id)
      .gte("created_at", new Date(Date.parse(p.ended_at) - 60000).toISOString()).limit(1);
    if (had?.length) continue;
    const priv = s.visibility === "private";
    due.push(...noticesFor("cancel", { code: "ok", was: "locked", host_id: s.host_id, private: priv, emptied: priv },
      { me: p.lifter_id, reason: p.cancel_reason, session: s, names: rn, levels: rl, at: new Date(p.ended_at) }));
  }
  for (const a of yes ?? []) {
    due.push(...noticesFor("ask_answer", { code: "ok", status: "accepted", cleared: [] }, { me: a.to_id, ask: a, session: a.session_id ? rs[a.session_id] ?? null : null, names: rn, levels: rl, at: now }));
  }
  out.reconciled = await tell(db, due);

  // 4 deliver: email still waiting (held through quiet hours), sent once it's due, dropped once it isn't true any more
  if (mailOn()) {
    const kinds = Object.keys(NOTICE_KINDS).filter((k) => (NOTICE_KINDS as any)[k] !== "never");
    const { data: waiting } = await db.from("lift_notices").select("*").is("emailed_at", null).in("kind", kinds)
      .gte("created_at", new Date(n - 2 * DAY).toISOString()).order("created_at").limit(500);
    const ids = [...new Set((waiting ?? []).map((x: any) => x.lifter_id))] as string[];
    const who: Record<string, any> = {};
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await db.from("lifters").select(MAIL_COLS).in("id", ids.slice(i, i + 100));
      for (const l of data ?? []) who[l.id] = l;
    }
    const ns = await sessionsById((waiting ?? []).map((x: any) => x.session_id));
    for (const x of waiting ?? []) {
      if (!(await stillTrue(db, x, x.session_id ? ns[x.session_id] : null, now))) {
        await db.from("lift_notices").update({ emailed_at: nowIso() }).eq("id", x.id).is("emailed_at", null);   // dropped: never sent
        continue;
      }
      const r = await deliver(db, x, who[x.lifter_id] ?? null);
      if (r === "sent") out.emailed++; else if (r === "held") out.held++;
    }
  }

  // 5 Shows up for the sessions whose check-in closed in the last 24 hours (a called-off one never had anyone left)
  const closedTo = new Date(n - LOCK.checkinAfterMin * 60000);
  const { data: closed } = await db.from("lift_sessions").select("id, host_id").eq("status", "open")
    .gt("starts_at", new Date(closedTo.getTime() - DAY).toISOString()).lte("starts_at", closedTo.toISOString());
  const counted = new Set<string>();
  for (const s of closed ?? []) {
    const ids = await lockedIds(db, s.id);
    if (!ids.length) continue;
    for (const id of [s.host_id, ...ids]) if (id) counted.add(id);
  }
  for (const id of counted) if (await refreshRely(db, id)) out.refreshed++;
  // and the nightly part (SPEC 3.6): a badge holder with no new activity is recounted once a day, so commitments older
  // than RELY.days drop out and the badge goes when it should (LK5 review). 200 a run, the stalest picked up next time
  const { data: stale, error: staleError } = await db.from("lifters").select("id").eq("shows_up", true).lt("rely->>at", dayAgo).limit(200);
  if (staleError) console.error("reminders stale badges", staleError);
  for (const l of stale ?? []) if (!counted.has(l.id) && await refreshRely(db, l.id)) out.refreshed++;

  // 6 keying (GC 2, S8): sessions stored before the directory. Every row read leaves with a key, so the queue moves
  const { data: unkeyed } = await db.from("lift_sessions").select("id, gym").eq("gym_key", "").limit(500);
  for (const s of unkeyed ?? []) {
    const k = keyOf(s.gym, gyms()) || "tx:-";   // text with no letter or digit names no gym: a key no real text shares
    const { error } = await db.from("lift_sessions").update({ gym_key: k, gym_id: k.startsWith("id:") ? k.slice(3) : null }).eq("id", s.id).eq("gym_key", "");
    if (error) console.error("reminders keying", error); else out.keyed++;
  }

  // 7 late exits by Block (GC 6, S38): locks a Block ended less than 2 hours before the start, counted per blocker
  const { data: blockEnds } = await db.from("lift_partners").select("session_id, lifter_id, ended_at, locked_at").eq("end_code", "blocked")
    .gte("ended_at", new Date(n - LATE_EXIT.days * DAY).toISOString()).limit(1000);
  const es = await sessionsById((blockEnds ?? []).filter((p: any) => p.locked_at).map((p: any) => p.session_id));
  const per = new Map<string, number[]>();
  for (const p of blockEnds ?? []) {
    const s = es[p.session_id];
    if (!s || !p.locked_at || !s.host_id || Date.parse(s.starts_at) - Date.parse(p.ended_at) >= LATE_EXIT.beforeMin * 60000) continue;
    // who blocked: the pair's lift_blocks row (an unblock since leaves nobody to count)
    const { data: b } = await db.from("lift_blocks").select("blocker_id").in("blocker_id", [s.host_id, p.lifter_id]).in("blocked_id", [s.host_id, p.lifter_id]);
    if ((b ?? []).length !== 1) continue;
    const by = b![0].blocker_id;
    per.set(by, [...(per.get(by) ?? []), Date.parse(p.ended_at)]);
  }
  for (const [id, times] of per) {
    if (times.length < LATE_EXIT.count) continue;
    const details = `${times.length} locked sessions ended by a Block less than 2 hours before the start, in the last 30 days. Added automatically.`;
    const { error } = await db.from("lift_reports").insert({ reporter_id: id, subject_type: "lifter", subject_id: id, reason: AUTO_REASON, details });
    if (!error) { out.flagged++; continue; }
    if (error.code !== "23505") { console.error("reminders late exits", error); continue; }
    // already on the list: a closed item opens again only for a late exit newer than its resolution
    const { data: old } = await db.from("lift_reports").select("id, status, resolved_at").eq("reporter_id", id).eq("subject_type", "lifter").eq("subject_id", id).maybeSingle();
    if (old && old.status !== "open" && Date.parse(old.resolved_at ?? 0) < Math.max(...times)) {
      await db.from("lift_reports").update({ status: "open", reason: AUTO_REASON, details, created_at: nowIso(), resolved_at: null, resolution: null }).eq("id", old.id);
      out.flagged++;
    }
  }

  // 8 purge
  const { data: oldNotices } = await db.from("lift_notices").select("id").lt("created_at", new Date(n - 60 * DAY).toISOString()).limit(1000);
  for (let i = 0; i < (oldNotices ?? []).length; i += 100) await db.from("lift_notices").delete().in("id", oldNotices!.slice(i, i + 100).map((x: any) => x.id));
  out.purged += (oldNotices ?? []).length;
  const pg = await lift(db, "lift_purge", {});
  if (pg) out.purged += (Number(pg.late) || 0) + (Number(pg.presence) || 0);
  out.purged += await purgeChats(db, n);

  // 9 photos: the screen again for what it couldn't answer (never published unscreened)
  const { data: waiting } = await db.from("lift_photos").select("*").eq("status", "pending").is("deleted_at", null)
    .lt("created_at", new Date(n - 60000).toISOString()).order("created_at").limit(20);
  for (const ph of waiting ?? []) {
    const st = await screenPhoto(db, ph);
    if (st === "pending") continue;
    out.screened++;
    if (st === "refused") await afterRefusal(db, ph.lifter_id, ph.id);
  }

  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});

/** Is a held email still worth sending? Its session hasn't started; a request is still waiting; an ask is still pending;
 *  a gym alert's session still takes requests. */
async function stillTrue(db: any, x: any, s: any, now: Date): Promise<boolean> {
  if (x.kind === "ask_new") {
    const { data: a } = await db.from("lift_asks").select("status").eq("id", String(x.ref).split(":")[0]).maybeSingle();
    return a?.status === "pending";
  }
  if (!x.session_id) return true;
  if (!s || Date.parse(s.starts_at) <= now.getTime()) return false;
  if (x.kind === "gym_new") return s.status === "open" && !s.hidden_at && requestOpen(s, now);
  if (x.kind === "request_new") {
    const { data: p } = await db.from("lift_partners").select("status").eq("session_id", s.id).eq("lifter_id", x.actor_id).maybeSingle();
    return p?.status === "requested";
  }
  if (["joined", "locked", "ask_yes", "starts_soon"].includes(x.kind)) return s.status === "open";
  return true;
}

/** Session chat between two people who didn't keep each other goes 30 days after the session, or after a block between
 *  them if that is later; never while a report on one of their messages is open (GC 6). 500 messages a run. */
async function purgeChats(db: any, n: number): Promise<number> {
  const cut = n - CHAT.readDays * DAY;
  const { data: old } = await db.from("lift_messages").select("id, sender_id, recipient_id, session_id").not("session_id", "is", null)
    .lt("created_at", new Date(cut).toISOString()).order("created_at").limit(500);
  if (!old?.length) return 0;
  const chats = new Map<string, any[]>();
  for (const m of old) { const k = [m.sender_id, m.recipient_id].sort().join(":") + ":" + m.session_id; chats.set(k, [...(chats.get(k) ?? []), m]); }
  let gone = 0;
  for (const list of chats.values()) {
    const pair = [list[0].sender_id, list[0].recipient_id];
    const { data: s } = await db.from("lift_sessions").select("starts_at").eq("id", list[0].session_id).maybeSingle();
    if (s && Date.parse(s.starts_at) > cut) continue;
    const { data: blk } = await db.from("lift_blocks").select("created_at").in("blocker_id", pair).in("blocked_id", pair);
    if ((blk ?? []).some((x: any) => Date.parse(x.created_at) > cut)) continue;
    const { data: kept } = await db.from("lift_connections").select("status").in("requester_id", pair).in("addressee_id", pair).eq("status", "accepted");
    if (kept?.length) continue;   // partners keep their thread
    const { data: rep } = await db.from("lift_reports").select("id").eq("subject_type", "message").eq("status", "open").in("subject_id", list.map((m) => m.id));
    if (rep?.length) continue;
    await db.from("lift_messages").delete().in("id", list.map((m) => m.id));
    gone += list.length;
  }
  return gone;
}
