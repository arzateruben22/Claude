// Spot Me: Supabase Edge Function `spotme`. Every call the board makes.
//
// The skeleton is Lumevina's: a service-role client, the member read from their own sign-in token
// (Authorization: Bearer <access token>, never an email in the body), a rate limit per action, then the work.
// Other members only ever see a short name ("Maya L.") and a level: never an email.
//
// POST { action: "board" }                              → { me, sessions, typed }    anyone (signed in adds me/mine/joined);
//                                                                                     typed: gyms members typed in (open or last 30 days)
// POST { action: "profile_save", name?, level?, home_gym?, home_gym_id? } → { me }    member: the home gym goes through placeFrom
//                                                                                     (a closed id only when unchanged); a new key
//                                                                                     is one `place` call (1 per 10 min, the first
//                                                                                     ever exempt); "" clears it. Never shown to others
// POST { action: "post", session }                      → { session }                member: one upcoming open session each;
//                                                                                     session.gym_id (a listed gym) or session.gym (typed),
//                                                                                     decided by placeFrom (_shared/gyms.js)
// POST { action: "edit", id, session }                  → { session }                host: partners are emailed if time/place changed
// POST { action: "delete", id }                         → { ok }                     host: partners are emailed
// POST { action: "join", id }                           → { session }                member: the host is emailed
// POST { action: "leave", id }                          → { session }                member: the host is emailed
// POST { action: "report", kind, id, reason, text? }    → { ok }                     member: moderators are emailed; 3 reports hide a session
// POST { action: "calendar_link" }                      → { url }                    member: makes the private feed link once (409 if there is one)
// POST { action: "calendar_reset" }                     → { url }                    member: a new feed link; the old one stops working
// POST { action: "member", id }                         → { member }                 anyone: name + level; stats and contact only for accepted connections
// POST { action: "connect", id, note? }                 → { member }                 member: a request (or accepts theirs); they're emailed
// POST { action: "respond", id, accept }                → { member }                 member: answer a request sent to you
// POST { action: "disconnect", id }                     → { ok }                     member: cancel my request (withdrawn) or end a connection (ended);
//                                                                                     rows are kept, a decline stays, nobody is told
// POST { action: "connections" }                        → { incoming, outgoing, connected }
// POST { action: "to_review" }                          → { items: [{ session, people }] }   member: partners from sessions in the last 14 days not yet reviewed
// POST { action: "review", session_id, subject_id, outcome, tags?, note? } → { ok }        member: only people who shared that session, once each
// POST { action: "review_hide", id }                    → { ok }                     member: hide a review written about you
// POST { action: "reviews_wall" }                       → { reviews }                anyone: recent public reviews (never no-shows)
// POST { action: "pulse", set?, gym?, gym_id?, tz? }     → { now, code, me, people, counts, inbox }   presence (SPEC 3.2, 2.5):
//                                                                                     anyone gets the counts; a signed-in member in good
//                                                                                     standing also the list (short names; a gym and an
//                                                                                     until only where placeVisible allows) and their own
//                                                                                     status. set: online | gym | spot | hidden | away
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
import { canJoinOpenTo, OPEN_TO, checkName, checkReview, checkSession, contactIn, levelById, reviewOpen, shortName, whenLabel, needsName, DEFAULT_NAME, NAME_FIRST, LIMITS, REVIEW_LIMITS,
  checkPresence, placeVisible, validTz, lockRules, PRESENCE, PRESENCE_GYM, LOCK } from "../_shared/levels.js";
import { checkStats } from "../_shared/standards.js";
import { atLimit, noteCall, tooMany, waitSentence } from "../_shared/guard.ts";
import { nowDate, nowIso, nowMs } from "../_shared/clock.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";
import { createFeedToken } from "../_shared/calendar.ts";
import gymsData from "../_shared/gyms-data.js";
import { makeIndex, placeFrom } from "../_shared/gyms.js";

// The gym directory (js/gyms-data.js's copy), indexed once per instance on the first write that needs it.
let gymIndex: any = null;
const gyms = () => (gymIndex ??= makeIndex(gymsData as any));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
const HIDE_AFTER_REPORTS = 3;
const PLACE_WAIT = "You just changed gyms. Try again in a few minutes.";

