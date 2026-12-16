// Spot Me: Supabase Edge Function `spotme-train`. The training side: the workout log, the feed, spots and
// comments, leaderboards, messages between connections, the moderator queue, settings and account deletion.
//
// Same skeleton as `spotme`: a service-role client, the member read from their own sign-in token, a rate limit
// per action. The rules for a workout live in _shared/workouts.js, the same file the page uses.
//
// Who sees a workout: its owner always; everyone else only if it isn't hidden and it's shared with Everyone,
// or with Connections and they're connected. Nobody sees another member's email.
//
// POST { action: "log_workout", workout }        → { workout, prs, stats, me }   member: new bests raise their stats
// POST { action: "delete_workout", id }          → { ok }                        owner
// POST { action: "feed", scope, limit?, before? } → { workouts, next }          anyone; scope all | connections | mine.
//      Newest logged first (created_at, then id). A page holds up to `limit` (capped, FEED in _shared/workouts.js);
//      `next` is the cursor { at, id } to send back as `before` for the page after it, null at the end.
// POST { action: "comments", id }                → { comments }                  anyone who can see the workout
// POST { action: "spot", id, on }                → { spots, spotted }            member
// POST { action: "comment", id, body }           → { ok }                        member: the owner is emailed (once a day per workout)
// POST { action: "delete_comment", id }          → { ok }                        the comment's author or the workout's owner
// POST { action: "progress" }                    → { workouts }                  member: their own log
// POST { action: "member_workouts", id }         → { workouts }                  anyone: what they're allowed to see
// POST { action: "leaderboard", metric, sex, scope, tz } → { rows, week_start }
// POST { action: "inbox" }                       → { threads, unread }           member: partner threads only, blocked pairs left out
// POST { action: "thread", id }                  → { member, connected, mode, can_type, wait, full, closes_at, session, blocked, quick, messages }
//                                                 member: marks them read. Partners, or a session chat (G6: a host and a person locked
//                                                 into that host's session, open until 3 h after the start, readable 30 days); 404 when
//                                                 they blocked me; my own block reads as closed for 30 days
// POST { action: "send", id, quick? | body? }    → { message }                   good standing: chatState decides (quick replies until they
//                                                 answer, 200 characters and no contact details in a session chat, 3 in a row, 30 a chat);
//                                                 one msg notice per unread run; a nudge email, once a day per pair
// POST { action: "report", kind, id, reason, text? } → { ok }                    workout | comment | message | photo (slice PHOTO:
//                                                 a shown photo of another member's, never a blocked pair's; three reports hide it)
// POST { action: "settings_save", email_ok }     → { me }
// POST { action: "delete_account" }              → { ok }                        lift_release first: everyone involved is told
// POST { action: "mod_reports" }                 → { reports }                   moderators
// POST { action: "mod_resolve", id, outcome, hide?, ban?, note? } → { ok }       moderators
//
// Keeping leaderboards honest (see "verification" in _shared/workouts.js):
// POST { action: "confirm_workout", id }         → { workout }                   a tagged partner says they were there (4 a month per pair)
// POST { action: "to_confirm" }                  → { workouts, results }         what's waiting for you to confirm
// POST { action: "test_days" }                   → { testDays }                  Test Days you hosted or joined, started in the last 14 days
// POST { action: "record_result", session_id, lifter_id, event, value, bodyweight_kg } → { ok }   the host, once it has started
// POST { action: "remove_result", id }           → { ok }                        whoever entered it, until it's confirmed
// POST { action: "confirm_result", id }          → { ok, status }                another attendee (not the lifter, not who entered it)
// POST { action: "leaderboard", kind, metric?, event?, sex?, gym?, tz } → { rows, gyms?, week_start }
//                                                 kind: maxes (Test Days) | week (confirmed workouts) | consistency | connections
// POST { action: "mod_flags" }                   → { workouts, results }         moderators: flagged numbers
// POST { action: "mod_clear", type, id, ok }     → { ok }                        moderators: count it, or keep it off
//
// Deploy:  supabase functions deploy spotme-train --no-verify-jwt   (same secrets as spotme)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkName, shortName, needsName, DEFAULT_NAME, NAME_FIRST, LIMITS, CHAT, QUICK, quickText, chatSession, chatState, contactIn,
  CHAT_CLOSED, CHAT_GONE, noticesFor } from "../_shared/levels.js";
import { checkStats } from "../_shared/standards.js";
import { checkWorkout, checkComment, summarize, findPRs, statsFrom, boardScore, weekStart, todayIn, addDays, WLIMITS,
  flagsFor, countsOnBoards, trainingDays, checkResult, resultLooksWrong, maxesBoard, PAIR_CAP, feedLimit, feedCursor } from "../_shared/workouts.js";
import { TEST_DAY, canKeep } from "../_shared/levels.js";
import { tooMany, waitSentence } from "../_shared/guard.ts";
import { nowDate, nowIso, nowMs } from "../_shared/clock.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";
import { photoLinks, dropImage, AUTO_PHOTO_REASON } from "../_shared/photos.ts";
import { keepFacts, lockedIds, lockedSessionIds, meView as sharedMeView, moodOut, release, takeDown, tell } from "../_shared/lockin.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
const HIDE_AFTER_REPORTS = 3;

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };

