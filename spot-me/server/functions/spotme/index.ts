// Spot Me: Supabase Edge Function `spotme`. Every call the board makes.
//
// The skeleton is Lumevina's: a service-role client, the member read from their own sign-in token
// (Authorization: Bearer <access token>, never an email in the body), a rate limit per action, then the work.
// Other members only ever see a short name ("Maya L.") and a level: never an email.
//
// POST { action: "board" }                              → { now, me, sessions, typed } anyone (signed in adds me/mine/joined/my, and
//                                                                                     match { score, reason } from MY settings only: Best matches);
//                                                                                     typed: gyms members typed in (open or last 30 days).
//                                                                                     Private sessions never; partners = locked in only
// POST { action: "profile_save", name?, level?, home_gym?, home_gym_id?, usual_times?, asks_from?, tz?, onboarded?,
//        alerts_on?, quiet_start?, quiet_end? } → { me }                            (alerts: "tell me about new sessions at my gym", LK8)
//                                                                                     member: the home gym goes through placeFrom
//                                                                                     (a closed id only when unchanged); a new key
//                                                                                     is one `place` call (1 per 10 min, the first
//                                                                                     ever exempt); "" clears it. Never shown to others
// POST { action: "mood_save", mood }                    → { me }                     member: how I'm feeling (slice MOOD): checkMood (under 30
//                                                                                     characters, one line, no contact details); "" or null clears it.
//                                                                                     20 an hour. Shown for 24 hours (moodLive): under the name on feed
//                                                                                     cards, Online rows and the profile; never to a blocked pair
// POST { action: "photos", id }                        → { photos }                 a member's gym photos (slice PHOTO): their own (pending and
//                                                                                     hidden ones marked), or another's shown ones; signed in only;
//                                                                                     404 for a blocked pair; none from a banned member
// POST { action: "photo_add", gym_id, lat, lng, accuracy, image } → { photo, pending? }   good standing (slice PHOTO): only while my
//                                                                                     At the gym status (lifter_presence) is at that listed gym, from a fix
//                                                                                     within 250 m that is no rougher than 250 m (photoPlace); image: a
//                                                                                     base64 JPEG, metadata stripped here (jpegClean). The stamp is this
//                                                                                     server's clock in the gym's time zone. 12 kept, 6 a day, paused 24 h
//                                                                                     after 3 refusals (photoLimits). Screened before it shows (photos.ts):
//                                                                                     422 when refused, { pending: true } when the screen can't answer yet
// POST { action: "photo_delete", id }                   → { ok }                     the owner: the image goes from both buckets at once
// POST { action: "post", session }                      → { session }                member: one upcoming open session each;
//                                                                                     session.gym_id (a listed gym) or session.gym (typed),
//                                                                                     decided by placeFrom (_shared/gyms.js)
// The lock-in (SPEC 3.2, slice LK2b): every write below goes through one lift_* SQL function (_shared/lockin.ts), and every
// "who is told" through noticesFor + tell (one notice per person per event, never twice). Nothing changes once a session
// has started (I7): no leaving, deleting or moving it, so reviews and no-show reports keep their pairing (scan #6 #28 #49 #73).
// POST { action: "edit", id, session }                  → { session, closed }        host: time and place fixed once anyone is locked in;
//                                                                                     who it's for fixed once anyone asked; waiting requests close
// POST { action: "delete", id }                         → { ok, late }               host: lift_call_off; locked partners told session_off
// POST { action: "join", id, seen? }                    → { session, status }        member in good standing: a request ("requested"), or
//                                                                                     locked in at once on a Test Day or a post under 2 h away
// POST { action: "lock", id, lifter }                   → { session, closed }        host: lock a request in
// POST { action: "decline", id, lifter }                → { ok }                     host: "Not this time" (in-app only)
// POST { action: "cancel", id, only?, reason?, late_ok?, lifter? } → { ok, late, session }  withdraw a request, can't make it, or
//                                                                                     (lifter) the host removes a partner. "leave" = cancel
// POST { action: "checkin", id, near? }                → { ok, again, here, need, everyone }  locked in (or hosting someone who is):
//                                                                                     "I'm here" from 30 min before to 30 after; the others told `here`
// POST { action: "late", id, minutes }                  → { ok, minutes, sent }      locked in: 5, 10 or 15, from 2 h before, three times
// POST { action: "sessions" }                           → the inbox (SPEC 3.3)       member; answer adds keep offers ({ type: "keep", from,
//                                                                                     session }) and old requests ({ type: "request_old", from,
//                                                                                     note }); partners: [{ person, unread, last, since, offered }]
// POST { action: "ask", to, gym_id?, gym, date, start_min, tz, focus, instead_of? } → { ask }   good standing, a name and a level:
//                                                                                     ask someone to train (lift_ask); the gym is listed, or
//                                                                                     a typed one they use (placeFrom's allow). instead_of:
//                                                                                     their ask I answer with Another time (declined, no cool-off)
// POST { action: "ask_respond", id, accept, code? }     → { ask, session }           the person asked: yes makes the private session;
//                                                                                     no with code "another_time" starts no cool-off
// POST { action: "ask_withdraw", id }                   → { ok }                     the asker takes it back
// POST { action: "seen" }                               → { ok }                     member: my notices are read
// POST { action: "report", kind, id, reason, text? }    → { ok }                     member: moderators are emailed; 3 reports hide a session
// POST { action: "calendar_link" }                      → { url }                    member: makes the private feed link once (409 if there is one)
// POST { action: "calendar_reset" }                     → { url }                    member: a new feed link; the old one stops working
// POST { action: "member", id }                         → { member }                 anyone: name + level; stats and contact only for partners
//                                                                                     (accepted connections); signed in adds can_keep,
//                                                                                     keep (null | "mine" | "theirs"), thread (none | session | partner)
// POST { action: "keep", id }                           → { member, now }            good standing, a name: keep someone you trained with as a
//                                                                                     partner (sharedSession, keepNext): an offer (keep_new to
//                                                                                     them), or a yes to theirs (keep_yes to both). 20 a day.
//                                                                                     No note, no email. "connect" is its alias for one release
// POST { action: "respond", id, accept }                → { member }                 answer a keep offer or an old request: yes needs good
//                                                                                     standing (keep_yes to both); no tells nobody
// POST { action: "disconnect", id }                     → { ok }                     member: cancel my request (withdrawn) or end a connection (ended);
//                                                                                     rows are kept, a decline stays, nobody is told
// POST { action: "connections" }                        → { incoming, outgoing, connected }
// POST { action: "to_review" }                          → { items: [{ session, people }] }   member: partners from sessions in the last 14 days not yet reviewed,
//                                                                                     each once reviewReady (both checked in: from the start; else after T + 30)
// POST { action: "review", session_id, subject_id, outcome, tags?, note? } → { ok, can_keep }   member: only people who shared that session, once each,
//                                                                                     once reviewReady; can_keep: the Done step may offer Keep
// POST { action: "review_hide", id }                    → { ok }                     member: hide a review written about you
// POST { action: "reviews_wall" }                       → { reviews }                anyone: recent public reviews (never no-shows)
// POST { action: "block", id }                          → { ok, again }              member (a banned one too): lift_block; silent; what it released
//                                                                                     is told as an ordinary removal or can't make it, never a block
// POST { action: "unblock", id }                        → { ok }                     member: deletes my block only (nothing it ended comes back)
// POST { action: "blocks" }                             → { blocks: [{ id, name, level, at }] }   member: the people I blocked (You > Privacy)
//   A blocked pair (either way) is left out of board, pulse and sessions for both; member answers 404 to a signed-in member (C10).
// POST { action: "pulse", set?, gym?, gym_id?, tz? }     → { now, code, me, people, counts, inbox }   presence (SPEC 3.2, 2.5):
//                                                                                     anyone gets the counts; a signed-in member in good
//                                                                                     standing also the list (short names; a gym and an
//                                                                                     until only where placeVisible allows) and their own
//                                                                                     status. set: online | gym | spot | hidden | away.
//                                                                                     Also sweeps my timed-out requests and returns the
//                                                                                     inbox counts { todo, news, bar } (null when braked; bar: the now-bar item, nowItem)
//
// The training side (workouts, feed, messages, moderation, settings) is the `spotme-train` function.
//
// Failures: { message } (a sentence the page shows as is) with an HTTP error status.
//
// Deploy:  supabase functions deploy spotme --no-verify-jwt
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY (provided by Supabase), RESEND_API_KEY, FROM_EMAIL,
//          SITE_URL, MODERATOR_EMAIL (where reports go)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { canJoinOpenTo, OPEN_TO, checkName, checkReview, checkSession, contactIn, levelById, reviewOpen, shortName, whenLabel, whenFull, needsName, DEFAULT_NAME, NAME_FIRST, LIMITS, REVIEW_LIMITS,
  checkPresence, placeVisible, validTz, lockRules, PRESENCE, PRESENCE_GYM, LOCK, partnerState, partnerWhy, canAskAgain, requestCloses,
  noticesFor, noticeLine, NOTICE_UNLISTED, isNear, checkPrefs, checkAsk, ASK, matchScore, matchReason, reviewReady, todoOf, nowItem, fmtTime, minutesIn, CHAT_GONE, CHAT, chatsAfterCard, canKeep, KEEP_NOT_TRAINED, KEEP_ANSWERED, checkMood } from "../_shared/levels.js";
import { checkStats } from "../_shared/standards.js";
import { atLimit, noteCall, tooMany, waitSentence } from "../_shared/guard.ts";
import { nowDate, nowIso, nowMs } from "../_shared/clock.ts";
import { page, para, sendEmail } from "../_shared/mail.ts";
import { createFeedToken } from "../_shared/calendar.ts";
import { keepFacts, lift, lockedIds, meView as sharedMeView, moodOut, peopleFacts, refreshRely, tell } from "../_shared/lockin.ts";
import gymsData from "../_shared/gyms-data.js";
import { makeIndex, placeFrom } from "../_shared/gyms.js";
import { PHOTO, PHOTO_TEXT, jpegClean, photoLimits, photoPlace, photoStamp, stampPlace } from "../_shared/photo-rules.js";
import { QUARANTINE, afterRefusal, dropImage, fromB64, photoLinks, photoView, screenPhoto } from "../_shared/photos.ts";

// The gym directory (js/gyms-data.js's copy), indexed once per instance on the first write that needs it.
let gymIndex: any = null;
const gyms = () => (gymIndex ??= makeIndex(gymsData as any));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
const HIDE_AFTER_REPORTS = 3;
const PLACE_WAIT = "You just changed gyms. Try again in a few minutes.";

// SPEC 3.2's error sentences. {Name}, {Host}, {when} are filled where the call has them.
const FAILED = "Couldn't save that just now. Nothing was changed. Try again.";
const GONE = "That session is no longer on the board.";
const STARTED_OUT = "It's already started. Say how it went in the review.";
const CALLED_OFF_S = "This session was called off.";
const NOT_IN = "You're not locked in to this session.";
const REVIEW_WAIT = "Reviews open 30 minutes after the start, or at the start once you've both checked in.";
const CHECKIN_CLOSED = "Check-in closed 30 minutes after the start.";
const JOIN_SAYS: Record<string, [number, string]> = {
  gone: [404, GONE],
  started: [409, "This session has already started."],
  host: [409, "You're hosting this one."],
  not_again: [409, "This one's closed to you. There are others on the board."],
  full: [409, "This session is full."],
  open_to: [403, "This session is for one group only. Set Men or Women on your profile if it applies to you."],
  closing: [409, "Requests for this one have closed. It starts within the hour."],
  crowded: [409, "A few people are already waiting on this one. Try another, or look again later."],
  too_many: [409, "You have 5 requests waiting. Withdraw one first."],
};
const EDIT_SAYS: Record<string, [number, string]> = {
  not_host: [403, "Only the host can edit this session."],
  gone: [404, GONE],
  private: [409, "A session you set up by asking can't be edited. Call it off and ask again."],
  started: [409, "This session has already started, so it can't be changed."],
  frozen: [409, "People are waiting or locked in, so who it's for can't change now."],
};

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };

// Anything that throws still answers with this function's own sentence and CORS headers (never the platform's bare 500).
Deno.serve(async (req) => {
  try { return await handle(req); } catch (e) {
    console.error("spotme", String(e));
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
        me = { id: u.id, email: String(u.email).toLowerCase(), display_name: typed.ok ? typed.value : DEFAULT_NAME, level: null, email_ok: true, banned_at: null };
        await db.from("lifters").insert(me);
      }
    }
  }
  const needMe = () => (me ? null : say("Sign in first.", 401));
  const needGood = () => needMe() ?? (me.banned_at ? say("Your account can't post or join right now. Contact the moderators if you think that's a mistake.", 403) : null);
  const slow = async (what: string, max: number, minutes: number) => (await tooMany(db, req, what, max, minutes, me?.id)) ? say(waitSentence(minutes), 429) : null;
  // for calls the database can still refuse (an open session, a full one): look first, count only once it went ahead
  const full = async (what: string, max: number, minutes: number) => (await atLimit(db, req, what, max, minutes, me?.id)) ? say(waitSentence(minutes), 429) : null;
  const counted = (what: string) => noteCall(db, req, what, me?.id);
  const reading = () => slow("read", 300, 10);   // the public reads: generous, but a script can't hammer them
  const needName = () => (needsName(me.display_name) ? say(NAME_FIRST) : null);   // before reaching anyone: join, connect
  const meView = () => sharedMeView(me);
  const cleanLine = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

  // ── blocks (G6): the people I blocked and the people who blocked me, read once per call ──
  let blockedSet: Set<string> | null = null;
  async function blockedIds(): Promise<Set<string>> {
    if (!me) return new Set();
    if (blockedSet) return blockedSet;
    const { data: b1 } = await db.from("lift_blocks").select("blocked_id").eq("blocker_id", me.id);
    const { data: b2 } = await db.from("lift_blocks").select("blocker_id").eq("blocked_id", me.id);
    return (blockedSet = new Set([...(b1 ?? []).map((r: any) => r.blocked_id), ...(b2 ?? []).map((r: any) => r.blocker_id)]));
  }

  // ── connections: one row per pair, whoever asked first ──
  async function linkWith(other: string) {
    const { data: a } = await db.from("lift_connections").select("*").eq("requester_id", me.id).eq("addressee_id", other).maybeSingle();
    if (a) return a;
    const { data: b } = await db.from("lift_connections").select("*").eq("requester_id", other).eq("addressee_id", me.id).maybeSingle();
    return b;
  }
  // a decline isn't revealed: the asker sees "outgoing" until they let it go (ended_at); withdrawn and ended rows are "none"
  const stateOf = (link: any) => !link ? "none" : link.status === "accepted" ? "connected"
    : link.status === "pending" ? (link.requester_id === me?.id ? "outgoing" : "incoming")
    : link.status === "declined" && link.requester_id === me?.id && !link.ended_at ? "outgoing" : "none";
  /** Pending asks to this member, still live, from members who aren't her partners (GC Δ L22's count), mine left out. */
  async function strangerAsks(id: string) {
    const { data: rows } = await db.from("lift_asks").select("from_id, expires_at").eq("to_id", id).eq("status", "pending");
    const froms = (rows ?? []).filter((r: any) => Date.parse(r.expires_at) > nowMs() && r.from_id !== me.id).map((r: any) => r.from_id);
    if (!froms.length) return 0;
    const { data: c1 } = await db.from("lift_connections").select("requester_id").eq("addressee_id", id).eq("status", "accepted").in("requester_id", froms);
    const { data: c2 } = await db.from("lift_connections").select("addressee_id").eq("requester_id", id).eq("status", "accepted").in("addressee_id", froms);
    const theirs = new Set([...(c1 ?? []).map((r: any) => r.requester_id), ...(c2 ?? []).map((r: any) => r.addressee_id)]);
    return froms.filter((f: string) => !theirs.has(f)).length;
  }
  /** The gyms an ask to this member may name beside a listed one (GC 2 `ask` row, D27): the typed key of their open board
   *  session, and their live gym's key when placeVisible lets me see it. live: that live gym, for the ask sheet's prefill.
   *  Never their home gym, which is private. */
  async function askPlaces(id: string, connected: boolean) {
    const allow: string[] = [];
    const { data: theirs } = await db.from("lift_sessions").select("gym_key").eq("host_id", id).eq("status", "open").is("hidden_at", null).eq("visibility", "board").gt("starts_at", nowIso()).limit(5);
    for (const x of theirs ?? []) if (x.gym_key) allow.push(x.gym_key);
    let live: any = null;
    const { data: pr } = await db.from("lifter_presence").select("lifter_id, hidden, gym, gym_id, gym_key, gym_until").in("lifter_id", [id, me.id]);
    const p: any = (pr ?? []).find((x: any) => x.lifter_id === id), mine: any = (pr ?? []).find((x: any) => x.lifter_id === me.id);
    const at = (x: any) => !!x && !x.hidden && !!x.gym_until && Date.parse(x.gym_until) > nowMs() && !!x.gym_key;
    if (at(p)) {
      const viewer = { home_gym_key: me.home_gym_key ?? "", home_gym_since: me.home_gym_since ?? null, gym_key: at(mine) ? mine.gym_key : "" };
      if (placeVisible(viewer, { gym: p.gym, gym_key: p.gym_key }, { connected }, nowDate())) {
        live = { gym: p.gym, gym_id: p.gym_id ?? null, gym_key: p.gym_key };
        allow.push(p.gym_key);
      }
    }
    return { allow, live };
  }
  async function memberView(id: string) {
    const { data: m } = await db.from("lifters").select("id, display_name, level, sex, stats, contact, banned_at, asks_from, shows_up, mood, mood_at").eq("id", id).maybeSingle();
    if (!m) return null;
    const self = !!me && me.id === id;
    const link = me && !self ? await linkWith(id) : null;
    const connection = self ? "self" : me ? stateOf(link) : "none";
    const open = self || connection === "connected";
    // SPEC 3.2 `member`: may I ask them to train (LK7 sends it), the ask waiting between us, and their open board session.
    // A visitor gets can_ask false, ask null, session null (D31: profiles stay open to anyone)
    let ask: any = null, session: any = null, canAsk = false;
    if (me && !self) {
      const { data: a1 } = await db.from("lift_asks").select("*").eq("from_id", me.id).eq("to_id", id).eq("status", "pending");
      const { data: a2 } = await db.from("lift_asks").select("*").eq("from_id", id).eq("to_id", me.id).eq("status", "pending");
      const a = [...(a1 ?? []), ...(a2 ?? [])][0];
      if (a) ask = { id: a.id, mine: a.from_id === me.id, with: { id: m.id, name: shortName(m.display_name), level: m.level ?? null, shows_up: m.shows_up === true },
        gym: a.gym, date: String(a.date).slice(0, 10), start_min: a.start_min, tz: a.tz, starts_at: a.starts_at, focus: a.focus, status: a.status, expires_at: a.expires_at, session_id: a.session_id ?? null };
      const from = m.asks_from ?? "everyone";
      canAsk = !me.banned_at && !m.banned_at && !a && (from === "everyone" || (from === "connections" && connection === "connected"));
      // GC Δ L22, mirrored: my account is a day old and past setup; and, unless we're partners, she doesn't already have
      // ASK.strangerMax asks waiting from members who aren't hers (lift_ask decides again)
      if (canAsk && (!me.onboarded_at || (me.created_at && Date.parse(me.created_at) > nowMs() - LOCK.newAccountHours * 36e5))) canAsk = false;
      if (canAsk && connection !== "connected" && await strangerAsks(id) >= ASK.strangerMax) canAsk = false;
    }
    if (me && !self) {
      const { data: theirs } = await db.from("lift_sessions").select("*").eq("host_id", id).eq("status", "open").is("hidden_at", null).eq("visibility", "board").gt("starts_at", nowIso()).order("starts_at").limit(1);
      if (theirs?.length && !m.banned_at) [session] = await decorate(theirs);
    }
    // where an ask to them would be (GC 3.6): their open session's gym (in `session`), else their live gym when I may see it
    const place = me && !self && !m.banned_at ? (await askPlaces(id, connection === "connected")).live : null;
    // keep as partner (G7): may I offer, whose offer waits (a decline is never shown: mine just stops waiting), the chat between us
    let canKeepNow = false, keep: string | null = null, thread = "none";
    if (me && !self) {
      const k = await keepFacts(db, me.id, id);
      canKeepNow = canKeep(k.next) && !me.banned_at && !m.banned_at;
      keep = k.row?.status === "pending" ? (k.row.requester_id === me.id ? "mine" : "theirs") : null;
      thread = k.row?.status === "accepted" ? "partner" : k.live ? "session" : "none";
    }
    return {
      id: m.id, name: shortName(m.display_name), level: m.level ?? null, connection, shows_up: m.shows_up === true, can_ask: canAsk, ask, session, place,
      can_keep: canKeepNow, keep, thread,
      // how they're feeling (slice MOOD): while under 24 hours old; a banned member's is never shown (a blocked pair got a 404)
      ...(m.banned_at && !self ? { mood: null, mood_at: null } : moodOut(m)),
      note: connection === "incoming" ? link?.note ?? "" : "",
      ...(open ? { stats: m.stats ?? {}, contact: m.contact ?? "" } : {}),
      ...(self ? { sex: m.sex ?? null } : {}),   // sex is never sent to anyone else, connections included (scan #80)
      reviews: await reviewSummary(id, self),
    };
  }
  // ── partner reviews: public ones only (no-shows and hidden reviews never leave the database) ──
  async function reviewSummary(id: string, self: boolean) {
    const { data } = await db.from("lift_reviews").select("id, reviewer_id, outcome, tags, note, created_at")
      .eq("subject_id", id).neq("outcome", "no_show").is("hidden_at", null).order("created_at", { ascending: false }).limit(200);
    const rows = data ?? [];
    const tags: Record<string, number> = {};
    rows.forEach((r: any) => (r.tags ?? []).forEach((t: string) => { tags[t] = (tags[t] ?? 0) + 1; }));
    const recent = rows.filter((r: any) => r.note).slice(0, 5);
    const { data: by } = recent.length ? await db.from("lifters").select("id, display_name").in("id", recent.map((r: any) => r.reviewer_id)) : { data: [] };
    const name = new Map((by ?? []).map((l: any) => [l.id, shortName(l.display_name)]));
    return {
      count: rows.length, great: rows.filter((r: any) => r.outcome === "great").length, tags,
      recent: recent.map((r: any) => ({ ...(self ? { id: r.id } : {}), from: name.get(r.reviewer_id) ?? "Member", outcome: r.outcome, tags: r.tags ?? [], note: r.note, at: r.created_at })),
    };
  }
  // the people in a session: the host and the partners locked in (a waiting or declined requester never counts)
  async function peopleIn(s: any) { return [s.host_id, ...(await lockedIds(db, s.id))].filter(Boolean); }

  // ── reading sessions the way other members see them (SessionView, SPEC 3.1) ──
  // partners: locked in only. my: my own row read through partnerState (null when I have none). A host who deleted
  // their account reads as "Member" (C27). requests: people waiting, on the host's own sessions only.
  async function decorate(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const { data: links } = await db.from("lift_partners").select("session_id, lifter_id, joined_at, status, requested_at, locked_at, ended_by, end_code, late_cancel")
      .in("session_id", ids).order("joined_at");
    const all = links ?? [];
    const locked = all.filter((l: any) => l.status === "locked");
    const people = [...new Set([...rows.map((r) => r.host_id), ...locked.map((l: any) => l.lifter_id)].filter(Boolean))];
    const { data: lifters } = people.length ? await db.from("lifters").select("id, display_name, level, shows_up").in("id", people) : { data: [] };
    const who = new Map((lifters ?? []).map((l: any) => [l.id, { id: l.id, name: shortName(l.display_name), level: l.level ?? null, shows_up: l.shows_up === true }]));
    const now = nowDate();
    return rows.map((r) => {
      const partners = locked.filter((l: any) => l.session_id === r.id).map((l: any) => who.get(l.lifter_id)).filter(Boolean)
        .map((p: any) => ({ id: p.id, name: p.name, level: p.level }));
      const row = me ? all.find((l: any) => l.session_id === r.id && l.lifter_id === me.id) ?? null : null;
      const state = row ? partnerState(row, r, now) : "none";
      const my = state === "none" ? null : state;
      const hosting = !!me && !!r.host_id && r.host_id === me.id;
      return {
        id: r.id, level: r.level, gym: r.gym, gym_id: r.gym_id ?? null, gym_key: r.gym_key ?? "", date: String(r.date).slice(0, 10), start_min: r.start_min, tz: r.tz, starts_at: r.starts_at,
        focus: r.focus, partners_wanted: r.partners_wanted, note: r.note ?? "", open_to: r.open_to ?? "everyone", created_at: r.created_at,
        host: (r.host_id && who.get(r.host_id)) || { id: null, name: "Member", level: null, shows_up: false }, partners,
        mine: hosting, joined: my === "locked", instant: !!r.instant, private: r.visibility === "private",
        spots_left: Math.max(0, r.partners_wanted - partners.length), closes_at: r.instant ? null : new Date(requestCloses(r.starts_at)).toISOString(),
        my, my_why: my === "declined" || my === "out" ? partnerWhy(row, r, now) : null, can_again: canAskAgain(row),
        requests: hosting ? all.filter((l: any) => l.session_id === r.id && partnerState(l, r, now) === "requested").length : 0,
        match: null as any,
      };
    });
  }
  /* Best matches (SPEC 4.5, GC Δ L10): scored from my own settings and what the row already shows, plus whether the host
     is my partner (an accepted connection). Nothing about the host's habits is read. */
  async function withMatch(views: any[]) {
    if (!me || !views.length) return views;
    const hosts = [...new Set(views.map((v) => v.host?.id).filter(Boolean))] as string[];
    const { data: c1 } = hosts.length ? await db.from("lift_connections").select("addressee_id").eq("requester_id", me.id).eq("status", "accepted").in("addressee_id", hosts) : { data: [] };
    const { data: c2 } = hosts.length ? await db.from("lift_connections").select("requester_id").eq("addressee_id", me.id).eq("status", "accepted").in("requester_id", hosts) : { data: [] };
    const mine = new Set([...(c1 ?? []).map((r: any) => r.addressee_id), ...(c2 ?? []).map((r: any) => r.requester_id)]);
    const self = sharedMeView(me);
    for (const v of views) {
      if (v.mine) continue;
      const ctx = { connected: mine.has(v.host?.id) };
      v.match = { score: matchScore(self, v, ctx), reason: matchReason(self, v, ctx) };
    }
    return views;
  }
  const one = async (id: string) => {
    const { data } = await db.from("lift_sessions").select("*").eq("id", id).maybeSingle();
    return data;
  };
  // ── the inbox (SPEC 3.3): everything in answer, locked and waiting is derived from the rows at read time with
  // partnerState, never from notices (an expired request is simply not there). Notices feed only recent and news. ──
  async function inbox() {
    const now = nowDate(), n = now.getTime(), iso = now.toISOString();
    const from = new Date(n - LOCK.checkinAfterMin * 60000).toISOString();
    const { data: myRows } = await db.from("lift_partners").select("*").eq("lifter_id", me.id);
    const { data: hosted } = await db.from("lift_sessions").select("*").eq("host_id", me.id).eq("status", "open").gte("starts_at", from).order("starts_at");
    const rowSids = [...new Set((myRows ?? []).filter((r: any) => r.status === "requested" || r.status === "locked").map((r: any) => r.session_id))];
    const { data: joinedS } = rowSids.length ? await db.from("lift_sessions").select("*").in("id", rowSids).eq("status", "open").gte("starts_at", from) : { data: [] };
    const hostedIds = (hosted ?? []).map((x: any) => x.id);
    const { data: onMine } = hostedIds.length ? await db.from("lift_partners").select("*").in("session_id", hostedIds) : { data: [] };
    const { data: asksIn } = await db.from("lift_asks").select("*").eq("to_id", me.id).eq("status", "pending");
    const { data: asksOut } = await db.from("lift_asks").select("*").eq("from_id", me.id).eq("status", "pending");
    const liveAsk = (a: any) => Date.parse(a.expires_at) > n;
    const all = [...(hosted ?? []), ...(joinedS ?? []).filter((x: any) => !hostedIds.includes(x.id))];
    const lockedOf = (sid: string) => [...(onMine ?? []), ...(myRows ?? [])].filter((r: any) => r.session_id === sid && r.status === "locked");
    // who else is in each committed session, with check-ins and running-late notes (LK4 writes them)
    const committed = all.filter((x: any) => Date.parse(x.starts_at) + LOCK.checkinAfterMin * 60000 >= n
      && (x.host_id === me.id ? (onMine ?? []).some((r: any) => r.session_id === x.id && r.status === "locked") : (myRows ?? []).some((r: any) => r.session_id === x.id && r.status === "locked")));
    const cids = committed.map((x: any) => x.id);
    const { data: lockedRows } = cids.length ? await db.from("lift_partners").select("session_id, lifter_id").in("session_id", cids).eq("status", "locked") : { data: [] };
    const { data: here } = cids.length ? await db.from("session_checkins").select("session_id, lifter_id").in("session_id", cids) : { data: [] };
    const { data: late } = cids.length ? await db.from("session_late").select("session_id, lifter_id, minutes, sent").in("session_id", cids) : { data: [] };
    const askPeople = [...(asksIn ?? []).map((a: any) => a.from_id), ...(asksOut ?? []).map((a: any) => a.to_id)];
    const requesters = (onMine ?? []).filter((r: any) => r.status === "requested").map((r: any) => r.lifter_id);
    const ids = [...new Set([...committed.map((x: any) => x.host_id), ...(lockedRows ?? []).map((r: any) => r.lifter_id), ...askPeople, ...requesters].filter(Boolean))];
    const { data: ppl } = ids.length ? await db.from("lifters").select("id, display_name, level, shows_up").in("id", ids) : { data: [] };
    const person = (id: string) => { const l: any = (ppl ?? []).find((x: any) => x.id === id); return { id, name: l ? shortName(l.display_name) : "Member", level: l?.level ?? null, shows_up: l?.shows_up === true }; };
    const views = new Map((await decorate(all)).map((v: any) => [v.id, v]));
    const askView = (a: any) => ({ id: a.id, mine: a.from_id === me.id, with: person(a.from_id === me.id ? a.to_id : a.from_id), gym: a.gym, gym_id: a.gym_id ?? null,
      date: String(a.date).slice(0, 10), start_min: a.start_min, tz: a.tz, starts_at: a.starts_at, focus: a.focus, status: a.status, expires_at: a.expires_at, session_id: a.session_id ?? null });

    // a blocked pair is left out on both sides (G6): no request card, no person on a card, no line in Recently
    const blocked = await blockedIds();
    // unread chat messages to me, by sender: the Locked in card's Message link carries a dot (GC Δ L8)
    const { data: unreadRows } = await db.from("lift_messages").select("sender_id").eq("recipient_id", me.id).is("read_at", null);
    const unreadFrom = (id: string) => (unreadRows ?? []).filter((m: any) => m.sender_id === id).length;
    const answer: any[] = [];
    for (const x of hosted ?? []) {
      const waiting = (onMine ?? []).filter((r: any) => r.session_id === x.id && partnerState(r, x, now) === "requested" && !blocked.has(r.lifter_id))
        .sort((a: any, b: any) => Date.parse(a.requested_at) - Date.parse(b.requested_at));
      for (const r of waiting) answer.push({ type: "request", session: views.get(x.id), from: person(r.lifter_id), requested_at: r.requested_at,
        closes_at: views.get(x.id).closes_at, rivals: waiting.length - 1 });
    }
    for (const a of (asksIn ?? []).filter(liveAsk).filter((a: any) => !blocked.has(a.from_id))) answer.push({ type: "ask", ask: askView(a) });
    const deadline = (i: any) => Date.parse(i.type === "ask" ? i.ask.expires_at : i.closes_at ?? i.session.starts_at);
    answer.sort((a, b) => deadline(a) - deadline(b));

    // keep as partner (G7, GC Δ L8): offers to me (and old requests from before Keep) wait under the requests and asks,
    // which have a clock; PARTNERS lists my partners and my own offers still waiting, a blocked pair never
    const { data: cIn } = await db.from("lift_connections").select("*").eq("addressee_id", me.id).in("status", ["pending", "accepted"]);
    const { data: cOut } = await db.from("lift_connections").select("*").eq("requester_id", me.id).in("status", ["pending", "accepted"]);
    const links = [...(cIn ?? []), ...(cOut ?? [])].filter((l: any) => !blocked.has(l.requester_id === me.id ? l.addressee_id : l.requester_id));
    const otherOf = (l: any) => (l.requester_id === me.id ? l.addressee_id : l.requester_id);
    const linkIds = [...new Set(links.map(otherOf))] as string[];
    const { data: linkPpl } = linkIds.length ? await db.from("lifters").select("id, display_name, level, shows_up, banned_at").in("id", linkIds) : { data: [] };
    const linkSids = [...new Set(links.map((l: any) => l.session_id).filter(Boolean))] as string[];
    const { data: linkS } = linkSids.length ? await db.from("lift_sessions").select("id, date, focus").in("id", linkSids) : { data: [] };
    const sOf = (id: string | null) => (id ? (linkS ?? []).find((x: any) => x.id === id) ?? null : null);
    const lp = (id: string) => (linkPpl ?? []).find((x: any) => x.id === id);
    const pv = (id: string) => { const l: any = lp(id); return { id, name: shortName(l.display_name), level: l.level ?? null, shows_up: l.shows_up === true }; };
    for (const l of links.filter((x: any) => x.status === "pending" && x.addressee_id === me.id && lp(x.requester_id) && !lp(x.requester_id).banned_at)
      .sort((a: any, b: any) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
      const x: any = sOf(l.session_id);
      if (l.session_id) answer.push({ type: "keep", from: pv(l.requester_id), session: x ? { date: String(x.date).slice(0, 10), focus: x.focus } : null });
      else answer.push({ type: "request_old", from: pv(l.requester_id), note: l.note ?? "" });
    }
    const mates = links.filter((l: any) => lp(otherOf(l)) && (l.status === "accepted" || l.requester_id === me.id));
    const { data: m1 } = mates.length ? await db.from("lift_messages").select("sender_id, recipient_id, body, created_at").eq("sender_id", me.id).in("recipient_id", mates.map(otherOf)).order("created_at", { ascending: false }).limit(200) : { data: [] };
    const { data: m2 } = mates.length ? await db.from("lift_messages").select("sender_id, recipient_id, body, created_at").eq("recipient_id", me.id).in("sender_id", mates.map(otherOf)).order("created_at", { ascending: false }).limit(200) : { data: [] };
    const lastWith = (id: string) => [...(m1 ?? []), ...(m2 ?? [])].filter((m: any) => m.sender_id === id || m.recipient_id === id)
      .sort((a: any, b: any) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null;
    const partners = mates.map((l: any) => {
      const id = otherOf(l), last: any = l.status === "accepted" ? lastWith(id) : null, x: any = sOf(l.session_id);
      return { person: pv(id), offered: l.status === "pending", unread: l.status === "accepted" ? unreadFrom(id) : 0,
        last: last ? { body: last.body, at: last.created_at, mine: last.sender_id === me.id } : null, since: x ? String(x.date).slice(0, 10) : null,
        at: last ? last.created_at : l.responded_at ?? l.created_at };
    }).sort((a: any, b: any) => Number(a.offered) - Number(b.offered) || Date.parse(b.at) - Date.parse(a.at));

    const locked = committed.sort((a: any, b: any) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).map((x: any) => {
      const T = Date.parse(x.starts_at);
      const inIt = [x.host_id, ...(lockedRows ?? []).filter((r: any) => r.session_id === x.id).map((r: any) => r.lifter_id)].filter(Boolean);
      const lateOf = (id: string) => (late ?? []).find((l: any) => l.session_id === x.id && l.lifter_id === id) ?? null;
      const hereOf = (id: string) => (here ?? []).some((h: any) => h.session_id === x.id && h.lifter_id === id);
      const others = inIt.filter((id: string) => id !== me.id && !blocked.has(id));
      return { session: views.get(x.id), role: x.host_id === me.id ? "host" : "partner",
        people: others.map((id: string) => ({ ...person(id), here: hereOf(id), late: lateOf(id)?.minutes ?? null, unread: unreadFrom(id) })),
        unread: others.reduce((k: number, id: string) => k + unreadFrom(id), 0),
        me_here: hereOf(me.id), me_late: lateOf(me.id)?.minutes ?? null, late_left: Math.max(0, LOCK.lateMax - (lateOf(me.id)?.sent ?? 0)),
        // when I was locked in (a partner's own row; null for the host), so the page shows the late warning on time (SPEC 5.4)
        my_locked_at: x.host_id === me.id ? null : (myRows ?? []).find((r: any) => r.session_id === x.id)?.locked_at ?? null,
        opens_at: new Date(T - LOCK.checkinBeforeMin * 60000).toISOString(), closes_at: new Date(T + LOCK.checkinAfterMin * 60000).toISOString() };
    });

    const waiting: any[] = [];
    for (const x of (joinedS ?? []).filter((y: any) => Date.parse(y.starts_at) > n)) {
      const r = (myRows ?? []).find((y: any) => y.session_id === x.id);
      if (partnerState(r, x, now) === "requested") waiting.push({ type: "request", session: views.get(x.id), closes_at: views.get(x.id).closes_at });
    }
    for (const a of (asksOut ?? []).filter(liveAsk).filter((a: any) => !blocked.has(a.to_id))) waiting.push({ type: "ask", ask: askView(a) });

    const post = (hosted ?? []).find((x: any) => x.visibility === "board" && !x.hidden_at && Date.parse(x.starts_at) > n && !lockedOf(x.id).length);
    const hosting = post ? views.get(post.id) : null;

    // session chats still open once the Locked in card has gone (T + 30 min to T + 3 h): a Message line each (G6)
    const chatFrom = new Date(n - CHAT.sessionAfterMin * 60000).toISOString();
    const { data: hostedC } = await db.from("lift_sessions").select("*").eq("host_id", me.id).eq("status", "open").gte("starts_at", chatFrom).lt("starts_at", from);
    const lockedSids = [...new Set((myRows ?? []).filter((r: any) => r.status === "locked").map((r: any) => r.session_id))];
    const { data: joinedC } = lockedSids.length ? await db.from("lift_sessions").select("*").in("id", lockedSids).eq("status", "open").gte("starts_at", chatFrom).lt("starts_at", from) : { data: [] };
    const hostedCIds = (hostedC ?? []).map((x: any) => x.id);
    const { data: onMineC } = hostedCIds.length ? await db.from("lift_partners").select("*").in("session_id", hostedCIds) : { data: [] };
    const pairs = chatsAfterCard([...(hostedC ?? []), ...(joinedC ?? [])], [...(onMineC ?? []), ...(myRows ?? [])], me.id, now).filter((c: any) => !blocked.has(c.other));
    const { data: chatPpl } = pairs.length ? await db.from("lifters").select("id, display_name, level").in("id", pairs.map((c: any) => c.other)) : { data: [] };
    const chats = pairs.filter((c: any) => (chatPpl ?? []).some((l: any) => l.id === c.other)).map((c: any) => {
      const l: any = (chatPpl ?? []).find((x: any) => x.id === c.other), x = c.session;
      return { session: { id: x.id, focus: x.focus, gym: x.gym, date: String(x.date).slice(0, 10), start_min: x.start_min, tz: x.tz, starts_at: x.starts_at },
        with: { id: l.id, name: shortName(l.display_name), level: l.level ?? null }, unread: unreadFrom(l.id),
        closes_at: new Date(Date.parse(x.starts_at) + CHAT.sessionAfterMin * 60000).toISOString() };
    });

    // recent: the newest notices a list shows (their own cards stand in for request_new, ask_new and starts_soon)
    const { data: notes } = await db.from("lift_notices").select("*").eq("lifter_id", me.id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100);
    const listed = (notes ?? []).filter((x: any) => !NOTICE_UNLISTED.includes(x.kind) && !(x.actor_id && blocked.has(x.actor_id)));
    const { data: board } = me.level ? await db.from("lift_sessions").select("id, host_id, level").eq("status", "open").is("hidden_at", null).eq("visibility", "board").gt("starts_at", iso).limit(200) : { data: [] };
    const near = (board ?? []).filter((x: any) => x.host_id && x.host_id !== me.id && isNear(me.level, x.level)).length;
    const actors = [...new Set(listed.slice(0, 20).map((x: any) => x.actor_id).filter(Boolean))];
    const { data: act } = actors.length ? await db.from("lifters").select("id, display_name, level, shows_up").in("id", actors) : { data: [] };
    const actor = (id: string | null) => { const l: any = id && (act ?? []).find((x: any) => x.id === id); return l ? { id: l.id, name: shortName(l.display_name), level: l.level ?? null, shows_up: l.shows_up === true } : null; };
    const recent = listed.slice(0, 20).map((x: any) => ({ id: x.id, kind: x.kind, at: x.created_at, read: !!x.read_at, session_id: x.session_id ?? null,
      actor: actor(x.actor_id), line: noticeLine(x, near, now) })).filter((x: any) => x.line);
    const news = listed.filter((x: any) => !x.read_at && noticeLine(x, 0, now)).length;

    // Repost (LK9): my most recent board post, never one moderators took down; repostOf() picks its new day, and post decides
    const { data: lastRows } = await db.from("lift_sessions").select("gym, gym_id, start_min, tz, focus, level, partners_wanted, note, open_to").eq("host_id", me.id).eq("visibility", "board").is("hidden_at", null).order("created_at", { ascending: false }).limit(1);
    const last = lastRows?.[0] ? { gym: lastRows[0].gym, gym_id: lastRows[0].gym_id ?? null, start_min: lastRows[0].start_min, tz: lastRows[0].tz, focus: lastRows[0].focus, level: lastRows[0].level,
      partners_wanted: lastRows[0].partners_wanted, note: lastRows[0].note ?? "", open_to: lastRows[0].open_to ?? "everyone" } : null;
    // answers waiting, plus check-ins open that I haven't done (demoInbox, identical)
    const todo = todoOf({ answer, locked }, now);
    return { now: iso, todo, news, answer, locked, waiting, chats, hosting, recent, last, partners };
  }

  const whenOf = (x: any) => whenLabel(String(x.date).slice(0, 10), x.start_min, nowDate(), x.tz);
  // "busy" / "host_busy": the clash is one of my own sessions (only ever mine), so its time can be named
  const busySay = async (withId: unknown) => {
    const x = typeof withId === "string" && UUID.test(withId) ? await one(withId) : null;
    return say(x ? `You're locked in at ${whenOf(x)} then. You can't be in two places.` : "You're locked in at that time. You can't be in two places.", 409);
  };
  const nameOf = async (id: string | null) => {
    if (!id) return "Member";
    const { data } = await db.from("lifters").select("display_name").eq("id", id).maybeSingle();
    return shortName(data?.display_name);
  };
  /** Notices for one function's answer: the session's snapshot, names and levels of everyone it may mention. */
  async function notify(event: string, r: any, s: any, extra: any = {}) {
    if (!r || r.code !== "ok" || r.again) return;
    const sweepIds = [...(r.requests ?? []).map((x: any) => x.session_id)];
    const clearIds = (r.cleared ?? []).filter((c: any) => c.session_id && c.session_id !== s?.id).map((c: any) => c.session_id);
    const extraIds = [...new Set([...sweepIds, ...clearIds])];
    const { data: others } = extraIds.length ? await db.from("lift_sessions").select("*").in("id", extraIds) : { data: [] };
    const sessions: Record<string, any> = {};
    for (const x of others ?? []) sessions[x.id] = x;
    if (s) sessions[s.id] = s;
    const { names, levels } = await peopleFacts(db, [me?.id, s?.host_id, extra.target, ...Object.values(sessions).map((x: any) => x.host_id)]);
    const ctx = { me: me?.id, session: s, names, levels, sessions, at: nowDate(), ...extra };
    await tell(db, noticesFor(event, r, ctx));
  }
  // a Women only / Men only session is hosted by someone in that group (scan #59)
  const hostGroup = (openTo: string) => {
    if (canJoinOpenTo(openTo, me.sex ?? null)) return null;
    const o: any = OPEN_TO.find((x: any) => x.id === openTo);
    return say(`To host a ${o.name.replace(" only", "-only").replace(/^./, (ch: string) => ch.toLowerCase())} session, your profile has to say ${o.sex === "female" ? "Women" : "Men"}.`, 403);
  };
  const facts = (s: any) => `${s.focus} · ${whenFull(String(s.date).slice(0, 10), s.start_min, s.tz)} · ${s.gym}`;   // emails: the date and zone (scan #40)
  // an answer (yes, no, withdraw) the database refused, in SPEC 3.2's words; name: the other person's short name
  const answerSay = async (r: any, name: string) => {
    if (r.code === "busy") return busySay(r.with);
    if (r.code === "gone") return say(r.status === "accepted" ? `${name} already said yes. You're locked in.` : r.status === "withdrawn" ? `${name} took the ask back.` : "That ask is closed.", 409);
    if (r.code === "not_yours") return say("That ask isn't yours to answer.", 403);
    if (r.code === "expired") return say("That ask ran out.", 409);
    if (r.code === "they_busy") return say("That ask is closed.", 409);   // never why: it would tell me when the asker is booked
    return say("That ask is closed.", 400);
  };
  /** AskView (SPEC 3.1) of one row, from where I stand. */
  async function askViewOf(a: any) {
    if (!a) return null;
    const other = a.from_id === me.id ? a.to_id : a.from_id;
    const { data: l } = await db.from("lifters").select("id, display_name, level, shows_up").eq("id", other).maybeSingle();
    return { id: a.id, mine: a.from_id === me.id, with: { id: other, name: l ? shortName(l.display_name) : "Member", level: l?.level ?? null, shows_up: l?.shows_up === true },
      gym: a.gym, gym_id: a.gym_id ?? null, date: String(a.date).slice(0, 10), start_min: a.start_min, tz: a.tz, starts_at: a.starts_at, focus: a.focus,
      status: a.status, expires_at: a.expires_at, session_id: a.session_id ?? null };
  }

  switch (body.action) {
    case "board": {
      const no = await reading(); if (no) return no;
      const { data } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null).eq("visibility", "board")
        .gt("starts_at", nowIso()).order("starts_at").limit(200);
      // a banned host's session is off the board (scan #47); lift_join refuses it too
      const hosts = [...new Set((data ?? []).map((s: any) => s.host_id))];
      const { data: hl } = hosts.length ? await db.from("lifters").select("id, banned_at").in("id", hosts) : { data: [] };
      const out = new Set((hl ?? []).filter((l: any) => l.banned_at).map((l: any) => l.id));
      // ADDED BY MEMBERS (GC 2): the distinct typed gyms of sessions open now or started in the last 30 days, so the second
      // lifter at the same garage gym picks the same text. Labels only: no names, no counts. A banned host's and private sessions' are left out.
      const { data: tx } = await db.from("lift_sessions").select("gym, host_id").eq("status", "open").is("hidden_at", null).eq("visibility", "board").is("gym_id", null)
        .like("gym_key", "tx:%").gt("starts_at", new Date(nowMs() - 30 * 864e5).toISOString()).order("starts_at", { ascending: false }).limit(1000);
      const txHosts = [...new Set((tx ?? []).map((s: any) => s.host_id))].filter((h) => !hosts.includes(h));
      const { data: tl } = txHosts.length ? await db.from("lifters").select("id, banned_at").in("id", txHosts) : { data: [] };
      for (const l of tl ?? []) if ((l as any).banned_at) out.add((l as any).id);
      const typed = [...new Set((tx ?? []).filter((s: any) => !out.has(s.host_id)).map((s: any) => s.gym))].slice(0, 300);
      // a host I blocked or who blocked me: their sessions are left out for me (G6, GC-S28)
      for (const id of await blockedIds()) out.add(id);
      return json({ now: nowIso(), me: me ? meView() : null, sessions: await withMatch(await decorate((data ?? []).filter((s: any) => s.host_id && !out.has(s.host_id)))), typed });
    }

    case "profile_save": {
      const no = needMe() ?? await slow("profile", 30, 60); if (no) return no;
      const patch: any = {};
      // my training settings (SPEC 4.6): only what was sent is checked and saved; a bad value refuses the whole save
      const pref = checkPrefs({ usual_times: body.usual_times, asks_from: body.asks_from, tz: body.tz, onboarded: body.onboarded,
        alerts_on: body.alerts_on, quiet_start: body.quiet_start, quiet_end: body.quiet_end });
      if (!pref.ok) return say(pref.reason);
      const pv: any = pref.value;
      for (const k of ["alerts_on", "quiet_start", "quiet_end"]) if (pv[k] !== undefined) patch[k] = pv[k];   // alerts (LK8)
      if (pv.usual_times) patch.usual_times = pv.usual_times;
      if (pv.asks_from) patch.asks_from = pv.asks_from;
      if (pv.tz) patch.tz = pv.tz;
      if (pv.onboarded && !me.onboarded_at) patch.onboarded_at = nowIso();   // stamped once: the first run never opens again
      if (body.name != null) {
        const n = checkName(body.name); if (!n.ok) return say(n.reason);
        // a banned member keeps the name moderators and others know them by (scan #63)
        if (me.banned_at && n.value !== me.display_name) return say("Your account can't change its name right now. Contact the moderators if you think that's a mistake.", 403);
        patch.display_name = n.value;
      }
      if (body.sex_boards !== undefined) patch.show_on_sex_boards = body.sex_boards === true;
      if (body.level !== undefined) {
        if (body.level !== null && !levelById(body.level)) return say("Pick a level.");
        patch.level = body.level;
      }
      if (body.stats !== undefined) {
        if (!body.stats || typeof body.stats !== "object" || Array.isArray(body.stats)) return say("Those stats didn't come through. Try again.");
        const st = checkStats(body.stats);
        if (!st.ok) return say(st.reason);
        const { sex, ...rest } = st.value as any;
        patch.stats = rest;
        if (body.stats && "sex" in body.stats) {
          patch.sex = sex ?? null;
          // a one-group session needs a host in that group, after posting too (scan #59)
          if (patch.sex !== (me.sex ?? null)) {
            const { data: own } = await db.from("lift_sessions").select("open_to").eq("host_id", me.id).eq("status", "open").gt("starts_at", nowIso());
            if ((own ?? []).some((s: any) => !canJoinOpenTo(s.open_to, patch.sex))) return say("You're hosting a one-group session. Change it to Everyone first.", 409);
          }
        }
      }
      if (body.contact !== undefined) patch.contact = cleanLine(body.contact, 80);
      // the home gym (GC 4): what a session would store for it, the same rule; "" (and no id) clears it
      let newPlace = false;
      if (body.home_gym !== undefined || body.home_gym_id !== undefined) {
        const clear = !String(body.home_gym ?? "").trim() && !body.home_gym_id;
        let v: any = { gym: "", gym_id: null, gym_key: "" };
        if (!clear) {
          const place = placeFrom({ gym_id: body.home_gym_id, gym: body.home_gym }, gyms(), me.home_gym_id ?? null);
          if (!place.ok) return say(place.reason);
          v = place.value;
        }
        const was = me.home_gym_key ?? "";
        if (v.gym_key !== was) {
          // a home gym is a place (it will show who's at it): a new key is 1 per 10 minutes, shared with the live status;
          // the first one ever, and clearing, are never refused. Checked before anything is saved.
          if (v.gym_key && me.home_gym_since && await atLimit(db, req, "place", 1, 10, me.id)) return say(PLACE_WAIT, 429);
          patch.home_gym_since = nowIso();
          newPlace = !!v.gym_key;
        }
        Object.assign(patch, { home_gym: v.gym, home_gym_id: v.gym_id ?? null, home_gym_key: v.gym_key });
      }
      if (Object.keys(patch).length) { await db.from("lifters").update(patch).eq("id", me.id); Object.assign(me, patch); }
      if (newPlace) await counted("place");
      return json({ me: meView() });
    }

    case "photos": {
      // a member's gym photos (slice PHOTO): signed-in members only (a visitor sees none); a blocked pair, either way, is a
      // member who isn't there; a banned member's are never shown to others
      const no0 = await reading(); if (no0) return no0;
      if (!UUID.test(String(body.id))) return say("That member isn't here.", 404);
      if (!me) return json({ photos: [] });
      if ((await blockedIds()).has(body.id)) return say(CHAT_GONE, 404);
      const self = me.id === body.id;
      const { data: who } = self ? { data: me } : await db.from("lifters").select("id, banned_at").eq("id", body.id).maybeSingle();
      if (!who) return say("That member isn't here.", 404);
      if (who.banned_at && !self) return json({ photos: [] });
      let q = db.from("lift_photos").select("*").eq("lifter_id", body.id).is("deleted_at", null);
      q = self ? q.in("status", ["pending", "live"]) : q.eq("status", "live").is("hidden_at", null);
      const { data: rows } = await q.order("created_at", { ascending: false }).limit(PHOTO.max);
      const links = await photoLinks(db, rows ?? []);
      return json({ photos: (rows ?? []).map((r: any) => photoView(r, links.get(r.path) ?? "", self)) });
    }

    case "photo_add": {
      // slice PHOTO: taken in the app, at the gym my status shows, checked here again from what the phone sent
      const no = needGood() ?? needName() ?? await slow("photo", 30, 60); if (no) return no;
      const gymId = String(body.gym_id ?? "");
      const { data: pr } = await db.from("lifter_presence").select("hidden, gym_id, gym_until").eq("lifter_id", me.id).maybeSingle();
      if (!pr || pr.hidden || !pr.gym_until || Date.parse(pr.gym_until) <= nowMs() || !pr.gym_id) return say(PHOTO_TEXT.notAtGym, 409);
      if (pr.gym_id !== gymId) return say(PHOTO_TEXT.wrongGym, 409);
      const g = gyms().all.get(gymId);
      if (!g || g.closed) return say(PHOTO_TEXT.noPlace, 409);
      const at = photoPlace({ lat: g.lat, lng: g.lng, label: g.label }, { lat: body.lat, lng: body.lng, accuracy: body.accuracy });
      if (!at.ok) return say(at.reason, at.code === "far" ? 403 : 400);
      // the limits: 12 kept, 6 uploads in 24 hours (deleted and refused ones count), paused after 3 refusals
      const since = new Date(nowMs() - PHOTO.windowHours * 36e5).toISOString();
      const { data: recent } = await db.from("lift_photos").select("status, created_at, screened_at").eq("lifter_id", me.id).gte("created_at", since);
      const { count: kept } = await db.from("lift_photos").select("id", { count: "exact", head: true }).eq("lifter_id", me.id).is("deleted_at", null).in("status", ["pending", "live"]);
      const lim = photoLimits({ kept: kept ?? 0, today: (recent ?? []).length,
        refusedAts: (recent ?? []).filter((r: any) => r.status === "refused").map((r: any) => r.screened_at ?? r.created_at) }, nowMs());
      if (!lim.ok) return json({ message: lim.reason, code: lim.code, ...(lim.until ? { until: lim.until } : {}) }, 429);
      // the image: a JPEG, at most PHOTO.edge on its longest side, its metadata dropped here whatever the page did
      const raw = typeof body.image === "string" ? body.image : "";
      if (!raw || raw.length > Math.ceil(PHOTO.maxBytes * 4 / 3) + 32) return say(PHOTO_TEXT.bad);
      const decoded = fromB64(raw), clean = decoded ? jpegClean(decoded) : null;
      if (!clean || clean.bytes.length > PHOTO.maxBytes || Math.max(clean.w, clean.h) > PHOTO.edge) return say(PHOTO_TEXT.bad);
      const id = crypto.randomUUID(), path = `${me.id}/${id}.jpg`, taken = nowIso(), place = stampPlace(g);
      const up = await db.storage.from(QUARANTINE).upload(path, clean.bytes, { contentType: "image/jpeg", upsert: false });
      if (up.error) { console.error("photo upload", up.error); return say("Couldn't save that photo just now. Try again.", 500); }
      const row = { id, lifter_id: me.id, gym_id: gymId, place, stamp: photoStamp(place, taken), taken_at: taken, path, bytes: clean.bytes.length, w: clean.w, h: clean.h, status: "pending" };
      const { error } = await db.from("lift_photos").insert(row);
      if (error) { console.error("photo row", error); await dropImage(db, [path]); return say("Couldn't save that photo just now. Try again.", 500); }
      const st = await screenPhoto(db, row, clean.bytes);
      if (st === "refused") { await afterRefusal(db, me.id, id); return json({ message: PHOTO_TEXT.refused, code: "refused" }, 422); }
      const { data: saved } = await db.from("lift_photos").select("*").eq("id", id).maybeSingle();
      const links = await photoLinks(db, [saved ?? row]);
      return json({ photo: photoView(saved ?? row, links.get(path) ?? "", true), ...(st === "pending" ? { pending: true, message: PHOTO_TEXT.pending } : {}) });
    }

    case "photo_delete": {
      const no = needMe() ?? await slow("photo_delete", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(PHOTO_TEXT.gone, 404);
      const { data: r } = await db.from("lift_photos").select("id, lifter_id, path, deleted_at").eq("id", body.id).maybeSingle();
      if (!r || r.lifter_id !== me.id || r.deleted_at) return say(PHOTO_TEXT.gone, 404);
      await dropImage(db, [r.path]);
      await db.from("lift_photos").update({ deleted_at: nowIso() }).eq("id", r.id);
      return json({ ok: true });
    }

    case "mood_save": {
      // how I'm feeling (slice MOOD): set (checkMood: one line, under 30 characters, no way to reach me) or clear.
      // A banned member may clear theirs, never set one: it is text other members read
      const no = needMe() ?? await slow("mood", 20, 60); if (no) return no;
      if (body.mood !== undefined && body.mood !== null && typeof body.mood !== "string") return say("Write how you're feeling, or leave it blank to clear it.");
      const c = checkMood(body.mood); if (!c.ok) return say(c.reason);
      if (c.value) { const bad = needGood(); if (bad) return bad; }
      const patch = { mood: c.value, mood_at: c.value ? nowIso() : null };
      const { error } = await db.from("lifters").update(patch).eq("id", me.id);
      if (error) { console.error("mood_save", error); return say("Couldn't save that just now. Try again.", 500); }
      Object.assign(me, patch);
      return json({ me: meView() });
    }

    case "post": {
      const no = needGood(); if (no) return no;
      const sent = body.session && typeof body.session === "object" ? body.session : {};
      const place = placeFrom({ gym_id: sent.gym_id, gym: sent.gym }, gyms());   // a listed id wins over the text; a gym_key sent is never read
      if (!place.ok) return say(place.reason);
      const c = checkSession(sent, nowDate(), place.value);
      if (!c.ok) return say(c.reason);
      const group = hostGroup(c.value.open_to); if (group) return group;
      const busy = await full("post", 6, 60); if (busy) return busy;   // after the checks: a form mistake doesn't use up a post
      const data = await lift(db, "lift_post", { p_host: me.id, p_row: c.value });
      if (!data) return say(FAILED, 500);
      if (data.reason === "open_exists") return say("You already have an open session. Edit or delete it to post a new one.", 409);
      if (data.reason === "busy") return busySay(data.with);
      await counted("post");   // only a post that went up counts
      // the level they post at is a good hint for their profile when they haven't set one
      if (!me.level) await db.from("lifters").update({ level: c.value.level }).eq("id", me.id);
      const [s] = await decorate([await one(data.id)]);
      return json({ session: s });
    }

    case "edit": {
      const no = needGood(); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      const before = await one(body.id);
      if (!before || !before.host_id || before.host_id !== me.id) return say("Only the host can edit this session.", 403);
      const sent = body.session && typeof body.session === "object" ? body.session : {};
      // a gym listed as closed since it was posted is kept when it's the one already stored (GC 2, "A closed gym")
      const place = placeFrom({ gym_id: sent.gym_id, gym: sent.gym }, gyms(), before.gym_id ?? null);
      if (!place.ok) return say(place.reason);
      const c = checkSession({ ...sent, tz: before.tz }, nowDate(), place.value);
      if (!c.ok) return say(c.reason);
      const group = hostGroup(c.value.open_to); if (group) return group;
      const busy = await full("edit", 20, 60); if (busy) return busy;
      const r = await lift(db, "lift_edit", { p_session: body.id, p_host: me.id, p_row: c.value });
      if (!r) return say(FAILED, 500);
      if (r.code === "busy") return busySay(r.with);
      if (r.code === "locked_in") {
        const ids = await lockedIds(db, before.id);
        const { names } = await peopleFacts(db, ids);
        const list = ids.map((id) => names[id] ?? "Member");
        const who = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "your partner";
        return say(`You're locked in with ${who}, so the time and place are fixed. Change the note or the spots, or call it off.`, 409);
      }
      if (r.code === "below_locked") {
        const k = (await lockedIds(db, before.id)).length;
        return say(`${k} ${k === 1 ? "person is" : "people are"} locked in. Spots can't go below that.`, 409);
      }
      if (r.code !== "ok") { const [st, m] = EDIT_SAYS[r.code] ?? [400, "Couldn't save that."]; return say(m, st); }
      await counted("edit");
      const after = await one(body.id);
      // a move (time or gym) can only happen while nobody is locked in, so nobody committed needs telling; waiting
      // requests close (moved, or filled when the spots came down to the number locked in) and those people are told
      await notify("edit", r, after);
      const [s] = await decorate([after]);
      return json({ session: s, closed: (r.closed ?? []).length });
    }

    case "delete": {
      const no = needMe() ?? await slow("edit", 20, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      // once it has started it stays, even with nobody locked in (SPEC S5 would allow that one): a Test Day's witnessed
      // results and the reviews hang on it (scan #7), and after the start nothing about a session changes (I7)
      const s0 = await one(body.id);
      if (s0 && s0.host_id === me.id && s0.status === "open" && Date.parse(s0.starts_at) <= nowMs()) return say(STARTED_OUT, 409);
      const r = await lift(db, "lift_call_off", { p_session: body.id, p_actor: me.id, p_code: "host" });
      if (!r) return say(FAILED, 500);
      if (r.code === "gone") return say(GONE, 404);
      if (r.code === "not_host") return say("Only the host can delete this session.", 403);
      if (r.code === "started") return say(STARTED_OUT, 409);
      if (r.code !== "ok") return say(FAILED, 500);
      // a second tap (again) tells nobody twice (scan #85)
      await notify("call_off", r, await one(body.id));
      if (!r.again && (r.told ?? []).some((t: any) => t.was_locked)) {
        await refreshRely(db, me.id);
        for (const t of r.told ?? []) if (t.was_locked) await refreshRely(db, t.lifter_id);
      }
      return json({ ok: true, late: !!r.late });
    }

    case "join": {
      const no = needGood() ?? needName() ?? await full("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      const seen = typeof body.seen === "string" && !Number.isNaN(Date.parse(body.seen)) ? new Date(Date.parse(body.seen)).toISOString() : null;
      const r = await lift(db, "lift_join", { p_session: body.id, p_lifter: me.id, p_seen: seen });
      if (!r) return say(FAILED, 500);
      if (r.code === "busy") return busySay(r.with);
      if (r.code === "moved") {
        const s0 = await one(body.id);
        return say(`${await nameOf(s0?.host_id ?? null)} just moved this to ${s0 ? whenOf(s0) : "another time"}. Still want it?`, 409);
      }
      if (r.code !== "ok") { const [st, m] = JOIN_SAYS[r.code] ?? [400, "Couldn't join that session."]; return say(m, st); }
      await counted("join");
      const s = await one(body.id);
      // request_new (or joined, when it locked in at once) to the host, once per person per session: a request,
      // a withdraw and a request again tell the host once (SPEC 3.4)
      await notify("join", r, s, { locked: (await lockedIds(db, s.id)).length });
      const [view] = await decorate([s]);
      return json({ session: view, status: r.status });
    }

    case "lock": {
      const no = needGood() ?? await slow("answer", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      if (!UUID.test(String(body.lifter))) return say("Pick who to lock in.");
      const { data: row } = await db.from("lift_partners").select("requested_at").eq("session_id", body.id).eq("lifter_id", body.lifter).maybeSingle();
      const r = await lift(db, "lift_lock", { p_session: body.id, p_host: me.id, p_lifter: body.lifter });
      if (!r) return say(FAILED, 500);
      const name = await nameOf(body.lifter);
      const LOCK_SAYS: Record<string, [number, string]> = {
        gone: [404, GONE], not_host: [403, "Only the host can lock people in."], started: [409, "This session has already started."],
        no_request: [409, r.why === "filled" ? "That spot is taken. Raise the spots if you want both." : `${name} isn't waiting any more.`],
        expired: [409, "That request ran out. Requests close an hour before the start."],
        full: [409, `Every spot is locked in. Raise the spots to add ${name}.`],
        busy: [409, `${name} got locked in somewhere else for that time.`],
      };
      if (r.code === "host_busy") return busySay(r.with);
      if (r.code !== "ok") { const [st, m] = LOCK_SAYS[r.code] ?? [400, FAILED]; return say(m, st); }
      const s = await one(body.id);
      await notify("lock", r, s, { target: body.lifter, requested_at: row?.requested_at ?? null, with: shortName(me.display_name) });
      const [view] = await decorate([s]);
      return json({ session: view, closed: (r.closed ?? []).length });
    }

    case "decline": {
      const no = needGood() ?? await slow("answer", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      if (!UUID.test(String(body.lifter)) || body.lifter === me.id) return say("Only the host can do that.", 403);
      const { data: row } = await db.from("lift_partners").select("requested_at").eq("session_id", body.id).eq("lifter_id", body.lifter).maybeSingle();
      const r = await lift(db, "lift_drop", { p_session: body.id, p_actor: me.id, p_target: body.lifter, p_only: "requested", p_reason: null, p_late_ok: true });
      if (!r) return say(FAILED, 500);
      if (r.code === "gone") return say(GONE, 404);
      if (r.code === "not_host") return say("Only the host can do that.", 403);
      if (r.code === "changed") return say(`${await nameOf(body.lifter)} is already locked in.`, 409);
      if (r.code === "no_row") return say(`${await nameOf(body.lifter)} isn't waiting any more.`, 409);
      if (r.code !== "ok") return say(FAILED, 500);
      await notify("decline", r, await one(body.id), { target: body.lifter, requested_at: row?.requested_at ?? null });
      return json({ ok: true });
    }

    // cancel: withdraw my request, or "Can't make it" on a lock (only: what the page showed; absent = whatever my row is,
    // so the old `leave` keeps working), or, with `lifter`, the host removes a locked partner. Backing out is allowed to a
    // banned member. Nothing changes once the session has started (I7).
    case "leave":
    case "cancel": {
      const no = needMe() ?? await slow("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(GONE, 404);
      const removing = body.lifter != null && body.lifter !== me.id;
      if (removing && !UUID.test(String(body.lifter))) return say("Only the host can do that.", 403);
      const only = removing ? "locked" : body.only === "requested" || body.only === "locked" ? body.only : null;
      const target = removing ? body.lifter : me.id;
      const reason = typeof body.reason === "string" ? body.reason : null;   // not in CANCEL_REASONS: saved as null
      const r = await lift(db, "lift_drop", { p_session: body.id, p_actor: me.id, p_target: target, p_only: only, p_reason: removing ? null : reason, p_late_ok: body.late_ok === true });   // unwarned is not late-ok: a late exit answers would_be_late
      if (!r) return say(FAILED, 500);
      if (r.code === "gone") return say(GONE, 404);
      if (r.code === "not_host") return say("Only the host can do that.", 403);
      if (r.code === "no_row") return say("You're not in this session.", 409);
      if (r.code === "started") return say(STARTED_OUT, 409);
      if (r.code === "would_be_late") return json({ message: "That's a late cancel now.", code: "would_be_late" }, 409);
      if (r.code === "changed") {
        const s0 = await one(body.id);
        return say(removing ? `${await nameOf(body.lifter)} isn't locked in any more.`
          : r.was === "locked" ? `${await nameOf(s0?.host_id ?? null)} just locked you in. If you can't make it, tap Can't make it.` : "That's already been cancelled.", 409);
      }
      if (r.code !== "ok") return say(FAILED, 500);
      const s = await one(body.id);
      await notify(removing ? "remove" : "cancel", r, s, { target, reason });
      // a lock that ended counts (or excuses) for the person who left and, for a Remove, for the host (SPEC 3.6)
      if (r.was === "locked" && !r.again) { await refreshRely(db, target); if (removing) await refreshRely(db, me.id); }
      const [view] = s ? await decorate([s]) : [null];
      return json({ ok: true, late: !!r.late, session: view });
    }

    case "sessions": {
      const no = needMe(); if (no) return no;
      return json(await inbox());
    }

    // ask to train (SPEC 2.3, 3.2; slice LK7): a private proposal; the session exists only once they say yes.
    // instead_of: the ask from them I'm answering with "Another time" (GC 5): it is declined with that code (no cooling-off
    // for either of us) in the same call, and this ask goes back to them.
    case "ask": {
      const no = needGood() ?? needName(); if (no) return no;
      if (!me.level) return say("Set your level first.");
      const to = String(body.to ?? "");
      if (!UUID.test(to)) return say("That member isn't here.", 404);
      if (to === me.id) return say("That's you.");
      const { data: them } = await db.from("lifters").select("id, display_name, banned_at").eq("id", to).maybeSingle();
      if (!them) return say("That member isn't here.", 404);
      const theirName = shortName(them.display_name);
      const link = await linkWith(to);
      const { allow } = await askPlaces(to, link?.status === "accepted");
      // Another time answers their ask: its gym (theirs to start with) may be kept
      let prev: any = null;
      if (body.instead_of != null) {
        if (!UUID.test(String(body.instead_of))) return say("That ask is closed.", 409);
        ({ data: prev } = await db.from("lift_asks").select("*").eq("id", body.instead_of).maybeSingle());
        if (!prev || prev.to_id !== me.id || prev.from_id !== to) return say("That ask isn't yours to answer.", 403);
        if (prev.gym_key) allow.push(prev.gym_key);
      }
      // a listed gym, or a typed one they already use (their open session, their live gym I can see): nothing typed by me
      // reaches a stranger's card (GC D27)
      const place = placeFrom({ gym_id: body.gym_id, gym: body.gym }, gyms(), null, allow);
      if (!place.ok) return say(place.reason);
      const c = checkAsk(body, nowDate(), place.value);
      if (!c.ok) return say(c.reason);
      const busy = await full("ask", 10, 1440); if (busy) return busy;
      let answered: any = null, before: any = null;
      if (prev) {
        before = prev;
        answered = await lift(db, "lift_ask_answer", { p_ask: prev.id, p_actor: me.id, p_do: "decline", p_code: "another_time" });
        if (!answered) return say(FAILED, 500);
        if (answered.code !== "ok") return answerSay(answered, theirName);
      }
      const r = await lift(db, "lift_ask", { p_from: me.id, p_to: to, p_row: c.value });
      if (answered) await notify("ask_answer", answered, null, { ask: before, target: to, code: "another_time", back: r?.code === "ok" });
      if (!r) return say(FAILED, 500);
      if (r.code === "busy") return busySay(r.with);
      const ASK_SAYS: Record<string, [number, string]> = {
        self: [400, "That's you."], closed: [403, `${theirName} isn't taking asks right now.`],
        too_new: [403, "New accounts can ask a day after joining."],
        too_soon: [400, "Pick a time at least 2 hours from now."], too_far: [400, "Pick a time in the next 14 days."],
        pending: [409, r.theirs ? `${theirName} already asked you. Answer that one.` : `You've already asked ${theirName.replace(/\.$/, "")}. Wait for the answer or withdraw it.`],
        cooling: [409, `You asked ${theirName} recently. Give it a few days.`],
        too_many: [409, `You have ${ASK.maxPending} asks waiting. Withdraw one first.`],
      };
      if (r.code !== "ok") { const [st, m] = ASK_SAYS[r.code] ?? [400, FAILED]; return say(m, st); }
      await counted("ask");
      const { data: row } = await db.from("lift_asks").select("*").eq("id", r.id).maybeSingle();
      await notify("ask", r, null, { ask: row, target: to });
      return json({ ask: await askViewOf(row) });
    }

    // yes (good standing) or no ("Can't"; code "another_time" is a no with no cooling-off) to an ask sent to me
    case "ask_respond": {
      const accept = body.accept === true;
      const no = (accept ? needGood() : needMe()) ?? await slow("answer", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That ask is closed.", 409);
      const { data: a } = await db.from("lift_asks").select("*").eq("id", body.id).maybeSingle();
      if (!a) return say("That ask is closed.", 409);
      const code = !accept && body.code === "another_time" ? "another_time" : null;
      const r = await lift(db, "lift_ask_answer", { p_ask: a.id, p_actor: me.id, p_do: accept ? "accept" : "decline", p_code: code });
      if (!r) return say(FAILED, 500);
      if (r.code !== "ok") return answerSay(r, await nameOf(a.from_id));
      const s = r.session_id ? await one(r.session_id) : null;
      await notify("ask_answer", r, accept ? s : null, { ask: a, target: a.from_id, code, with: shortName(me.display_name) });
      const { data: after } = await db.from("lift_asks").select("*").eq("id", a.id).maybeSingle();
      const [view] = s ? await decorate([s]) : [null];
      return json({ ask: await askViewOf(after), session: view });
    }

    // the asker takes it back (a banned member may)
    case "ask_withdraw": {
      const no = needMe() ?? await slow("answer", 60, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That ask is closed.", 409);
      const { data: a } = await db.from("lift_asks").select("*").eq("id", body.id).maybeSingle();
      if (!a) return say("That ask is closed.", 409);
      const r = await lift(db, "lift_ask_answer", { p_ask: a.id, p_actor: me.id, p_do: "withdraw" });
      if (!r) return say(FAILED, 500);
      if (r.code !== "ok") return answerSay(r, await nameOf(a.to_id));
      await notify("ask_answer", r, null, { ask: a, target: a.to_id });
      return json({ ok: true });
    }

    // check-in and running late (SPEC 2.4 C1, C3; slice LK4): lift_checkin / lift_late decide; everyone else committed is told
    case "checkin": {
      const no = needGood() ?? await slow("checkin", 20, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(CALLED_OFF_S, 404);
      const near = typeof body.near === "boolean" ? body.near : null;   // anything else is dropped
      const r = await lift(db, "lift_checkin", { p_session: body.id, p_lifter: me.id, p_near: near });
      if (!r) return say(FAILED, 500);
      if (r.code === "gone") return say(CALLED_OFF_S, 404);
      if (r.code === "not_in") return say(NOT_IN, 403);
      if (r.code === "closed") return say(CHECKIN_CLOSED, 409);
      const s = await one(body.id);
      if (r.code === "early") return json({ message: `Check-in opens at ${fmtTime(minutesIn(new Date(r.opens_at), s?.tz || "UTC"))}.`, code: "early", opens_at: r.opens_at }, 409);
      if (r.code !== "ok") return say(FAILED, 500);
      if (!r.again) await notify("checkin", r, s, { others: (await peopleIn(s)).filter((id: string) => id !== me.id) });
      return json({ ok: true, again: !!r.again, here: r.here, need: r.need, everyone: !!r.everyone });
    }

    case "late": {
      const no = needGood() ?? await slow("late", 10, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say(CALLED_OFF_S, 404);
      const minutes = [5, 10, 15].includes(body.minutes) ? body.minutes : null;
      if (minutes == null) return say("Pick 5, 10 or 15 minutes.");
      const r = await lift(db, "lift_late", { p_session: body.id, p_lifter: me.id, p_minutes: minutes });
      if (!r) return say(FAILED, 500);
      const LATE_SAYS: Record<string, [number, string]> = {
        bad: [400, "Pick 5, 10 or 15 minutes."], gone: [404, CALLED_OFF_S], not_in: [403, NOT_IN], closed: [409, CHECKIN_CLOSED],
        early: [409, "You can send this from 2 hours before."], here: [409, "You're checked in already."], enough: [409, "You've told them three times. See you there."],
      };
      if (LATE_SAYS[r.code]) return json({ message: LATE_SAYS[r.code][1], code: r.code }, LATE_SAYS[r.code][0]);
      if (r.code !== "ok") return say(FAILED, 500);
      const s = await one(body.id);
      await notify("late", r, s, { others: (await peopleIn(s)).filter((id: string) => id !== me.id) });
      return json({ ok: true, minutes: r.minutes, sent: r.sent });
    }

    case "seen": {
      const no = needMe() ?? await slow("seen", 60, 60); if (no) return no;
      await db.from("lift_notices").update({ read_at: nowIso() }).eq("lifter_id", me.id).is("read_at", null);
      return json({ ok: true });
    }

    case "report": {
      const no = needMe() ?? await slow("report", 10, 24 * 60); if (no) return no;
      const kind = body.kind === "user" ? "lifter" : body.kind === "session" ? "session" : "";
      if (!kind || !UUID.test(String(body.id))) return say("Pick what you're reporting.");
      const reason = String(body.reason ?? "");
      if (!REASONS.includes(reason)) return say("Pick a reason.");
      const details = String(body.text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, LIMITS.reason);
      if (kind === "lifter" && body.id === me.id) return say("You can't report yourself.");
      // a session a moderator took down (or that's called off) can't be reported back into the queue (scan #75)
      if (kind === "session") { const s = await one(body.id); if (!s || s.hidden_at || s.status !== "open") return say("That session is no longer on the board.", 404); }
      const { error } = await db.from("lift_reports").insert({ reporter_id: me.id, subject_type: kind, subject_id: body.id, reason, details });
      if (error && error.code !== "23505") { console.error("report", error); return say("Couldn't send the report just now. Try again.", 500); }
      if (error) return json({ ok: true });  // they already reported it: say thanks again, change nothing
      // only reporters in good standing count toward the automatic hide (scan #63)
      const { data: open } = await db.from("lift_reports").select("reporter_id").eq("subject_type", kind).eq("subject_id", body.id).eq("status", "open");
      const rids = (open ?? []).map((r: any) => r.reporter_id);
      const { data: good } = rids.length ? await db.from("lifters").select("id").in("id", rids).is("banned_at", null) : { data: [] };
      const count = (good ?? []).length;
      let hidden = false;
      if (kind === "session" && count >= HIDE_AFTER_REPORTS) {
        await db.from("lift_sessions").update({ hidden_at: nowIso() }).eq("id", body.id).is("hidden_at", null);
        hidden = true;
      }
      const mod = Deno.env.get("MODERATOR_EMAIL");
      if (mod) {
        const what = kind === "session" ? await one(body.id) : null;
        await sendEmail(mod, `Report: ${reason}${hidden ? " (session hidden)" : ""}`, page(`New report: ${reason}`,
          para(`${kind === "session" ? "Session" : "Member"} ${body.id}, reported by member ${me.id}. Open reports on it from members in good standing: ${count}.`) +
          (what ? para(`${facts(what)}. Note: ${what.note || "none"}`) : "") +
          (details ? para(`What they said: ${details}`) : "") +
          (hidden ? para(`The session reached ${HIDE_AFTER_REPORTS} reports and is hidden from the board. Clear lift_sessions.hidden_at to put it back.`) : "") +
          `<p style="font-size:12px;color:#a7a095">Record the outcome in lift_reports (status, resolution). To stop a member posting or joining, set lifters.banned_at.</p>`));
      }
      return json({ ok: true });
    }

    // the link is shown once, when it's made (only its hash is kept). Making it again would silently break the calendar
    // that already subscribes to it (scan #55), so that's calendar_reset, which the page asks about first.
    case "calendar_link":
    case "calendar_reset": {
      const no = needMe() ?? await slow("calendar", 10, 60); if (no) return no;
      const TAKEN = "You already have a feed link. Replace it if you need a new one (the old one stops working).";
      if (body.action === "calendar_link" && me.feed_token_hash) return say(TAKEN, 409);
      const { token, tokenHash } = createFeedToken();
      if (body.action === "calendar_link") {
        // only the first of two taps at once writes a hash; the other would show a link that's already dead (scan #55)
        const { data: won } = await db.from("lifters").update({ feed_token_hash: tokenHash }).eq("id", me.id).is("feed_token_hash", null).select("id");
        if (!won?.length) return say(TAKEN, 409);
      } else await db.from("lifters").update({ feed_token_hash: tokenHash }).eq("id", me.id);
      const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
      return json({ url: `${base}/functions/v1/spotme-calendar?t=${token}` });
    }

    case "member": {
      const no0 = await reading(); if (no0) return no0;
      if (!UUID.test(String(body.id))) return say("That member isn't here.", 404);
      // a blocked pair, either way: the same answer as a member who isn't there (signed in only; visitors see profiles, C10)
      if (me && (await blockedIds()).has(body.id)) return say(CHAT_GONE, 404);
      const m = await memberView(body.id);
      return m ? json({ member: m }) : say("That member isn't here.", 404);
    }

    // keep as partner (GC 5, 6; slice G7). No cold requests: an offer needs a session we both committed to that has started,
    // and carries no note. "connect" is keep's alias for one release and ignores any note. In-app only, never emailed, so a
    // decline / withdraw / offer-again loop can't mail anyone (scan #84). Then by the pair's row (keepNext).
    case "keep":
    case "connect": {
      const no = needGood() ?? needName() ?? await slow("keep", 20, 24 * 60); if (no) return no;
      if (body.id === me.id) return say("That's you.");
      if (!UUID.test(String(body.id))) return say(CHAT_GONE, 404);
      const { data: them } = await db.from("lifters").select("id, banned_at").eq("id", body.id).maybeSingle();
      if (!them || them.banned_at || (await blockedIds()).has(body.id)) return say(CHAT_GONE, 404);
      let k = await keepFacts(db, me.id, body.id);
      if (k.next === "not_trained") return say(KEEP_NOT_TRAINED, 403);
      if (k.next === "answered") return say(KEEP_ANSWERED, 409);
      let now: string | null = null;
      const accept = async (row: any) => {
        const { error } = await db.from("lift_connections").update({ status: "accepted", responded_at: nowIso(), ended_at: null })
          .eq("requester_id", row.requester_id).eq("addressee_id", row.addressee_id).eq("status", "pending");
        return !error;
      };
      if (k.next === "insert") {
        const { error } = await db.from("lift_connections").insert({ requester_id: me.id, addressee_id: body.id, status: "pending", note: "", session_id: k.shared.id });
        if (!error) now = "pending";
        else {
          // both kept in the same instant: the pair index kept theirs, so this keep is a yes to it (GC-S22)
          k = await keepFacts(db, me.id, body.id);
          if (k.next === "accept" && await accept(k.row)) now = "accepted";
        }
      } else if (k.next === "reuse") {
        // a closed row (declined, withdrawn, ended, or an old request) and we trained since: the same row becomes my offer
        await db.from("lift_connections").update({ requester_id: me.id, addressee_id: body.id, status: "pending", note: "", session_id: k.shared.id,
          created_at: nowIso(), responded_at: null, ended_at: null }).eq("requester_id", k.row.requester_id).eq("addressee_id", k.row.addressee_id);
        now = "pending";
      } else if (k.next === "accept") {
        if (await accept(k.row)) now = "accepted";
      }
      if (now) {
        const { names } = await peopleFacts(db, [me.id, body.id]);
        await tell(db, noticesFor("keep", { code: "ok", now }, { me: me.id, other: body.id, names, shared: k.shared, at: nowDate() }));
      }
      const after = await linkWith(body.id);
      return json({ member: await memberView(body.id), now: after?.status === "accepted" ? "accepted" : "pending" });
    }

    // a keep offer, or an old request made before Keep (GC 5 "What happens to what exists today"): yes makes partners and
    // tells both; no tells nobody, and the offerer's "Offered · waiting" just goes
    case "respond": {
      const no = needMe() ?? await slow("connect", 40, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That request is gone.", 404);
      if ((await blockedIds()).has(body.id)) return say(CHAT_GONE, 404);
      const { data: link } = await db.from("lift_connections").select("*").eq("requester_id", body.id).eq("addressee_id", me.id).maybeSingle();
      if (!link || link.status !== "pending") return say("That request is gone.", 404);
      const accept = body.accept === true;
      if (accept && me.banned_at) return needGood()!;   // a banned member may decline, never accept (GC 6, S17)
      await db.from("lift_connections").update({ status: accept ? "accepted" : "declined", responded_at: nowIso() }).eq("requester_id", body.id).eq("addressee_id", me.id).eq("status", "pending");
      if (accept) {
        const { names } = await peopleFacts(db, [me.id, body.id]);
        await tell(db, noticesFor("keep", { code: "ok", now: "accepted" }, { me: me.id, other: body.id, names, at: nowDate() }));
      }
      return json({ member: await memberView(body.id) });
    }

    case "disconnect": {
      const no = needMe() ?? await slow("disconnect", 20, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id))) return json({ ok: true });
      // nothing is deleted and nobody is told (scan #52, GC-S23): my pending request → withdrawn, a connection → ended,
      // and a request they declined stays declined (it only stops showing as pending to me)
      const link = await linkWith(body.id);
      const at = nowIso();
      const pair = (q: any) => q.eq("requester_id", link.requester_id).eq("addressee_id", link.addressee_id);
      if (link?.status === "accepted") await pair(db.from("lift_connections").update({ status: "ended", ended_at: at }));
      else if (link?.status === "pending" && link.requester_id === me.id) await pair(db.from("lift_connections").update({ status: "withdrawn", ended_at: at }));
      else if (link?.status === "declined" && link.requester_id === me.id && !link.ended_at) await pair(db.from("lift_connections").update({ ended_at: at }));
      return json({ ok: true });
    }

    case "to_review": {
      const no = needMe(); if (no) return no;
      const since = new Date(nowMs() - REVIEW_LIMITS.windowDays * 864e5).toISOString(), now = nowIso();
      // only sessions I was locked in to: a waiting or declined requester didn't train with anyone
      const { data: joined } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id).eq("status", "locked");
      const ids = (joined ?? []).map((j: any) => j.session_id);
      const { data: hosted } = await db.from("lift_sessions").select("id").eq("host_id", me.id).gte("starts_at", since).lte("starts_at", now);
      const all = [...new Set([...ids, ...(hosted ?? []).map((h: any) => h.id)])];
      if (!all.length) return json({ items: [] });
      const { data: rows } = await db.from("lift_sessions").select("*").in("id", all).neq("status", "cancelled").gte("starts_at", since).lte("starts_at", now).order("starts_at", { ascending: false });
      const { data: done } = await db.from("lift_reviews").select("session_id, subject_id").eq("reviewer_id", me.id).in("session_id", all);
      const had = new Set((done ?? []).map((d: any) => `${d.session_id}:${d.subject_id}`));
      const views = await decorate(rows ?? []);
      // the review gate (SPEC 4.4): someone is listed from the start when we both checked in, otherwise once check-in has closed
      const vids = views.map((v: any) => v.id);
      const { data: ins } = vids.length ? await db.from("session_checkins").select("session_id, lifter_id").in("session_id", vids) : { data: [] };
      const isHere = (sid: string, id: string) => (ins ?? []).some((c: any) => c.session_id === sid && c.lifter_id === id);
      const at = nowDate();
      const items = views.map((v: any) => ({
        // me_here: whether I checked in, so the row can say "Check-in closed" once the window has gone (SPEC 5.4, over)
        session: { id: v.id, focus: v.focus, gym: v.gym, date: v.date, start_min: v.start_min, tz: v.tz, starts_at: v.starts_at, me_here: isHere(v.id, me.id) },
        people: [v.host, ...v.partners].filter((p: any) => p.id && p.id !== me.id && !had.has(`${v.id}:${p.id}`)
          && reviewReady(v.starts_at, isHere(v.id, me.id) && isHere(v.id, p.id), at)),
      })).filter((i: any) => i.people.length);
      return json({ items });
    }

    case "review": {
      const no = needGood() ?? await slow("review", 30, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.session_id)) || !UUID.test(String(body.subject_id))) return say("Pick a session and a partner.");
      if (body.subject_id === me.id) return say("You can't review yourself.");
      const c = checkReview(body); if (!c.ok) return say(c.reason);
      const s = await one(body.session_id);
      if (!s || s.status === "cancelled") return say("That session isn't there anymore.", 404);
      if (!reviewOpen(s.starts_at, nowDate())) return say(Date.parse(s.starts_at) > nowMs() ? "You can review once the session has started." : `Reviews close ${REVIEW_LIMITS.windowDays} days after a session.`, 409);
      const people = await peopleIn(s);
      if (!people.includes(me.id) || !people.includes(body.subject_id)) return say("You can only review people you were in a session with.", 403);
      // the review gate (SPEC 4.4): at the start when both of us checked in, otherwise once check-in has closed (T + 30)
      const { data: ins } = await db.from("session_checkins").select("lifter_id").eq("session_id", s.id).in("lifter_id", [me.id, body.subject_id]);
      const bothHere = new Set((ins ?? []).map((c: any) => c.lifter_id)).size === 2;
      if (!reviewReady(s.starts_at, bothHere, nowDate())) return say(REVIEW_WAIT, 409);
      const { error } = await db.from("lift_reviews").insert({ session_id: s.id, reviewer_id: me.id, subject_id: body.subject_id, ...c.value });
      if (error?.code === "23505") return say("You've already reviewed them for this session.", 409);
      if (error) { console.error("review", error); return say("Couldn't save the review just now. Try again.", 500); }
      if (c.value.outcome === "no_show") {
        // the Moderate tab, with or without email (scan #65, #92): a report on the member, the note as its details. One
        // report per reporter and member (the unique key): while it is open the new no-show is already in the queue; once
        // a moderator has closed it (or it was an older report of another kind, closed), it opens again as this no-show
        const { error: rep } = await db.from("lift_reports").insert({ reporter_id: me.id, subject_type: "lifter", subject_id: body.subject_id, reason: "No-show", details: c.value.note ?? "" });
        if (rep?.code === "23505") {
          const { error: again } = await db.from("lift_reports").update({ status: "open", reason: "No-show", details: c.value.note ?? "", created_at: nowIso(), resolved_at: null, resolution: null })
            .eq("reporter_id", me.id).eq("subject_type", "lifter").eq("subject_id", body.subject_id).neq("status", "open");
          if (again) console.error("review report again", again);
        } else if (rep) console.error("review report", rep);
        const mod = Deno.env.get("MODERATOR_EMAIL");
        if (mod) await sendEmail(mod, "No-show reported", page("A partner didn't show", para(`Member ${body.subject_id} was marked as a no-show by ${me.id}.`) + para(facts(s)) + (c.value.note ? para(`Note: ${c.value.note}`) : "")));
      }
      await refreshRely(db, body.subject_id);
      // the Done step's one coral (C22): Keep {name} as a partner when an offer would go out now
      const k = c.value.outcome === "no_show" || me.banned_at ? null : await keepFacts(db, me.id, body.subject_id);
      // (their offer waiting counts: Keep then says yes to it)
      return json({ ok: true, can_keep: !!k && (canKeep(k.next) || k.next === "accept") && !(await blockedIds()).has(body.subject_id) });
    }

    case "review_hide": {
      const no = needMe() ?? await slow("review_hide", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That review isn't there.", 404);
      const { data: r } = await db.from("lift_reviews").select("id, subject_id").eq("id", body.id).maybeSingle();
      if (!r || r.subject_id !== me.id) return say("You can only hide reviews about you.", 403);
      await db.from("lift_reviews").update({ hidden_at: nowIso() }).eq("id", r.id);
      return json({ ok: true });
    }

    case "reviews_wall": {
      const no = await slow("wall", 60, 10); if (no) return no;
      const { data } = await db.from("lift_reviews").select("reviewer_id, subject_id, outcome, tags, note, created_at")
        .neq("outcome", "no_show").is("hidden_at", null).neq("note", "").order("created_at", { ascending: false }).limit(60);
      const rows = data ?? [];
      const ids = [...new Set(rows.flatMap((r: any) => [r.reviewer_id, r.subject_id]))];
      const { data: ls } = ids.length ? await db.from("lifters").select("id, display_name, level, banned_at").in("id", ids) : { data: [] };
      const who = new Map((ls ?? []).map((l: any) => [l.id, l]));
      const ok = (id: string) => { const l: any = who.get(id); return l && !l.banned_at; };
      return json({ reviews: rows.filter((r: any) => ok(r.reviewer_id) && ok(r.subject_id)).slice(0, 24).map((r: any) => {
        const a: any = who.get(r.reviewer_id), b: any = who.get(r.subject_id);
        return { from: { name: shortName(a.display_name), level: a.level ?? null }, about: { id: b.id, name: shortName(b.display_name), level: b.level ?? null }, outcome: r.outcome, tags: r.tags ?? [], note: r.note, at: r.created_at };
      }) });
    }

    case "connections": {
      const no = needMe() ?? await reading(); if (no) return no;
      const { data: mine } = await db.from("lift_connections").select("*").eq("requester_id", me.id);
      const { data: theirs } = await db.from("lift_connections").select("*").eq("addressee_id", me.id);
      const all = [...(mine ?? []), ...(theirs ?? [])];
      const views = await Promise.all(all.map((l: any) => memberView(l.requester_id === me.id ? l.addressee_id : l.requester_id)));
      const ok = views.filter(Boolean) as any[];
      return json({
        incoming: ok.filter((m) => m.connection === "incoming"),
        outgoing: ok.filter((m) => m.connection === "outgoing"),
        connected: ok.filter((m) => m.connection === "connected"),
      });
    }

    // blocks (GC 6, slice G6). Block is silent: lift_block ends what was between the two, and only what it released is told,
    // worded as an ordinary removal or can't make it (never late, never a block). A banned member may block.
    case "block": {
      const no = needMe() ?? await slow("block", 30, 24 * 60); if (no) return no;
      if (body.id === me.id) return say("That's you.");
      if (!UUID.test(String(body.id))) return say(CHAT_GONE, 404);
      const { data: them } = await db.from("lifters").select("id").eq("id", body.id).maybeSingle();
      const { data: theirs } = them ? await db.from("lift_blocks").select("blocker_id").eq("blocker_id", body.id).eq("blocked_id", me.id).maybeSingle() : { data: null };
      if (!them || theirs) return say(CHAT_GONE, 404);
      const { data: r, error } = await db.rpc("lift_block", { p_blocker: me.id, p_blocked: body.id });
      if (error || !r) { console.error("lift_block", error); return say(FAILED, 500); }
      if (r.code === "self") return say("That's you.");
      const sids = [...new Set((r.released ?? []).map((c: any) => c.session_id))] as string[];
      const { data: srows } = sids.length ? await db.from("lift_sessions").select("*").in("id", sids) : { data: [] };
      const sessions: Record<string, any> = {};
      for (const x of srows ?? []) sessions[x.id] = x;
      const { data: asks } = (r.asks ?? []).length ? await db.from("lift_asks").select("id, from_id, to_id").in("id", r.asks) : { data: [] };
      const { names, levels } = await peopleFacts(db, [me.id]);
      await tell(db, noticesFor("block", r, { me: me.id, other: body.id, sessions, asks: asks ?? [], names, levels, at: nowDate() }));
      return json({ ok: true, again: !!r.again });
    }

    case "unblock": {
      const no = needMe() ?? await slow("unblock", 30, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id))) return json({ ok: true });
      // my row only: whatever the block ended stays ended
      await db.from("lift_blocks").delete().eq("blocker_id", me.id).eq("blocked_id", body.id);
      return json({ ok: true });
    }

    case "blocks": {
      const no = needMe(); if (no) return no;
      const { data } = await db.from("lift_blocks").select("blocked_id, created_at").eq("blocker_id", me.id).order("created_at", { ascending: false });
      const ids = (data ?? []).map((r: any) => r.blocked_id);
      const { data: ppl } = ids.length ? await db.from("lifters").select("id, display_name, level").in("id", ids) : { data: [] };
      const who = new Map((ppl ?? []).map((l: any) => [l.id, l]));
      // the blocker keeps the thread, closed and reportable, for 30 days after the block (G6): `chat` says there is one
      const { data: m1 } = ids.length ? await db.from("lift_messages").select("recipient_id").eq("sender_id", me.id).in("recipient_id", ids) : { data: [] };
      const { data: m2 } = ids.length ? await db.from("lift_messages").select("sender_id").eq("recipient_id", me.id).in("sender_id", ids) : { data: [] };
      const talked = new Set([...(m1 ?? []).map((m: any) => m.recipient_id), ...(m2 ?? []).map((m: any) => m.sender_id)]);
      const keep = CHAT.readDays * 864e5, n = nowMs();
      return json({ blocks: (data ?? []).filter((r: any) => who.get(r.blocked_id)).map((r: any) => {
        const l: any = who.get(r.blocked_id);
        return { id: l.id, name: shortName(l.display_name), level: l.level ?? null, at: r.created_at, chat: talked.has(l.id) && n < Date.parse(r.created_at) + keep };
      }) });
    }

    // presence (SPEC 3.2 pulse, 2.5): the heartbeat, the list and my status in one call. The database decides every time
    // window (presence_pulse); this decides who may see a place (placeVisible) and keeps the list to short names.
    case "pulse": {
      const c = checkPresence(body); if (!c.ok) return say(c.reason);
      const set = c.value.set;
      const counts0 = { online: 0, gym: 0, spot: 0 };
      const answer = (r: any, mine: any, people: any[], box: any = null) => json({ now: nowIso(), code: r?.code ?? "ok", me: mine, people, counts: r?.counts ?? counts0, inbox: box });
      const rpc = async (who: string | null, st: string | null, place: any) => {
        const { data, error } = await db.rpc("presence_pulse", { p_lifter: who, p_set: st, p_gym: place?.gym ?? "", p_gym_id: place?.gym_id ?? null, p_gym_key: place?.gym_key ?? "", p_rules: lockRules() });
        if (error) { console.error("pulse", error); return null; }
        return data;
      };
      // visitors: the counts only (a read, limited like the other public reads)
      if (!me) {
        const no = await reading(); if (no) return no;
        const r = await rpc(null, null, null); if (!r) return say("Couldn't reach the server. Try again.", 500);
        return answer(r, null, []);
      }
      // a banned member: may still hide or sign out (backing out is always allowed), and sees the counts only
      if (me.banned_at) {
        if (set === "online" || set === "gym" || set === "spot") return needGood()!;
        const r = await rpc(set === "hidden" || set === "away" ? me.id : null, set === "hidden" || set === "away" ? set : null, null);
        if (!r) return say("Couldn't reach the server. Try again.", 500);
        return answer(r, null, []);
      }
      // a status change is a write: 20 in 10 minutes (heartbeats have the database's own brake; hiding and signing out never wait)
      if (set === "online" || set === "gym" || set === "spot") { const no = await slow("status", PRESENCE.setMax, PRESENCE.setWindowMin); if (no) return no; }
      // the gym: the same rule as a session (placeFrom, listed or typed). A new gym is one `place` call, shared with the home
      // gym (1 per 10 minutes): unless it is my home gym or the gym I'm already showing
      let place: any = null, newPlace = false;
      if ((set === "gym" || set === "spot") && (c.value.gym || body.gym_id)) {
        const p = placeFrom({ gym_id: body.gym_id, gym: c.value.gym }, gyms());
        if (!p.ok) return say(p.reason);
        place = p.value;
        const { data: was } = await db.from("lifter_presence").select("gym_key").eq("lifter_id", me.id).maybeSingle();
        if (place.gym_key !== (was?.gym_key ?? "") && place.gym_key !== (me.home_gym_key ?? "")) {
          if (await atLimit(db, req, "place", 1, 10, me.id)) return say(PLACE_WAIT, 429);
          newPlace = true;
        }
      }
      // the member's own time zone, for quiet hours: stored when valid and changed, never an error
      if (validTz(body.tz) && body.tz !== me.tz) { await db.from("lifters").update({ tz: body.tz }).eq("id", me.id); me.tz = body.tz; }
      const r = await rpc(me.id, set, place);
      if (!r) return say("Couldn't reach the server. Try again.", 500);
      if (r.code === "need_gym") return say(PRESENCE_GYM);
      if (newPlace && r.code === "ok") await counted("place");
      // who may see a place: people sharing my live gym, my home gym once held 7 days, connections, and people in a session
      // with me that starts within 12 hours (or started under 90 minutes ago)
      const ids = (r.people ?? []).map((p: any) => p.id);
      const connected = new Set<string>(), partner = new Set<string>();
      if (ids.length) {
        const { data: l1 } = await db.from("lift_connections").select("requester_id, addressee_id").eq("requester_id", me.id).eq("status", "accepted").in("addressee_id", ids);
        const { data: l2 } = await db.from("lift_connections").select("requester_id, addressee_id").eq("addressee_id", me.id).eq("status", "accepted").in("requester_id", ids);
        for (const l of [...(l1 ?? []), ...(l2 ?? [])]) connected.add(l.requester_id === me.id ? l.addressee_id : l.requester_id);
        const from = new Date(nowMs() - LOCK.sessionMin * 60000).toISOString(), to = new Date(nowMs() + PRESENCE.partnerHours * 36e5).toISOString();
        const { data: joinedRows } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id).eq("status", "locked");
        const near = (q: any) => q.eq("status", "open").is("hidden_at", null).gte("starts_at", from).lte("starts_at", to);
        const { data: hosted } = await near(db.from("lift_sessions").select("id, host_id").eq("host_id", me.id));
        const jids = (joinedRows ?? []).map((x: any) => x.session_id);
        const { data: joined } = jids.length ? await near(db.from("lift_sessions").select("id, host_id").in("id", jids)) : { data: [] };
        const soon = [...(hosted ?? []), ...(joined ?? [])];
        if (soon.length) {
          const { data: rows } = await db.from("lift_partners").select("session_id, lifter_id").in("session_id", soon.map((x: any) => x.id)).eq("status", "locked");
          for (const s0 of soon) {
            // the host and the partners locked in (a session nobody is locked into pairs nobody)
            const locked = (rows ?? []).filter((x: any) => x.session_id === s0.id).map((x: any) => x.lifter_id);
            const inIt = locked.length ? [s0.host_id, ...locked] : [];
            if (inIt.includes(me.id)) for (const id of inIt) if (id && id !== me.id) partner.add(id);
          }
        }
      }
      const mine = r.me;
      const viewer = { home_gym_key: me.home_gym_key ?? "", home_gym_since: me.home_gym_since ?? null, gym_key: mine && (mine.status === "gym" || mine.status === "spot") ? mine.gym_key : "" };
      const rank: Record<string, number> = { spot: 0, gym: 1, online: 2 };
      const hidden = await blockedIds();
      // how they're feeling (slice MOOD): one read for the whole list, while under 24 hours old
      const listed = ids.filter((id: string) => !hidden.has(id));
      const { data: moods } = listed.length ? await db.from("lifters").select("id, mood, mood_at").in("id", listed) : { data: [] };
      const moodOf = new Map((moods ?? []).map((l: any) => [l.id, moodOut(l).mood]));
      const people = (r.people ?? []).filter((p: any) => !hidden.has(p.id)).map((p: any) => {
        const base = { id: p.id, name: shortName(p.display_name), level: p.level ?? null, mood: moodOf.get(p.id) ?? null };
        return placeVisible(viewer, p, { connected: connected.has(p.id), partner: partner.has(p.id) }, nowDate())
          ? { ...base, status: p.status, gym: p.gym, gym_id: p.gym_id ?? null, until: p.until }
          : { ...base, status: "online", gym: "", until: null };
      // a place nobody may see isn't hinted at by the order either
      }).sort((a: any, b: any) => rank[a.status] - rank[b.status] || (a.status === "online" ? a.name.localeCompare(b.name) : 0));
      const meOut = mine ? { status: mine.status, gym: mine.gym, gym_id: mine.gym_id ?? null, until: mine.until, hidden: mine.hidden, picked: mine.picked } : null;
      // braked: the list only (the page keeps its last counts). Otherwise my requests whose hour has come are closed now
      // (and I'm told once), and the Sessions badge comes back with the list (SPEC 3.2, LS7.2#79)
      if (r.code === "slow") return answer(r, meOut, people);
      const sw = await lift(db, "lift_sweep", { p_lifter: me.id });
      if (sw && ((sw.requests ?? []).length || (sw.asks ?? []).length)) await notify("sweep", { code: "ok", ...sw }, null);
      const box = await inbox();
      return answer(r, meOut, people, { todo: box.todo, news: box.news, bar: nowItem(box, nowDate()) });
    }

    default:
      return say("Unknown action.");
  }
}