const JOIN_SAYS: Record<string, [number, string]> = {
  gone: [404, "That session is no longer on the board."],
  started: [409, "This session has already started."],
  host: [409, "You're hosting this one."],
  already: [409, "You've already joined."],
  full: [409, "This session is full."],
  open_to: [403, "This session is for one group only. Set Men or Women on your profile if it applies to you."],
};
const EDIT_SAYS: Record<string, [number, string]> = {
  not_host: [403, "Only the host can edit this session."],
  gone: [404, "That session is no longer on the board."],
  started: [409, "This session has already started, so it can't be changed."],
  below_joined: [409, "More people have joined than that. Partners wanted can't go below the number who joined."],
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
  const meView = () => ({ id: me.id, name: me.display_name, level: me.level ?? null, sex: me.sex ?? null, stats: me.stats ?? {}, contact: me.contact ?? "", role: me.role ?? "member", email_ok: me.email_ok !== false, feed: !!me.feed_token_hash, sex_boards: me.show_on_sex_boards === true, home_gym: me.home_gym ?? "", home_gym_id: me.home_gym_id ?? null, home_gym_key: me.home_gym_key ?? "" });
  const cleanLine = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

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
  async function memberView(id: string) {
    const { data: m } = await db.from("lifters").select("id, display_name, level, sex, stats, contact").eq("id", id).maybeSingle();
    if (!m) return null;
    const self = !!me && me.id === id;
    const link = me && !self ? await linkWith(id) : null;
    const connection = self ? "self" : me ? stateOf(link) : "none";
    const open = self || connection === "connected";
    return {
      id: m.id, name: shortName(m.display_name), level: m.level ?? null, connection,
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
  // the people in a session: host plus everyone who joined
  async function peopleIn(s: any) { return [s.host_id, ...(await partnerIds(s.id))]; }

  // ── reading sessions the way other members see them ──
  async function decorate(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const { data: links } = await db.from("lift_partners").select("session_id, lifter_id, joined_at").in("session_id", ids).order("joined_at");
    const people = [...new Set([...rows.map((r) => r.host_id), ...(links ?? []).map((l: any) => l.lifter_id)])];
    const { data: lifters } = await db.from("lifters").select("id, display_name, level").in("id", people);
    const who = new Map((lifters ?? []).map((l: any) => [l.id, { id: l.id, name: shortName(l.display_name), level: l.level ?? null }]));
    return rows.map((r) => {
      const partners = (links ?? []).filter((l: any) => l.session_id === r.id).map((l: any) => who.get(l.lifter_id)).filter(Boolean);
      return {
        id: r.id, level: r.level, gym: r.gym, gym_id: r.gym_id ?? null, gym_key: r.gym_key ?? "", date: String(r.date).slice(0, 10), start_min: r.start_min, tz: r.tz, starts_at: r.starts_at,
        focus: r.focus, partners_wanted: r.partners_wanted, note: r.note ?? "", open_to: r.open_to ?? "everyone", created_at: r.created_at,
        host: who.get(r.host_id) ?? { id: r.host_id, name: "Member", level: null }, partners,
        mine: !!me && r.host_id === me.id, joined: !!me && partners.some((p: any) => p.id === me.id),
      };
    });
  }
  const one = async (id: string) => {
    const { data } = await db.from("lift_sessions").select("*").eq("id", id).maybeSingle();
    return data;
  };
  const emailsOf = async (ids: string[]) => {
    if (!ids.length) return [];
    const { data } = await db.from("lifters").select("id, email, display_name, email_ok").in("id", ids);
    return (data ?? []).filter((l: any) => l.email_ok !== false);
  };
  const partnerIds = async (sid: string) => {
    const { data } = await db.from("lift_partners").select("lifter_id").eq("session_id", sid);
    return (data ?? []).map((p: any) => p.lifter_id);
  };
  // a Women only / Men only session is hosted by someone in that group (scan #59)
  const hostGroup = (openTo: string) => {
    if (canJoinOpenTo(openTo, me.sex ?? null)) return null;
    const o: any = OPEN_TO.find((x: any) => x.id === openTo);
    return say(`To host a ${o.name.replace(" only", "-only").replace(/^./, (ch: string) => ch.toLowerCase())} session, your profile has to say ${o.sex === "female" ? "Women" : "Men"}.`, 403);
  };
  const facts = (s: any) => `${s.focus} · ${whenLabel(String(s.date).slice(0, 10), s.start_min, nowDate(), s.tz)} · ${s.gym}`;
  const board = site() ? { href: `${site()}/#mine`, label: "Open my sessions" } : undefined;

  switch (body.action) {
    case "board": {
      const no = await reading(); if (no) return no;
      const { data } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null)
        .gt("starts_at", nowIso()).order("starts_at").limit(200);
      // a banned host's session is off the board (scan #47); lift_join refuses it too
      const hosts = [...new Set((data ?? []).map((s: any) => s.host_id))];
      const { data: hl } = hosts.length ? await db.from("lifters").select("id, banned_at").in("id", hosts) : { data: [] };
      const out = new Set((hl ?? []).filter((l: any) => l.banned_at).map((l: any) => l.id));
      // ADDED BY MEMBERS (GC 2): the distinct typed gyms of sessions open now or started in the last 30 days, so the second
      // lifter at the same garage gym picks the same text. Labels only: no names, no counts. A banned host's are left out.
      const { data: tx } = await db.from("lift_sessions").select("gym, host_id").eq("status", "open").is("hidden_at", null).is("gym_id", null)
        .like("gym_key", "tx:%").gt("starts_at", new Date(nowMs() - 30 * 864e5).toISOString()).order("starts_at", { ascending: false }).limit(1000);
      const txHosts = [...new Set((tx ?? []).map((s: any) => s.host_id))].filter((h) => !hosts.includes(h));
      const { data: tl } = txHosts.length ? await db.from("lifters").select("id, banned_at").in("id", txHosts) : { data: [] };
      for (const l of tl ?? []) if ((l as any).banned_at) out.add((l as any).id);
      const typed = [...new Set((tx ?? []).filter((s: any) => !out.has(s.host_id)).map((s: any) => s.gym))].slice(0, 300);
      return json({ me: me ? meView() : null, sessions: await decorate((data ?? []).filter((s: any) => !out.has(s.host_id))), typed });
    }

    case "profile_save": {
      const no = needMe() ?? await slow("profile", 30, 60); if (no) return no;
      const patch: any = {};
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

    case "post": {
      const no = needGood(); if (no) return no;
      const sent = body.session && typeof body.session === "object" ? body.session : {};
      const place = placeFrom({ gym_id: sent.gym_id, gym: sent.gym }, gyms());   // a listed id wins over the text; a gym_key sent is never read
      if (!place.ok) return say(place.reason);
      const c = checkSession(sent, nowDate(), place.value);
      if (!c.ok) return say(c.reason);
      const group = hostGroup(c.value.open_to); if (group) return group;
      const busy = await full("post", 6, 60); if (busy) return busy;   // after the checks: a form mistake doesn't use up a post
      const { data, error } = await db.rpc("lift_post", { p_host: me.id, p_row: c.value });
      if (error) { console.error("post", error); return say("Couldn't post just now. Try again.", 500); }
      if (data?.reason === "open_exists") return say("You already have an open session. Edit or delete it to post a new one.", 409);
      await counted("post");   // only a post that went up counts
      // the level they post at is a good hint for their profile when they haven't set one
      if (!me.level) await db.from("lifters").update({ level: c.value.level }).eq("id", me.id);
      const [s] = await decorate([await one(data.id)]);
      return json({ session: s });
    }

    case "edit": {
      const no = needGood(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const before = await one(body.id);
      if (!before || before.host_id !== me.id) return say("Only the host can edit this session.", 403);
      const sent = body.session && typeof body.session === "object" ? body.session : {};
      // a gym listed as closed since it was posted is kept when it's the one already stored (GC 2, "A closed gym")
      const place = placeFrom({ gym_id: sent.gym_id, gym: sent.gym }, gyms(), before.gym_id ?? null);
      if (!place.ok) return say(place.reason);
      const c = checkSession({ ...sent, tz: before.tz }, nowDate(), place.value);
      if (!c.ok) return say(c.reason);
      const group = hostGroup(c.value.open_to); if (group) return group;
      const busy = await full("edit", 20, 60); if (busy) return busy;
      const { data: r, error } = await db.rpc("lift_edit", { p_session: body.id, p_host: me.id, p_row: c.value });
      if (error) { console.error("edit", error); return say("Couldn't save just now. Try again.", 500); }
      if (r !== "ok") { const [st, m] = EDIT_SAYS[r] ?? [400, "Couldn't save that."]; return say(m, st); }
      await counted("edit");
      const after = await one(body.id);
      // moved = another time or another gym: keys when both rows have one (a listed gym's new label isn't a move; another
      // branch of the chain is), the text for an old unkeyed row
      const k0 = before.gym_key || "", k1 = after.gym_key || "";
      const moved = before.starts_at !== after.starts_at || (k0 && k1 ? k0 !== k1 : before.gym !== after.gym);
      if (moved) {
        for (const p of await emailsOf(await partnerIds(body.id))) {
          await sendEmail(p.email, `Session changed: ${after.focus} with ${shortName(me.display_name)}`, page("Your session changed",
            para(`${shortName(me.display_name)} changed the session you joined. It's now:`) + para(facts(after)) +
            para("Can't make the new time? Leave the session from the board so someone else can take your spot."), board));
        }
      }
      const [s] = await decorate([after]);
      return json({ session: s });
    }

    case "delete": {
      const no = needMe() ?? await slow("edit", 20, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const s = await one(body.id);
      if (!s || s.host_id !== me.id) return say("Only the host can delete this session.", 403);
      if (s.status !== "open") return json({ ok: true });
      // once it has started it stays: calling off a finished Test Day would wipe its witnessed results (scan #7)
      if (Date.parse(s.starts_at) <= nowMs()) return say("This session has already started.", 409);
      await db.from("lift_sessions").update({ status: "cancelled", cancelled_at: nowIso() }).eq("id", s.id);
      for (const p of await emailsOf(await partnerIds(s.id))) {
        await sendEmail(p.email, `Session off: ${s.focus} with ${shortName(me.display_name)}`, page("This session is off",
          para(`${shortName(me.display_name)} called off the session you joined:`) + para(facts(s)) + para("There may be another one at your level on the board."),
          site() ? { href: `${site()}/#board`, label: "See the board" } : undefined));
      }
      return json({ ok: true });
    }

    case "join": {
      const no = needGood() ?? needName() ?? await full("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const { data: r, error } = await db.rpc("lift_join", { p_session: body.id, p_lifter: me.id });
      if (error) { console.error("join", error); return say("Couldn't join just now. Try again.", 500); }
      if (r !== "ok") { const [st, m] = JOIN_SAYS[r] ?? [400, "Couldn't join that session."]; return say(m, st); }
      await counted("join");
      const s = await one(body.id);
      const [view] = await decorate([s]);
      // tell the host once per person (a leave-and-rejoin doesn't send a second email)
      const { error: dup } = await db.from("sent_messages").insert({ kind: "lift_join", ref: `${s.id}:${me.id}` });
      if (!dup) {
        const [host] = await emailsOf([s.host_id]);
        if (host) {
          const lv = me.level ? ` (${levelById(me.level)?.name})` : "";
          await sendEmail(host.email, `${shortName(me.display_name)} joined your ${s.focus} session`, page("Someone's spotting you",
            para(`${shortName(me.display_name)}${lv} joined your session. ${view.partners.length}/${s.partners_wanted} partners so far.`) + para(facts(s)) +
            para("Agree on a meeting spot inside the gym before you start."), board));
        }
      }
      return json({ session: view });
    }

    case "leave": {
      const no = needMe() ?? await slow("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const s = await one(body.id);
      if (!s) return say("That session is no longer on the board.", 404);
      const { data: was } = await db.from("lift_partners").select("lifter_id").eq("session_id", s.id).eq("lifter_id", me.id).maybeSingle();
      if (was) {
        await db.from("lift_partners").delete().eq("session_id", s.id).eq("lifter_id", me.id);
        if (s.status === "open" && Date.parse(s.starts_at) > nowMs()) {
          const [host] = await emailsOf([s.host_id]);
          if (host) await sendEmail(host.email, `${shortName(me.display_name)} can't make your ${s.focus} session`, page("A spot opened up",
            para(`${shortName(me.display_name)} left your session, so it's open on the board again.`) + para(facts(s)), board));
        }
      }
      const [view] = await decorate([s]);
      return json({ session: view });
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
      const m = await memberView(body.id);
      return m ? json({ member: m }) : say("That member isn't here.", 404);
    }

    case "connect": {
      const no = needGood() ?? needName() ?? await slow("connect", 20, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id)) || body.id === me.id) return say("Pick someone to connect with.");
      const note = cleanLine(body.note, 80);
      const hit = contactIn(note);
      if (hit) return say(`Take out "${hit}". Share contact details once you're connected.`);
      const { data: them } = await db.from("lifters").select("id, email, display_name, email_ok").eq("id", body.id).maybeSingle();
      if (!them) return say("That member isn't here.", 404);
      const link = await linkWith(body.id);
      if (link?.status === "accepted") return json({ member: await memberView(body.id) });
      const pair = (q: any) => q.eq("requester_id", link.requester_id).eq("addressee_id", link.addressee_id);
      if (link && link.requester_id === me.id && link.status !== "pending") {
        // asking again after they said no, or after you cancelled or ended it: the row is reused quietly, never a new email.
        // A decline stays a decline: it only looks pending to you again (scan #52, GC-S23)
        if (link.status === "declined") await pair(db.from("lift_connections").update({ ended_at: null }));
        else await pair(db.from("lift_connections").update({ status: "pending", note, ended_at: null, responded_at: null, created_at: nowIso() }));
        return json({ member: await memberView(body.id) });
      }
      if (link && link.requester_id === body.id) {
        if (link.status === "pending") {
          // they asked first: asking back is a yes
          await db.from("lift_connections").update({ status: "accepted", responded_at: nowIso() }).eq("requester_id", body.id).eq("addressee_id", me.id);
          if (them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} accepted your request`, page("You're connected",
            para(`You and ${shortName(me.display_name)} are connected on Spot Me. You can now see each other's stats and contact line.`),
            site() ? { href: `${site()}/#people`, label: "See connections" } : undefined));
          return json({ member: await memberView(body.id) });
        }
        // their old request (you declined it, or it was withdrawn or ended): the same row becomes your request, in your name
        await pair(db.from("lift_connections").update({ requester_id: me.id, addressee_id: body.id, status: "pending", note, ended_at: null, responded_at: null, created_at: nowIso() }));
      } else if (link) {
        return json({ member: await memberView(body.id) });   // already asked: no second email
      } else {
        const { error } = await db.from("lift_connections").insert({ requester_id: me.id, addressee_id: body.id, status: "pending", note });
        if (error) return json({ member: await memberView(body.id) });   // two taps at once: the pair index kept one
      }
      if (them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} wants to connect on Spot Me`, page("New connection request",
        para(`${shortName(me.display_name)}${me.level ? ` (${levelById(me.level)?.name})` : ""} would like to connect.`) + (note ? para(`“${note}”`) : "") +
        para("Connected members see each other's stats and contact line. Say yes or no on the board."),
        site() ? { href: `${site()}/#people`, label: "Answer the request" } : undefined));
      return json({ member: await memberView(body.id) });
    }

    case "respond": {
      const no = needMe() ?? await slow("connect", 40, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That request is gone.", 404);
      const { data: link } = await db.from("lift_connections").select("*").eq("requester_id", body.id).eq("addressee_id", me.id).maybeSingle();
      if (!link || link.status !== "pending") return say("That request is gone.", 404);
      const accept = body.accept === true;
      await db.from("lift_connections").update({ status: accept ? "accepted" : "declined", responded_at: nowIso() }).eq("requester_id", body.id).eq("addressee_id", me.id);
      if (accept) {
        const { data: them } = await db.from("lifters").select("email, email_ok").eq("id", body.id).maybeSingle();
        if (them && them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} accepted your request`, page("You're connected",
          para(`You and ${shortName(me.display_name)} are connected on Spot Me. You can now see each other's stats and contact line.`),
          site() ? { href: `${site()}/#people`, label: "See connections" } : undefined));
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
      const { data: joined } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id);
      const ids = (joined ?? []).map((j: any) => j.session_id);
      const { data: hosted } = await db.from("lift_sessions").select("id").eq("host_id", me.id).gte("starts_at", since).lte("starts_at", now);
      const all = [...new Set([...ids, ...(hosted ?? []).map((h: any) => h.id)])];
      if (!all.length) return json({ items: [] });
      const { data: rows } = await db.from("lift_sessions").select("*").in("id", all).neq("status", "cancelled").gte("starts_at", since).lte("starts_at", now).order("starts_at", { ascending: false });
      const { data: done } = await db.from("lift_reviews").select("session_id, subject_id").eq("reviewer_id", me.id).in("session_id", all);
      const had = new Set((done ?? []).map((d: any) => `${d.session_id}:${d.subject_id}`));
      const views = await decorate(rows ?? []);
      const items = views.map((v: any) => ({
        session: { id: v.id, focus: v.focus, gym: v.gym, date: v.date, start_min: v.start_min, tz: v.tz, starts_at: v.starts_at },
        people: [v.host, ...v.partners].filter((p: any) => p.id !== me.id && !had.has(`${v.id}:${p.id}`)),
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
      const { error } = await db.from("lift_reviews").insert({ session_id: s.id, reviewer_id: me.id, subject_id: body.subject_id, ...c.value });
      if (error?.code === "23505") return say("You've already reviewed them for this session.", 409);
      if (error) { console.error("review", error); return say("Couldn't save the review just now. Try again.", 500); }
      if (c.value.outcome === "no_show") {
        const mod = Deno.env.get("MODERATOR_EMAIL");
        if (mod) await sendEmail(mod, "No-show reported", page("A partner didn't show", para(`Member ${body.subject_id} was marked as a no-show by ${me.id}.`) + para(facts(s)) + (c.value.note ? para(`Note: ${c.value.note}`) : "")));
      }
      return json({ ok: true });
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

    // presence (SPEC 3.2 pulse, 2.5): the heartbeat, the list and my status in one call. The database decides every time
    // window (presence_pulse); this decides who may see a place (placeVisible) and keeps the list to short names.
    case "pulse": {
      const c = checkPresence(body); if (!c.ok) return say(c.reason);
      const set = c.value.set;
      const counts0 = { online: 0, gym: 0, spot: 0 };
      const answer = (r: any, mine: any, people: any[]) => json({ now: nowIso(), code: r?.code ?? "ok", me: mine, people, counts: r?.counts ?? counts0, inbox: null });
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
        const { data: joinedRows } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id);
        const near = (q: any) => q.eq("status", "open").is("hidden_at", null).gte("starts_at", from).lte("starts_at", to);
        const { data: hosted } = await near(db.from("lift_sessions").select("id, host_id").eq("host_id", me.id));
        const jids = (joinedRows ?? []).map((x: any) => x.session_id);
        const { data: joined } = jids.length ? await near(db.from("lift_sessions").select("id, host_id").in("id", jids)) : { data: [] };
        const soon = [...(hosted ?? []), ...(joined ?? [])];
        if (soon.length) {
          const { data: rows } = await db.from("lift_partners").select("session_id, lifter_id").in("session_id", soon.map((x: any) => x.id));
          for (const s0 of soon) {
            const inIt = [s0.host_id, ...(rows ?? []).filter((x: any) => x.session_id === s0.id).map((x: any) => x.lifter_id)];
            if (inIt.includes(me.id)) for (const id of inIt) if (id !== me.id) partner.add(id);
          }
        }
      }
      const mine = r.me;
      const viewer = { home_gym_key: me.home_gym_key ?? "", home_gym_since: me.home_gym_since ?? null, gym_key: mine && (mine.status === "gym" || mine.status === "spot") ? mine.gym_key : "" };
      const rank: Record<string, number> = { spot: 0, gym: 1, online: 2 };
      const people = (r.people ?? []).map((p: any) => {
        const base = { id: p.id, name: shortName(p.display_name), level: p.level ?? null };
        return placeVisible(viewer, p, { connected: connected.has(p.id), partner: partner.has(p.id) }, nowDate())
          ? { ...base, status: p.status, gym: p.gym, gym_id: p.gym_id ?? null, until: p.until }
          : { ...base, status: "online", gym: "", until: null };
      // a place nobody may see isn't hinted at by the order either
      }).sort((a: any, b: any) => rank[a.status] - rank[b.status] || (a.status === "online" ? a.name.localeCompare(b.name) : 0));
      const meOut = mine ? { status: mine.status, gym: mine.gym, gym_id: mine.gym_id ?? null, until: mine.until, hidden: mine.hidden, picked: mine.picked } : null;
      return answer(r, meOut, people);
    }

    default:
      return say("Unknown action.");
  }
}