// Anything that throws still answers with this function's own sentence and CORS headers (never the platform's bare 500).
Deno.serve(async (req) => {
  try { return await handle(req); } catch (e) {
    console.error("spotme-train", String(e));
    return new Response(JSON.stringify({ message: "Something went wrong. Try again." }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const say = (message: string, status = 400) => json({ message }, status);
  if (req.method !== "POST") return say("POST only", 405);

  const parsed = await req.json().catch(() => null);
  const body: any = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ── who is asking (null for a visitor) ──
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  let me: any = null;
  if (jwt && jwt !== Deno.env.get("SUPABASE_ANON_KEY")) {
    const { data } = await db.auth.getUser(jwt);
    const u = data?.user;
    if (u?.email) {
      const { data: row, error: rowError } = await db.from("lifters").select("*").eq("id", u.id).maybeSingle();
      // a failed read is not a new member: carrying on would skip a ban and overwrite their stats
      if (rowError) { console.error("lifters", rowError); return say("Couldn't load your profile just now. Try again.", 503); }
      me = row;
      if (!me) {
        // the name they typed at sign-in, or "Member" until they add one: never any part of their email
        const typed = checkName(u.user_metadata?.name);
        me = { id: u.id, email: String(u.email).toLowerCase(), display_name: typed.ok ? typed.value : DEFAULT_NAME, level: null, email_ok: true, banned_at: null, role: "member", stats: {} };
        await db.from("lifters").insert(me);
      }
    }
  }
  const needMe = () => (me ? null : say("Sign in first.", 401));
  const needGood = () => needMe() ?? (me.banned_at ? say("Your account can't post right now. Contact the moderators if you think that's a mistake.", 403) : null);
  const needMod = () => needMe() ?? (me.role === "moderator" ? null : say("Moderators only.", 403));
  const slow = async (what: string, max: number, minutes: number) => (await tooMany(db, req, what, max, minutes, me?.id)) ? say(waitSentence(minutes), 429) : null;
  const reading = () => slow("read", 300, 10);   // the public reads: generous, but a script can't hammer them
  const needName = () => (needsName(me.display_name) ? say(NAME_FIRST) : null);   // before reaching anyone: send
  const meView = () => sharedMeView(me);   // the same shape as spotme's (shows_up and kept included, LK5 review)
  const pub = (l: any) => ({ id: l.id, name: shortName(l.display_name), level: l.level ?? null });
  const people = async (ids: string[]) => {
    const uniq = [...new Set(ids)].filter(Boolean);
    if (!uniq.length) return new Map();
    const { data } = await db.from("lifters").select("id, display_name, level, sex, stats, banned_at, show_on_sex_boards, mood, mood_at").in("id", uniq);
    return new Map((data ?? []).map((l: any) => [l.id, l]));
  };

  // ── connections ──
  async function connectedIds(): Promise<Set<string>> {
    if (!me) return new Set();
    const { data: a } = await db.from("lift_connections").select("addressee_id").eq("requester_id", me.id).eq("status", "accepted");
    const { data: b } = await db.from("lift_connections").select("requester_id").eq("addressee_id", me.id).eq("status", "accepted");
    return new Set([...(a ?? []).map((r: any) => r.addressee_id), ...(b ?? []).map((r: any) => r.requester_id)]);
  }
  // ── blocks and the session chat (G6) ──
  const blockOf = async (a: string, b: string) => (await db.from("lift_blocks").select("*").eq("blocker_id", a).eq("blocked_id", b).maybeSingle()).data ?? null;
  /** Everything a chat with `other` depends on: partners, the session we share a chat in, and blocks either way. */
  async function chatOf(other: string) {
    const cols = "session_id, lifter_id, status, locked_at";
    const { data: r1 } = await db.from("lift_partners").select(cols).eq("lifter_id", other);
    const { data: r2 } = await db.from("lift_partners").select(cols).eq("lifter_id", me.id);
    const rows = [...(r1 ?? []), ...(r2 ?? [])].filter((r: any) => r.locked_at);
    const sids = [...new Set(rows.map((r: any) => r.session_id))];
    const { data: ss } = sids.length ? await db.from("lift_sessions").select("id, host_id, status, hidden_at, cancel_code, starts_at, focus, date, start_min, tz").in("id", sids) : { data: [] };
    return { chat: chatSession(ss ?? [], rows, me.id, other, nowDate()), partner: (await connectedIds()).has(other), mine: await blockOf(me.id, other), theirs: await blockOf(other, me.id) };
  }
  async function pairMessages(other: string) {
    const { data: a } = await db.from("lift_messages").select("*").eq("sender_id", me.id).eq("recipient_id", other);
    const { data: b } = await db.from("lift_messages").select("*").eq("sender_id", other).eq("recipient_id", me.id);
    return [...(a ?? []), ...(b ?? [])].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)) || String(x.id).localeCompare(String(y.id)));
  }
  const stateOf = (f: any, all: any[], other: string) => chatState({ partner: f.partner, session: f.chat, blocked: !!(f.mine || f.theirs),
    msgs: f.chat && f.chat.live && !f.partner ? all.filter((m: any) => m.session_id === f.chat.session.id) : [], me: me.id, other, now: nowDate() });

  const canSee = (w: any, friends: Set<string>) => !!w && (me?.id === w.lifter_id || (!w.hidden_at && (w.visibility === "everyone" || (w.visibility === "connections" && friends.has(w.lifter_id)))));
  async function oneWorkout(id: string) {
    if (!UUID.test(String(id))) return null;
    const { data } = await db.from("workouts").select("*").eq("id", id).maybeSingle();
    return data;
  }

  // ── a workout the way the page shows it ──
  /** The people I blocked and who blocked me (G6): their mood never reaches me (slice MOOD). */
  async function blockedIds(): Promise<Set<string>> {
    if (!me) return new Set();
    const { data: b1 } = await db.from("lift_blocks").select("blocked_id").eq("blocker_id", me.id);
    const { data: b2 } = await db.from("lift_blocks").select("blocker_id").eq("blocked_id", me.id);
    return new Set([...(b1 ?? []).map((r: any) => r.blocked_id), ...(b2 ?? []).map((r: any) => r.blocker_id)]);
  }
  /** The author line of a workout: name and level, and how they're feeling (slice MOOD) while under 24 hours old, never
   *  for a blocked pair or a banned author. */
  const authorOf = (l: any, blocked: Set<string>) => ({ ...pub(l), mood: blocked.has(l.id) || l.banned_at ? null : moodOut(l).mood });
  async function views(rows: any[]) {
    if (!rows.length) return [];
    const blocked = await blockedIds();
    const ids = rows.map((w) => w.id);
    const { data: spots } = await db.from("workout_spots").select("workout_id, lifter_id").in("workout_id", ids);
    const { data: comments } = await db.from("workout_comments").select("workout_id").in("workout_id", ids).is("hidden_at", null);
    const { data: confirms } = await db.from("workout_confirms").select("workout_id, lifter_id").in("workout_id", ids);
    const who = await people([...rows.map((w) => w.lifter_id), ...rows.flatMap((w) => w.with_ids ?? []), ...(confirms ?? []).map((c: any) => c.lifter_id)]);
    return rows.map((w) => {
      const sp = (spots ?? []).filter((s: any) => s.workout_id === w.id);
      const cf = (confirms ?? []).filter((c: any) => c.workout_id === w.id).map((c: any) => c.lifter_id);
      const author = who.get(w.lifter_id);
      return {
        id: w.id, author: author ? authorOf(author, blocked) : { id: w.lifter_id, name: "Member", level: null, mood: null }, mine: !!me && w.lifter_id === me.id,
        title: w.title, done_on: String(w.done_on).slice(0, 10), created_at: w.created_at, gym: w.gym ?? "", notes: w.notes ?? "", feel: w.feel ?? null,
        visibility: w.visibility, kind: w.kind, lifts: w.lifts ?? [], cardio: w.cardio ?? [], duration_min: w.duration_min ?? null, prs: w.prs ?? [],
        with: (w.with_ids ?? []).map((id: string) => who.get(id)).filter(Boolean).map(pub),
        spots: sp.length, spotted: !!me && sp.some((s: any) => s.lifter_id === me.id),
        comments: (comments ?? []).filter((c: any) => c.workout_id === w.id).length,
        verified: cf.length > 0, confirmed_by: cf.map((id: string) => who.get(id)).filter(Boolean).map(pub),
        can_confirm: !!me && w.lifter_id !== me.id && (w.with_ids ?? []).includes(me.id) && !cf.includes(me.id) && !w.rejected_at && w.visibility !== "only_me",
        flags: !!me && (w.lifter_id === me.id || me.role === "moderator") ? (w.flags ?? []) : [], cleared: !!w.cleared_at,
      };
    });
  }
  // ── Test Days ──
  // the partners locked in: a waiting or declined requester never enters or confirms a Test Day result (SPEC 3.6)
  const partnerIdsOf = (sid: string) => lockedIds(db, sid);
  /** Test Days you hosted or joined that started in the last 14 days. A called-off or hidden one isn't listed (scan #7). */
  async function myTestDayIds(): Promise<string[]> {
    const since = new Date(nowMs() - 14 * 864e5).toISOString(), now = nowIso();
    const { data: hosted } = await db.from("lift_sessions").select("id").eq("host_id", me.id).eq("focus", TEST_DAY).eq("status", "open").is("hidden_at", null).gte("starts_at", since).lte("starts_at", now);
    const jids = await lockedSessionIds(db, me.id);
    const { data: js } = jids.length ? await db.from("lift_sessions").select("id").in("id", jids).eq("focus", TEST_DAY).eq("status", "open").is("hidden_at", null).gte("starts_at", since).lte("starts_at", now) : { data: [] };
    return [...new Set([...(hosted ?? []), ...(js ?? [])].map((x: any) => x.id))];
  }
  async function testDayView(id: string) {
    const { data: s } = await db.from("lift_sessions").select("*").eq("id", id).maybeSingle();
    if (!s) return null;
    const ids = [s.host_id, ...(await partnerIdsOf(id))].filter(Boolean);
    const { data: rs } = await db.from("test_results").select("*").eq("session_id", id).order("created_at");
    const who = await people([...ids, ...(rs ?? []).map((r: any) => r.confirmed_by)]);
    return {
      id: s.id, gym: s.gym, date: String(s.date).slice(0, 10), start_min: s.start_min, tz: s.tz, starts_at: s.starts_at, host: who.get(s.host_id) ? pub(who.get(s.host_id)) : { id: s.host_id, name: "Member" }, mine: s.host_id === me.id,
      attendees: ids.filter((i) => who.get(i)).map((i) => ({ ...pub(who.get(i)), me: i === me.id })),
      results: (rs ?? []).map((r: any) => ({
        id: r.id, lifter_id: r.lifter_id, event: r.event, value: Number(r.value), bodyweight_kg: Number(r.bodyweight_kg), status: r.status,
        confirmed_by: r.confirmed_by && who.get(r.confirmed_by) ? pub(who.get(r.confirmed_by)) : null,
        can_confirm: r.status === "pending" && r.lifter_id !== me.id && r.entered_by !== me.id,
        can_remove: r.entered_by === me.id && r.status !== "confirmed",
      })),
    };
  }
  const calledOff = (s: any) => s.status !== "open" || !!s.hidden_at;
  const CALLED_OFF = "That Test Day was called off.";
  /** A confirmed result is the best evidence there is: it raises the lifter's stats when it beats them. */
  async function raiseFrom(lifter: any, r: any) {
    const st = { ...(lifter.stats ?? {}) };
    if (r.event === "mile") { if (st.mile && st.mile <= r.value) return; st.mile = r.value; }
    else { if (st[r.event] >= r.value) return; st[r.event] = r.value; }
    const ok = checkStats(st);
    if (ok.ok) { const { sex: _s, ...rest } = ok.value as any; await db.from("lifters").update({ stats: rest }).eq("id", lifter.id); }
  }

  /** Open reports on one thing that count toward the automatic hide: a banned reporter's never do (scan #63). */
  async function reportsCounting(kind: string, id: string): Promise<number> {
    const { data } = await db.from("lift_reports").select("reporter_id").eq("subject_type", kind).eq("subject_id", id).eq("status", "open");
    const who = await people((data ?? []).map((r: any) => r.reporter_id));
    return (data ?? []).filter((r: any) => who.get(r.reporter_id) && !who.get(r.reporter_id).banned_at).length;
  }

  const newest = (a: any, b: any) => String(b.done_on).localeCompare(String(a.done_on)) || String(b.created_at).localeCompare(String(a.created_at));

  switch (body.action) {
    case "log_workout": {
      const no = needGood(); if (no) return no;
      const tz = typeof body.workout?.tz === "string" && body.workout.tz.length < 60 ? body.workout.tz : "UTC";
      const c = checkWorkout(body.workout, { tz, now: nowDate() });
      if (!c.ok) return say(c.reason);
      const busy = await slow("workout", 40, 24 * 60); if (busy) return busy;   // after the checks: a form mistake doesn't count
      const v: any = c.value;
      if (v.with.length) {
        const friends = await connectedIds();
        if (v.with.some((id: string) => !UUID.test(id) || !friends.has(id))) return say("You can tag people you're connected with.");
      }
      const { data: history } = await db.from("workouts").select("lifts, cardio, done_on").eq("lifter_id", me.id);
      const prs = findPRs(v, history ?? []);
      const flags = flagsFor(v, history ?? [], { sex: me.sex, weight_kg: me.stats?.weight_kg });
      const s = summarize(v);
      const { data: row, error } = await db.from("workouts").insert({
        lifter_id: me.id, title: v.title, kind: v.kind, done_on: v.done_on, tz: v.tz, duration_min: v.duration_min, gym: v.gym, notes: v.notes,
        feel: v.feel, visibility: v.visibility, lifts: v.lifts, cardio: v.cardio, with_ids: v.with, prs, flags,
        volume_kg: s.volume, distance_km: s.km, minutes: s.minutes,
      }).select("*").single();
      if (error || !row) { console.error("log_workout", error); return say("Couldn't save the workout just now. Try again.", 500); }
      // new bests raise the profile stats (only ever up for lifts and cardio, down for the mile)
      const patch = statsFrom(v, me.stats ?? {});
      if (Object.keys(patch).length) {
        const merged = checkStats({ ...(me.stats ?? {}), ...patch });
        if (merged.ok) { const { sex: _s, ...rest } = merged.value as any; await db.from("lifters").update({ stats: rest }).eq("id", me.id); me.stats = rest; }
      }
      const [view] = await views([row]);
      return json({ workout: view, prs, stats: patch, me: meView() });
    }

    case "delete_workout": {
      const no = needMe() ?? await slow("delete_workout", 60, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!w || w.lifter_id !== me.id) return say("Only you can delete your workout.", 403);
      await db.from("workouts").delete().eq("id", w.id);
      return json({ ok: true });
    }

    case "feed": {
      const no = await reading(); if (no) return no;
      const scope = ["all", "connections", "mine"].includes(body.scope) ? body.scope : "all";
      const limit = feedLimit(body.limit), before = body.before == null ? null : feedCursor(body.before);
      if (body.before != null && !(before && UUID.test(before.id))) return say("That page of the feed doesn't exist.");
      if (scope !== "all" && !me) return json({ workouts: [], next: null });
      const friends = await connectedIds();
      // the database does the coarse cut (whose, or shared with everyone and not hidden) and the order; canSee and the
      // banned check below are the rules. Values are quoted for PostgREST: a timestamp holds "." and ":".
      const q = (v: string) => `"${v}"`;
      const authors = scope === "mine" ? [me.id] : [...friends, ...(me ? [me.id] : [])];
      const whose = authors.length ? `lifter_id.in.(${authors.map(q).join(",")})` : "";
      const vis = scope !== "all" ? whose : whose ? `or(${whose},and(visibility.eq.everyone,hidden_at.is.null))` : "and(visibility.eq.everyone,hidden_at.is.null)";
      if (!vis) return json({ workouts: [], next: null });
      // a page is filled from batches, so private and banned members' workouts the cut lets through don't leave it short;
      // after a few batches it goes back as it is (maybe short), with a cursor at the last row looked at
      const out: any[] = []; let at = before, more = true, scanned: any = null;
      for (let round = 0; round < 4 && more && out.length <= limit; round++) {
        const cur = at ? `or(created_at.lt.${q(at.at)},and(created_at.eq.${q(at.at)},id.lt.${q(at.id)}))` : "";
        const size = limit * 2 + 10;
        const { data } = await db.from("workouts").select("*").or(`and(${[vis, cur].filter(Boolean).join(",")})`)
          .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(size);
        const rows = data ?? [];
        more = rows.length === size;
        if (!rows.length) break;
        scanned = rows[rows.length - 1]; at = { at: scanned.created_at, id: scanned.id };
        // banned members' workouts drop out of other people's feeds
        const who = await people(rows.map((r: any) => r.lifter_id));
        out.push(...rows.filter((w: any) => canSee(w, friends) && (w.lifter_id === me?.id || !who.get(w.lifter_id)?.banned_at)));
      }
      const shown = out.slice(0, limit), last = out.length > limit ? shown[shown.length - 1] : more ? scanned : null;
      return json({ workouts: await views(shown), next: last ? { at: last.created_at, id: last.id } : null });
    }

    case "comments": {
      const no = await reading(); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      const { data } = await db.from("workout_comments").select("*").eq("workout_id", w.id).is("hidden_at", null).order("created_at");
      const who = await people((data ?? []).map((c: any) => c.lifter_id));
      const shownC = (data ?? []).filter((c: any) => c.lifter_id === me?.id || !who.get(c.lifter_id)?.banned_at);   // banned authors drop out (scan #47)
      return json({ comments: shownC.map((c: any) => ({
        id: c.id, body: c.body, created_at: c.created_at, author: who.get(c.lifter_id) ? pub(who.get(c.lifter_id)) : { id: c.lifter_id, name: "Member", level: null },
        mine: !!me && c.lifter_id === me.id, can_delete: !!me && (c.lifter_id === me.id || w.lifter_id === me.id),
      })) });
    }

    case "spot": {
      const no = needMe() ?? await slow("spot", 300, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      if (w.lifter_id === me.id) return say("You can't spot your own workout.");
      if (body.on === true) await db.from("workout_spots").insert({ workout_id: w.id, lifter_id: me.id });   // a repeat is a duplicate key: ignored
      else await db.from("workout_spots").delete().eq("workout_id", w.id).eq("lifter_id", me.id);
      const { count } = await db.from("workout_spots").select("lifter_id", { count: "exact", head: true }).eq("workout_id", w.id);
      return json({ spots: count ?? 0, spotted: body.on === true });
    }

    case "comment": {
      const no = needGood() ?? await slow("comment", 60, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      const c = checkComment(body.body, WLIMITS.comment, { contact: true });   // strangers read comments: no contact details
      if (!c.ok) return say(c.reason);
      await db.from("workout_comments").insert({ workout_id: w.id, lifter_id: me.id, body: c.value });
      if (w.lifter_id !== me.id) {
        const day = nowIso().slice(0, 10);
        const { error: dup } = await db.from("sent_messages").insert({ kind: "workout_comment", ref: `${w.id}:${day}` });
        if (!dup) {
          const { data: owner } = await db.from("lifters").select("email, email_ok").eq("id", w.lifter_id).maybeSingle();
          if (owner && owner.email_ok !== false) await sendEmail(owner.email, `${shortName(me.display_name)} commented on ${w.title}`, page("New comment",
            para(`${shortName(me.display_name)} commented on your workout “${w.title}”.`) + para("Open the feed to read it and reply."),
            site() ? { href: `${site()}/#you`, label: "See it" } : undefined));
        }
      }
      return json({ ok: true });
    }

    case "delete_comment": {
      const no = needMe() ?? await slow("delete_comment", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That comment is gone.", 404);
      const { data: c } = await db.from("workout_comments").select("*").eq("id", body.id).maybeSingle();
      const w = c ? await oneWorkout(c.workout_id) : null;
      if (!c || (c.lifter_id !== me.id && w?.lifter_id !== me.id)) return say("You can delete your own comments, and comments on your workouts.", 403);
      await db.from("workout_comments").delete().eq("id", c.id);
      return json({ ok: true });
    }

    case "progress": {
      const no = needMe() ?? await reading(); if (no) return no;
      const { data } = await db.from("workouts").select("*").eq("lifter_id", me.id).order("done_on", { ascending: false }).limit(500);
      return json({ workouts: await views((data ?? []).sort(newest)) });
    }

    case "member_workouts": {
      const no = await reading(); if (no) return no;
      if (!UUID.test(String(body.id))) return json({ workouts: [] });
      // a banned member's workouts aren't served to anyone else (scan #47)
      if (body.id !== me?.id && (await people([body.id])).get(body.id)?.banned_at) return json({ workouts: [] });
      const friends = await connectedIds();
      const { data } = await db.from("workouts").select("*").eq("lifter_id", body.id).order("done_on", { ascending: false }).limit(60);
      return json({ workouts: await views((data ?? []).filter((w: any) => canSee(w, friends)).sort(newest).slice(0, 30)) });
    }

    case "leaderboard": {
      const no = await slow("board_read", 120, 10); if (no) return no;   // the heaviest read: up to 5000 rows a call
      const kind = ["maxes", "week", "consistency", "connections"].includes(body.kind) ? body.kind : "maxes";
      const sex = body.sex === "male" || body.sex === "female" ? body.sex : "";
      const tz = typeof body.tz === "string" && body.tz.length < 60 ? body.tz : "UTC";
      const today = todayIn(tz, nowDate()), start = weekStart(today);
      // the Women's / Men's boards list only members who chose to be there (scan #21: the filter would tell anyone their sex)
      const shown = (l: any) => l && !l.banned_at && (!sex || (l.sex === sex && l.show_on_sex_boards === true));
      const row = (l: any, value: number, extra: any = {}) => ({ member: pub(l), me: !!me && l.id === me.id, value, ...extra });

      if (kind === "maxes") {
        const event = ["total", "bench", "squat", "deadlift", "mile"].includes(body.event) ? body.event : "total";
        const { data } = await db.from("test_results").select("session_id, lifter_id, event, value, bodyweight_kg, gym").eq("status", "confirmed").limit(5000);
        // results from a Test Day that was called off or taken down don't count (scan #7)
        const sids = [...new Set((data ?? []).map((r: any) => r.session_id))];
        // (a cancel stamped after the start, from before delete refused that, leaves its witnessed results standing)
        const { data: off } = sids.length ? await db.from("lift_sessions").select("id, status, hidden_at, cancelled_at, starts_at").in("id", sids) : { data: [] };
        const voided = (x: any) => !!x.hidden_at || (x.status !== "open" && !(x.cancelled_at && Date.parse(x.cancelled_at) >= Date.parse(x.starts_at)));
        const gone = new Set((off ?? []).filter(voided).map((x: any) => x.id));
        const all = (data ?? []).filter((r: any) => !gone.has(r.session_id)).map((r: any) => ({ ...r, value: Number(r.value), bodyweight_kg: Number(r.bodyweight_kg) }));
        const gym = typeof body.gym === "string" ? body.gym : "";
        const ranked = maxesBoard(all.filter((r) => !gym || r.gym === gym), event);
        const who = await people(ranked.map((r) => r.lifter_id));
        const rows = ranked.filter((r) => shown(who.get(r.lifter_id))).slice(0, 100).map((r) => row(who.get(r.lifter_id), r.score, r));
        return json({ rows, gyms: [...new Set(all.map((r) => r.gym).filter(Boolean))].sort(), week_start: start });
      }

      const since = kind === "consistency" ? addDays(today, -27) : start;
      const friends = await connectedIds();
      if (kind === "connections" && !me) return json({ rows: [], week_start: start });
      let q = db.from("workouts").select("id, lifter_id, visibility, lifts, cardio, duration_min, done_on, flags, cleared_at, rejected_at").gte("done_on", since).is("hidden_at", null).is("rejected_at", null);
      if (kind !== "connections") q = q.eq("visibility", "everyone");
      else q = q.in("lifter_id", [me.id, ...friends]);
      const { data } = await q.limit(5000);
      let ws = (data ?? []).filter((w: any) => w.visibility !== "only_me");
      const { data: cf } = ws.length ? await db.from("workout_confirms").select("workout_id").in("workout_id", ws.map((w: any) => w.id)) : { data: [] };
      const confirmed = new Set((cf ?? []).map((c: any) => c.workout_id));
      ws = ws.map((w: any) => ({ ...w, verified: confirmed.has(w.id), cleared: !!w.cleared_at, rejected: !!w.rejected_at }));
      ws = kind === "week" ? ws.filter((w: any) => w.verified && !w.rejected) : ws.filter(countsOnBoards);
      const metric = ["volume_bw", "km", "minutes", "count"].includes(body.metric) ? body.metric : "volume_bw";
      const byLifter = new Map<string, any[]>();
      for (const w of ws) byLifter.set(w.lifter_id, [...(byLifter.get(w.lifter_id) ?? []), w]);
      if (me && !byLifter.has(me.id)) byLifter.set(me.id, []);
      const who = await people([...byLifter.keys()]);
      const rows = [...byLifter].map(([id, list]) => ({ l: who.get(id), list })).filter(({ l }) => shown(l))
        .filter(({ l }) => kind !== "connections" || l.id === me.id || friends.has(l.id))
        .map(({ l, list }) => kind === "consistency" ? row(l, trainingDays(list, today))
          : row(l, boardScore(list, metric, l.stats?.weight_kg), { noWeight: metric === "volume_bw" && !l.stats?.weight_kg }))
        .filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value).slice(0, 100);
      return json({ rows, week_start: start });
    }

    case "confirm_workout": {
      const no = needGood() ?? await slow("confirm", 60, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!w || w.lifter_id === me.id || !(w.with_ids ?? []).includes(me.id) || w.visibility === "only_me") return say("Only a partner tagged on this workout can confirm it.", 403);
      if (w.rejected_at) return say("A moderator kept this workout off the boards.", 409);   // a confirm can't undo it (scan #54)
      if (!(await connectedIds()).has(w.lifter_id)) return say("You can confirm workouts for people you're connected with.", 403);
      const month = String(w.done_on).slice(0, 7);
      const { data: theirs } = await db.from("workouts").select("id, done_on").eq("lifter_id", w.lifter_id);
      const sameMonth = (theirs ?? []).filter((x: any) => String(x.done_on).slice(0, 7) === month).map((x: any) => x.id);
      const { data: mine } = sameMonth.length ? await db.from("workout_confirms").select("workout_id").eq("lifter_id", me.id).in("workout_id", sameMonth) : { data: [] };
      const already = (mine ?? []).some((c: any) => c.workout_id === w.id);
      if (!already && (mine ?? []).length >= PAIR_CAP) {
        const { data: a } = await db.from("lifters").select("display_name").eq("id", w.lifter_id).maybeSingle();
        return say(`You've confirmed ${PAIR_CAP} of ${shortName(a?.display_name ?? "their")}'s workouts this month. The limit keeps the boards honest.`, 409);
      }
      if (!already) await db.from("workout_confirms").insert({ workout_id: w.id, lifter_id: me.id });
      const [view] = await views([w]);
      return json({ workout: view });
    }

    case "to_confirm": {
      const no = needMe(); if (no) return no;
      const since = addDays(todayIn("UTC", nowDate()), -15);
      const { data: recent } = await db.from("workouts").select("*").gte("done_on", since).is("hidden_at", null).limit(2000);
      // Only me stays only theirs; a workout a moderator kept off the boards has nothing to confirm (scan #11, #54)
      const tagged = (recent ?? []).filter((w: any) => w.lifter_id !== me.id && (w.with_ids ?? []).includes(me.id) && w.visibility !== "only_me" && !w.rejected_at);
      const { data: done } = tagged.length ? await db.from("workout_confirms").select("workout_id").eq("lifter_id", me.id).in("workout_id", tagged.map((w: any) => w.id)) : { data: [] };
      const doneIds = new Set((done ?? []).map((c: any) => c.workout_id));
      const sids = await myTestDayIds();
      const { data: pend } = sids.length ? await db.from("test_results").select("lifter_id, entered_by").in("session_id", sids).eq("status", "pending") : { data: [] };
      return json({ workouts: await views(tagged.filter((w: any) => !doneIds.has(w.id)).sort(newest)), results: (pend ?? []).filter((r: any) => r.lifter_id !== me.id && r.entered_by !== me.id).length });
    }

    case "test_days": {
      const no = needMe() ?? await reading(); if (no) return no;
      const sids = await myTestDayIds();
      const out = [];
      for (const id of sids) out.push(await testDayView(id));
      return json({ testDays: out.filter(Boolean).sort((a: any, b: any) => String(b.starts_at).localeCompare(String(a.starts_at))) });
    }

    case "record_result": {
      const no = needGood() ?? await slow("result", 120, 60); if (no) return no;
      const s = UUID.test(String(body.session_id)) ? (await db.from("lift_sessions").select("*").eq("id", body.session_id).maybeSingle()).data : null;
      if (!s || s.focus !== TEST_DAY || s.host_id !== me.id) return say("Only the host records Test Day results.", 403);
      if (calledOff(s)) return say(CALLED_OFF, 409);
      if (Date.parse(s.starts_at) > nowMs()) return say("Record results once the Test Day has started.", 409);
      if (nowMs() - Date.parse(s.starts_at) > 7 * 864e5) return say("Results can be added for 7 days after a Test Day.", 409);
      const attendees = [s.host_id, ...(await partnerIdsOf(s.id))];
      if (!attendees.includes(body.lifter_id)) return say("Pick someone who was at this Test Day.");
      const c = checkResult(body);
      if (!c.ok) return say(c.reason);
      // a correction replaces an unconfirmed entry for the same lift
      const { data: old } = await db.from("test_results").select("id, status").eq("session_id", s.id).eq("lifter_id", body.lifter_id).eq("event", c.value.event);
      for (const o of (old ?? []).filter((x: any) => x.status !== "confirmed")) await db.from("test_results").delete().eq("id", o.id);
      // one pending row per lifter and lift (test_results_one_pending): a second tap that lands at once is that same save
      const { error: dup } = await db.from("test_results").insert({ session_id: s.id, lifter_id: body.lifter_id, ...c.value, gym: s.gym, done_on: String(s.date).slice(0, 10), entered_by: me.id, status: "pending" });
      if (dup && dup.code !== "23505") { console.error("record_result", dup); return say("Couldn't save the result just now. Try again.", 500); }
      return json({ ok: true });
    }

    case "remove_result": {
      const no = needMe() ?? await slow("result", 120, 60); if (no) return no;
      const r = UUID.test(String(body.id)) ? (await db.from("test_results").select("*").eq("id", body.id).maybeSingle()).data : null;
      if (!r || r.entered_by !== me.id || r.status === "confirmed") return say("You can remove results you entered that aren't confirmed yet.", 403);
      await db.from("test_results").delete().eq("id", r.id);
      return json({ ok: true });
    }

    case "confirm_result": {
      const no = needGood() ?? await slow("result", 120, 60); if (no) return no;
      const r = UUID.test(String(body.id)) ? (await db.from("test_results").select("*").eq("id", body.id).maybeSingle()).data : null;
      const s = r ? (await db.from("lift_sessions").select("id, host_id, status, hidden_at").eq("id", r.session_id).maybeSingle()).data : null;
      if (!r || !s || ![s.host_id, ...(await partnerIdsOf(s.id))].includes(me.id)) return say("Only someone who was at the Test Day can confirm.", 403);
      if (calledOff(s)) return say(CALLED_OFF, 409);
      if (r.lifter_id === me.id) return say("Someone else has to confirm your own result.", 403);
      if (r.entered_by === me.id) return say("Another attendee has to confirm the results you entered.", 403);
      if (r.status !== "pending") return json({ ok: true, status: r.status });
      const { data: lifter } = await db.from("lifters").select("id, sex, stats").eq("id", r.lifter_id).maybeSingle();
      const res = { ...r, value: Number(r.value), bodyweight_kg: Number(r.bodyweight_kg) };
      const status = resultLooksWrong(res, lifter?.sex) ? "flagged" : "confirmed";
      await db.from("test_results").update({ status, confirmed_by: me.id, confirmed_at: nowIso() }).eq("id", r.id);
      if (status === "confirmed" && lifter) await raiseFrom(lifter, res);
      return json({ ok: true, status });
    }

    case "mod_flags": {
      const no = needMod(); if (no) return no;
      const since = addDays(todayIn("UTC", nowDate()), -30);
      const { data: ws } = await db.from("workouts").select("*").gte("done_on", since).is("hidden_at", null).is("cleared_at", null).is("rejected_at", null).limit(2000);
      const flagged = (await views((ws ?? []).filter((w: any) => (w.flags ?? []).length))).filter((w: any) => !w.verified);
      const { data: rs } = await db.from("test_results").select("*").eq("status", "flagged");
      const who = await people([...(rs ?? []).map((r: any) => r.lifter_id), ...(rs ?? []).map((r: any) => r.confirmed_by)]);
      const anon = (id: string) => (who.get(id) ? pub(who.get(id)) : { id, name: "Member", level: null });
      return json({ workouts: flagged, results: (rs ?? []).map((r: any) => ({ id: r.id, event: r.event, value: Number(r.value), bodyweight_kg: Number(r.bodyweight_kg), gym: r.gym, done_on: String(r.done_on).slice(0, 10), member: anon(r.lifter_id), confirmed_by: anon(r.confirmed_by) })) });
    }

    case "mod_clear": {
      const no = needMod(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That's gone.", 404);
      const ok = body.ok === true, now = nowIso();
      if (body.type === "workout") {
        await db.from("workouts").update(ok ? { cleared_at: now } : { rejected_at: now }).eq("id", body.id);
      } else {
        const { data: r } = await db.from("test_results").select("*").eq("id", body.id).maybeSingle();
        if (!r) return say("That result is gone.", 404);
        await db.from("test_results").update({ status: ok ? "confirmed" : "rejected" }).eq("id", r.id);
        if (ok) { const { data: l } = await db.from("lifters").select("id, stats").eq("id", r.lifter_id).maybeSingle(); if (l) await raiseFrom(l, { ...r, value: Number(r.value) }); }
      }
      return json({ ok: true });
    }

    case "inbox": {
      // the partner threads (an accepted connection); a session chat is reached from its Locked in card, and a blocked pair
      // is never listed
      const no = needMe(); if (no) return no;
      const { data: out } = await db.from("lift_messages").select("*").eq("sender_id", me.id).order("created_at", { ascending: false }).limit(300);
      const { data: inn } = await db.from("lift_messages").select("*").eq("recipient_id", me.id).order("created_at", { ascending: false }).limit(300);
      const friends = await connectedIds();
      const { data: b1 } = await db.from("lift_blocks").select("blocked_id").eq("blocker_id", me.id);
      const { data: b2 } = await db.from("lift_blocks").select("blocker_id").eq("blocked_id", me.id);
      const blocked = new Set([...(b1 ?? []).map((r: any) => r.blocked_id), ...(b2 ?? []).map((r: any) => r.blocker_id)]);
      const threads = new Map<string, any>();
      for (const m of [...(out ?? []), ...(inn ?? [])]) {
        const other = m.sender_id === me.id ? m.recipient_id : m.sender_id;
        if (!friends.has(other) || blocked.has(other)) continue;
        const t = threads.get(other) ?? { other, unread: 0, last: null };
        if (!t.last || m.created_at >= t.last.at) t.last = { body: m.body, at: m.created_at, mine: m.sender_id === me.id };
        if (m.recipient_id === me.id && !m.read_at) t.unread++;
        threads.set(other, t);
      }
      const who = await people([...threads.keys()]);
      const list = [...threads.values()].filter((t) => who.get(t.other)).map((t) => ({ member: pub(who.get(t.other)), unread: t.unread, last: t.last }))
        .sort((a, b) => b.last.at.localeCompare(a.last.at));
      return json({ threads: list, unread: list.reduce((n, t) => n + t.unread, 0) });
    }

    case "thread": {
      const no = needMe(); if (no) return no;
      if (!UUID.test(String(body.id)) || body.id === me.id) return say(CHAT_GONE, 404);
      const { data: them } = await db.from("lifters").select("id, display_name, level").eq("id", body.id).maybeSingle();
      if (!them) return say(CHAT_GONE, 404);
      const f = await chatOf(body.id);
      // the blocked member gets the same answer as for a member who isn't there (GC 1, S27)
      if (f.theirs) return say(CHAT_GONE, 404);
      const all = await pairMessages(body.id);
      const st = stateOf(f, all, body.id);
      // what may be read: partners, a session chat open or closed within 30 days, and my own block for 30 days after it
      const keep = CHAT.readDays * 864e5;
      const readable = f.partner || !!f.chat || (!!f.mine && nowMs() < Date.parse(f.mine.created_at) + keep);
      const shown = readable ? all.slice(-200) : [];
      if (shown.some((m: any) => m.recipient_id === me.id && !m.read_at)) await db.from("lift_messages").update({ read_at: nowIso() }).eq("sender_id", body.id).eq("recipient_id", me.id).is("read_at", null);
      const s0 = f.chat ? f.chat.session : null;
      // a session chat between two people who trained and aren't partners offers Keep (G7, GC-E15); never to the blocker
      const kn = !f.partner && !f.mine && !me.banned_at && s0 ? (await keepFacts(db, me.id, body.id)).next : "";
      const canK = canKeep(kn) || kn === "accept";
      return json({ member: pub(them), connected: f.partner, mode: st.mode, can_type: st.can_type && !me.banned_at, wait: st.wait, full: st.full, closes_at: st.closes_at,
        session: s0 ? { id: s0.id, focus: s0.focus, date: String(s0.date).slice(0, 10), start_min: s0.start_min, tz: s0.tz, starts_at: s0.starts_at } : null,
        can_keep: canK, blocked: !!f.mine, quick: QUICK,
        messages: shown.map((m: any) => ({ id: m.id, body: m.body, at: m.created_at, mine: m.sender_id === me.id, quick: m.quick ?? null })) });
    }

    case "send": {
      const no = needGood() ?? needName() ?? await slow("message", 120, 60); if (no) return no;
      if (!UUID.test(String(body.id)) || body.id === me.id) return say(CHAT_CLOSED, 403);
      const { data: them } = await db.from("lifters").select("id, display_name, email, email_ok").eq("id", body.id).maybeSingle();
      if (!them) return say(CHAT_CLOSED, 403);
      const f = await chatOf(body.id);
      const all = await pairMessages(body.id);
      const st = stateOf(f, all, body.id);
      // a stranger, a request not yet locked, a chat past T + 3 h, a lock that ended, a block either way: all closed
      if (st.mode === "closed") return say(CHAT_CLOSED, 403);
      const name = shortName(them.display_name);
      const quick = body.quick == null ? null : String(body.quick);
      let text = "";
      if (quick != null) { text = quickText(quick) ?? ""; if (!text) return say("Pick one of the quick replies."); }
      if (st.wait) return say(`Wait for ${name} to answer.`, 429);
      if (st.full) return say("That's the limit for this chat. Pick it up at the gym.", 429);
      if (quick == null) {
        if (st.mode === "session" && !st.can_type) return say(`Quick replies until ${name} answers.`, 403);
        const c = checkComment(body.body, st.mode === "partner" ? CHAT.partnerMax : CHAT.sessionMax);
        if (!c.ok) return say(c.reason);
        const hit = st.mode === "session" ? contactIn(c.value) : "";
        if (hit) return say(`Take out "${hit}". Contact details are for partners you keep.`);
        text = c.value;
      }
      const { data: m, error } = await db.from("lift_messages").insert({ sender_id: me.id, recipient_id: body.id, body: text,
        session_id: st.mode === "session" ? f.chat!.session.id : null, quick }).select("*").single();
      if (error || !m) { console.error("send", error); return say("Couldn't send just now. Try again.", 500); }
      // one msg notice per unread run: keyed by the first of my messages they haven't read yet (in-app only)
      const unread = [...all, m].filter((x: any) => x.sender_id === me.id && !x.read_at);
      const first = unread[0] ?? m;
      await tell(db, noticesFor("send", { code: "ok" }, { me: me.id, target: body.id, first_id: first.id, text: first.body, names: { [me.id]: shortName(me.display_name) }, at: nowDate() }));
      // a nudge (never the message itself) at most once a day per pair
      const day = nowIso().slice(0, 10);
      const { error: dup } = await db.from("sent_messages").insert({ kind: "message_nudge", ref: `${me.id}:${body.id}:${day}` });
      if (!dup && them.email_ok !== false) await sendEmail(them.email, `New message from ${shortName(me.display_name)}`, page("You have a message",
        para(`${shortName(me.display_name)} sent you a message on Spot Me.`) + para("Messages stay on Spot Me. Open Sessions to read and reply."),
        site() ? { href: `${site()}/#sessions`, label: "Read it" } : undefined));
      return json({ message: { id: m.id, body: m.body, at: m.created_at, mine: true, quick } });
    }

    case "report": {
      const no = needMe() ?? await slow("report", 10, 24 * 60); if (no) return no;
      const kind = ["workout", "comment", "message", "photo"].includes(body.kind) ? body.kind : "";
      if (!kind || !UUID.test(String(body.id))) return say("Pick what you're reporting.");
      const reason = String(body.reason ?? "");
      if (!REASONS.includes(reason)) return say("Pick a reason.");
      const details = String(body.text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, LIMITS.reason);
      const friends = await connectedIds();
      let excerpt = "";
      if (kind === "workout") { const w = await oneWorkout(body.id); if (!canSee(w, friends) || w.lifter_id === me.id) return say("That workout is gone.", 404); excerpt = `${w.title}: ${w.notes}`; }
      if (kind === "comment") {
        const { data: c } = await db.from("workout_comments").select("*").eq("id", body.id).maybeSingle();
        if (!c || c.hidden_at || !canSee(await oneWorkout(c.workout_id), friends)) return say("That comment is gone.", 404); excerpt = c.body;
      }
      if (kind === "message") {
        const { data: m } = await db.from("lift_messages").select("*").eq("id", body.id).maybeSingle();
        if (!m || m.recipient_id !== me.id) return say("You can report messages sent to you.", 403); excerpt = m.body;
      }
      if (kind === "photo") {
        // a shown photo of someone else's (slice PHOTO): never my own, a hidden or deleted one, a banned member's or a blocked pair's
        const { data: ph } = await db.from("lift_photos").select("*").eq("id", body.id).maybeSingle();
        const { data: owner } = ph ? await db.from("lifters").select("banned_at").eq("id", ph.lifter_id).maybeSingle() : { data: null };
        if (!ph || ph.status !== "live" || ph.hidden_at || ph.deleted_at || ph.lifter_id === me.id || !owner || owner.banned_at || (await blockedIds()).has(ph.lifter_id)) return say("That photo is gone.", 404);
        excerpt = `Photo: ${ph.stamp}`;
      }
      const { error } = await db.from("lift_reports").insert({ reporter_id: me.id, subject_type: kind, subject_id: body.id, reason, details });
      if (error && error.code !== "23505") { console.error("report", error); return say("Couldn't send the report just now. Try again.", 500); }
      if (error) return json({ ok: true });
      const count = await reportsCounting(kind, body.id);
      let hidden = false;
      if ((kind === "workout" || kind === "comment" || kind === "photo") && count >= HIDE_AFTER_REPORTS) {
        await db.from(kind === "workout" ? "workouts" : kind === "photo" ? "lift_photos" : "workout_comments").update({ hidden_at: nowIso() }).eq("id", body.id).is("hidden_at", null);
        hidden = true;
      }
      const mod = Deno.env.get("MODERATOR_EMAIL");
      if (mod) await sendEmail(mod, `Report: ${reason} (${kind})${hidden ? " hidden" : ""}`, page(`New report: ${reason}`,
        para(`A ${kind} was reported. Open reports on it from members in good standing: ${count}.`) + para(`“${excerpt.slice(0, 300)}”`) + (details ? para(`What they said: ${details}`) : "") +
        (hidden ? para(`It reached ${HIDE_AFTER_REPORTS} reports and is hidden.`) : "") + para("Decide in the Moderate tab on Spot Me."),
        site() ? { href: `${site()}/#mod`, label: "Open the queue" } : undefined));
      return json({ ok: true });
    }

    case "settings_save": {
      const no = needMe() ?? await slow("settings", 30, 60); if (no) return no;
      const email_ok = body.email_ok === true;
      await db.from("lifters").update({ email_ok }).eq("id", me.id);
      me.email_ok = email_ok;
      return json({ me: meView() });
    }

    case "delete_account": {
      const no = needMe() ?? await slow("delete", 5, 60); if (no) return no;
      // everything ahead of them ends first, and the people it involved are told while their name can still be read
      // (SPEC 3.6): their hosted sessions are called off, the hosts of sessions they were locked into hear they can't make
      // it (scan #90), their requests and asks close. If this fails, nothing is deleted.
      if (!(await release(db, me.id))) return say("Couldn't delete the account just now. Try again, or contact the moderators.", 500);
      // their rate-limit rows go too (keyed by member id; older rows were keyed by email)
      await db.from("request_log").delete().like("key", `%:m:${me.id}`);
      await db.from("request_log").delete().like("key", `%:email:${String(me.email ?? "").toLowerCase().replace(/[\\%_]/g, "\\$&")}`);
      // their gym photos' images (slice PHOTO): storage doesn't cascade, so they go first
      const { data: shots } = await db.from("lift_photos").select("path").eq("lifter_id", me.id);
      await dropImage(db, (shots ?? []).map((x: any) => x.path));
      // the auth user goes; every row of theirs follows by "on delete cascade". On the lock-in schema the lifters_release
      // trigger first calls their upcoming sessions off and releases their partners (schema.sql, after lift_release)
      const { error } = await db.auth.admin.deleteUser(me.id);
      if (error) { console.error("delete_account", error); return say("Couldn't delete the account just now. Try again, or contact the moderators.", 500); }
      return json({ ok: true });
    }

    case "mod_reports": {
      const no = needMod(); if (no) return no;
      const { data } = await db.from("lift_reports").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(200);
      const reports = data ?? [];
      const who = await people(reports.map((r: any) => r.reporter_id));
      const out = [];
      for (const r of reports) {
        let subject: any = null;
        if (r.subject_type === "session") {
          const { data: s } = await db.from("lift_sessions").select("*").eq("id", r.subject_id).maybeSingle();
          if (s) { const h = (await people([s.host_id])).get(s.host_id); subject = { label: `Session: ${s.focus} at ${s.gym}`, body: s.note ?? "", member: h ? pub(h) : { id: s.host_id, name: "Member" }, hidden: !!s.hidden_at }; }
        } else if (r.subject_type === "workout") {
          const w = await oneWorkout(r.subject_id);
          if (w) { const a = (await people([w.lifter_id])).get(w.lifter_id); subject = { label: `Workout: ${w.title}`, body: w.notes ?? "", member: a ? pub(a) : { id: w.lifter_id, name: "Member" }, hidden: !!w.hidden_at }; }
        } else if (r.subject_type === "comment") {
          const { data: c } = await db.from("workout_comments").select("*").eq("id", r.subject_id).maybeSingle();
          if (c) { const a = (await people([c.lifter_id])).get(c.lifter_id); subject = { label: "Comment", body: c.body, member: a ? pub(a) : { id: c.lifter_id, name: "Member" }, hidden: !!c.hidden_at }; }
        } else if (r.subject_type === "photo") {
          // slice PHOTO: the photo as it is, with a signed link while its image still exists (a refused one's is gone)
          const { data: ph } = await db.from("lift_photos").select("*").eq("id", r.subject_id).maybeSingle();
          if (ph) {
            const a = (await people([ph.lifter_id])).get(ph.lifter_id), links = await photoLinks(db, ph.deleted_at ? [] : [ph]);
            subject = { label: ph.status === "refused" ? "Photos refused by the screen" : "Photo", body: ph.stamp, photo: links.get(ph.path) ?? "",
              member: a ? pub(a) : { id: ph.lifter_id, name: "Member" }, hidden: !!ph.hidden_at };
          }
        } else if (r.subject_type === "message") {
          const { data: m } = await db.from("lift_messages").select("*").eq("id", r.subject_id).maybeSingle();
          if (m) { const a = (await people([m.sender_id])).get(m.sender_id); subject = { label: "Message", body: m.body, member: a ? pub(a) : { id: m.sender_id, name: "Member" }, hidden: false }; }
        } else {
          const a = (await people([r.subject_id])).get(r.subject_id);
          // a reported member's Shows up counts (SPEC 3.6, LK5): here for moderators, and nowhere else
          const { data: rl } = await db.from("lifters").select("rely").eq("id", r.subject_id).maybeSingle();
          const c = rl?.rely ?? {};
          // their mood as stored (slice MOOD), so a moderator sees what was reported; Hide it clears it
          if (a) subject = { label: "Member", body: a.mood ? `Mood: ${a.mood}` : "", mood: !!a.mood, member: pub(a), hidden: false,
            rely: { kept: Number(c.kept) || 0, late: Number(c.late) || 0, no_show: Number(c.no_show) || 0, counted: Number(c.counted) || 0 } };
        }
        out.push({ id: r.id, kind: r.subject_type, reason: r.reason, text: r.details ?? "", at: r.created_at,
          count: reports.filter((x: any) => x.subject_type === r.subject_type && x.subject_id === r.subject_id).length,
          // the cron's own items (late exits by Block, LK8) are filed under the member themselves: say who really added them
          reporter: (r.reporter_id === r.subject_id && r.subject_type === "lifter") || (r.subject_type === "photo" && r.reason === AUTO_PHOTO_REASON) ? { id: r.reporter_id, name: "Spot Me (automatic)" }
            : who.get(r.reporter_id) ? pub(who.get(r.reporter_id)) : { id: r.reporter_id, name: "Member" }, subject });
      }
      return json({ reports: out });
    }

    case "mod_resolve": {
      const no = needMod(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That report is gone.", 404);
      const { data: r } = await db.from("lift_reports").select("*").eq("id", body.id).maybeSingle();
      if (!r) return say("That report is gone.", 404);
      const now = nowIso();
      const table: Record<string, string> = { session: "lift_sessions", workout: "workouts", comment: "workout_comments", photo: "lift_photos" };
      // a moderator taking a session down ends it for everyone in it, and tells them (S6b); three reports only hide (S6a)
      if (body.hide === true && r.subject_type === "session") { if (!(await takeDown(db, r.subject_id))) return say("Couldn't save that just now. Nothing was changed. Try again.", 500); }
      else if (body.hide === true && table[r.subject_type]) await db.from(table[r.subject_type]).update({ hidden_at: now }).eq("id", r.subject_id);
      else if (body.hide === true && r.subject_type === "lifter") await db.from("lifters").update({ mood: null, mood_at: null }).eq("id", r.subject_id);   // a reported mood (slice MOOD)
      if (body.ban === true) {
        let who = r.subject_type === "lifter" ? r.subject_id : null;
        if (r.subject_type === "session") who = (await db.from("lift_sessions").select("host_id").eq("id", r.subject_id).maybeSingle()).data?.host_id;
        if (r.subject_type === "workout") who = (await oneWorkout(r.subject_id))?.lifter_id;
        if (r.subject_type === "comment") who = (await db.from("workout_comments").select("lifter_id").eq("id", r.subject_id).maybeSingle()).data?.lifter_id;
        if (r.subject_type === "message") who = (await db.from("lift_messages").select("sender_id").eq("id", r.subject_id).maybeSingle()).data?.sender_id;
        if (r.subject_type === "photo") who = (await db.from("lift_photos").select("lifter_id").eq("id", r.subject_id).maybeSingle()).data?.lifter_id;
        // a ban releases everything they had ahead of them (scan #9, #47, #76): hosted sessions off, their locks and
        // requests end, asks close, presence goes, and everyone involved is told
        if (who && who !== me.id) {
          await db.from("lifters").update({ banned_at: now }).eq("id", who);
          // the ban is already written, so the sentence says so; trying again is safe (lift_release is idempotent)
          if (!(await release(db, who))) return say("The ban is saved, but their sessions couldn't be released just now. Try again.", 500);
        }
      }
      // one decision closes every open report on the same thing; Dismiss puts back what the reports hid (scan #53),
      // never what a moderator took down: once any report on it was actioned, it stays hidden (scan #75)
      const status = body.outcome === "dismissed" ? "dismissed" : "actioned";
      if (status === "dismissed" && body.hide !== true && table[r.subject_type]) {
        const { count: acted } = await db.from("lift_reports").select("id", { count: "exact", head: true }).eq("subject_type", r.subject_type).eq("subject_id", r.subject_id).eq("status", "actioned");
        if (!acted) await db.from(table[r.subject_type]).update({ hidden_at: null }).eq("id", r.subject_id);
      }
      const resolution = String(body.note ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200) || null;
      await db.from("lift_reports").update({ status, resolved_at: now, resolution }).eq("subject_type", r.subject_type).eq("subject_id", r.subject_id).eq("status", "open");
      return json({ ok: true });
    }

    default:
      return say("Unknown action.");
  }
}
