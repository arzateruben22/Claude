/* Spot Me: the JavaScript twin of the SQL functions in server/schema.sql (SPEC 4.9).

   The SQL functions are the truth in production. The demo (js/api.js, on its localStorage store) and the test database
   (server/scripts/test-policy/mock.mjs) run the same transitions through this one file, so there are two implementations
   (SQL and this), not three. Each function returns exactly the JSON its SQL namesake returns (same codes, same keys) and
   changes the arrays in the store in place. server/scripts/test-sql.mjs runs one list of scenarios through both and
   compares every answer and every row.

   store = { sessions, partners, asks, blocks, presence, checkins, late, connections (liftBlock only): [rows with the SQL column names],
             lifter(id) → { display_name, level, sex, banned_at, asks_from, created_at, onboarded_at } | null,
             newId() → a fresh id (a post) }
   Times in rows are ISO strings; `now` is a Date, a number (ms) or an ISO string. Plain ES module, no DOM, no network.
   The locks of the SQL (lift_guard, row locks) have no equivalent here: these run one at a time. Everything else is the
   same checks in the same order. */

import { CANCEL_REASONS } from "./levels.js";

const ms = (x) => (x instanceof Date ? x.getTime() : typeof x === "number" ? x : Date.parse(x));
const iso = (n) => new Date(n).toISOString();
const rule = (rules, key, dflt) => (rules && rules[key] != null && Number.isFinite(Number(rules[key])) ? Math.trunc(Number(rules[key])) : dflt);
const after = (t, n) => t != null && ms(t) > n;   // SQL: t > now() (a null is never later)

/**
 * presence_pulse(p_lifter, p_set, p_gym, p_gym_id, p_gym_key, p_rules). lifter null = a visitor (nothing is written).
 * set: null (just "I'm still here") | "online" | "gym" | "spot" | "hidden" | "away" (signing out: drops off the list now,
 * keeps the hidden choice as it was). gym / gymId / gymKey: what the server's placeFrom decided, stored together.
 * Returns { code: "ok" | "slow" | "need_gym", me: { status, gym, gym_id, gym_key, until, hidden, picked } | null,
 *           people: [{ id, display_name, level, status, gym, gym_id, gym_key, until }], counts: { online, gym, spot } }.
 */
export function presencePulse(store, lifter, set, gym, gymId, gymKey, rules, now) {
  const n = ms(now);
  const fresh = rule(rules, "online_sec", 150) * 1000, gymFor = rule(rules, "gym_min", 90) * 60000, spotFor = rule(rules, "spot_min", 45) * 60000;
  const g = String(gym ?? "").trim().slice(0, 60);
  let code = "ok", mine = null;
  if (lifter != null) {
    let me = store.presence.find((r) => r.lifter_id === lifter);
    if (!me) {
      me = { lifter_id: lifter, seen_at: iso(n), hidden: true, picked: false, gym: "", gym_id: null, gym_key: "", gym_until: null, spot_until: null, beats: 0, beats_from: iso(n) };
      store.presence.push(me);
    }
    let beats = me.beats, beatsFrom = me.beats_from;
    if (ms(beatsFrom) < n - 60000) { beats = 0; beatsFrom = iso(n); }
    if (beats >= rule(rules, "beat_max", 30) && set !== "hidden" && set !== "away") code = "slow";   // backing out is never held
    else if ((set === "gym" || set === "spot") && g.length < 2 && String(me.gym).length < 2) code = "need_gym";
    else {
      const place = () => { if (g.length >= 2) { me.gym = g; me.gym_id = gymId || null; me.gym_key = gymKey || ""; } };
      if (set === "online") { me.hidden = false; me.picked = true; me.gym_until = null; me.spot_until = null; }
      else if (set === "gym") { me.hidden = false; me.picked = true; place(); me.gym_until = iso(n + gymFor); me.spot_until = null; }
      else if (set === "spot") { me.hidden = false; me.picked = true; place(); me.gym_until = iso(n + gymFor); me.spot_until = iso(n + spotFor); }
      else if (set === "hidden") { me.hidden = true; me.picked = true; me.gym_until = null; me.spot_until = null; }
      else if (set === "away") { me.gym_until = null; me.spot_until = null; }
      me.seen_at = iso(set === "away" ? n - fresh : n);
      me.beats = beats + 1; me.beats_from = beatsFrom;
    }
    const spot = after(me.spot_until, n), atGym = after(me.gym_until, n);
    mine = {
      hidden: me.hidden, picked: me.picked, gym: me.gym, gym_id: me.gym_id, gym_key: me.gym_key,
      status: me.hidden ? "hidden" : spot ? "spot" : atGym ? "gym" : "online",
      until: me.hidden ? null : spot ? me.spot_until : atGym ? me.gym_until : null,
    };
  }
  const live = [];
  for (const p of store.presence) {
    const l = store.lifter(p.lifter_id);
    if (!l || p.hidden || l.banned_at) continue;
    const spot = after(p.spot_until, n), atGym = after(p.gym_until, n);
    if (!(ms(p.seen_at) > n - fresh || atGym || spot)) continue;
    const placed = spot || atGym;
    live.push({ id: p.lifter_id, display_name: l.display_name, level: l.level ?? null, seen: ms(p.seen_at),
      status: spot ? "spot" : atGym ? "gym" : "online", gym: placed ? p.gym : "", gym_id: placed ? p.gym_id ?? null : null, gym_key: placed ? p.gym_key || "" : "",
      until: spot ? p.spot_until : atGym ? p.gym_until : null });
  }
  const rank = { spot: 0, gym: 1, online: 2 };
  const people = live.filter((p) => p.id !== lifter)
    .sort((a, b) => rank[a.status] - rank[b.status] || b.seen - a.seen)
    .slice(0, rule(rules, "list_max", 50))
    .map(({ seen: _s, ...p }) => p);
  const counts = { online: 0, gym: 0, spot: 0 };
  for (const p of live) counts[p.status]++;
  return { code, me: mine, people, counts };
}

/* ── lock-in (SPEC 1.3 / 4.9, slices LK2a and LK3): the twins of lift_blocked, lift_busy, lift_clear_offers, lift_post,
   lift_join, lift_lock, lift_drop, lift_call_off, lift_edit, lift_sweep, lift_release ── */

const MIN = 60000;
const sessionOf = (store, id) => store.sessions.find((s) => s.id === id) || null;
const rowOf = (store, session, lifter) => store.partners.find((p) => p.session_id === session && p.lifter_id === lifter) || null;
const lockedIn = (store, session) => store.partners.filter((p) => p.session_id === session && p.status === "locked").length;
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const end = (p, status, by, code, n) => Object.assign(p, { status, ended_at: iso(n), ended_by: by, end_code: code });
const same = (a, b) => (a ?? null) === (b ?? null);   // SQL: not (a is distinct from b)
const live = (p) => p.status === "requested" || p.status === "locked";
const blank = (x) => (x == null ? "" : String(x));
const trimSp = (x) => blank(x).replace(/^ +| +$/g, "").toLowerCase();   // SQL lower(btrim(x))

/** lift_blocked(a, b): either has blocked the other. */
export function liftBlocked(store, a, b) {
  return (store.blocks || []).some((x) => (x.blocker_id === a && x.blocked_id === b) || (x.blocker_id === b && x.blocked_id === a));
}

/** lift_busy: the id of a session this person is committed to (locked in, or hosting someone locked in) within LOCK.sessionMin
 *  of `at`, or null. A report-hidden session still binds; a removed one doesn't. */
export function liftBusy(store, lifter, at, except, rules, now) {
  const n = ms(now), t = ms(at), span = rule(rules, "span", 90) * MIN;
  if (lifter == null) return null;
  const hit = store.sessions
    .filter((s) => s.status === "open" && s.cancel_code !== "removed" && s.id !== except
      && ms(s.starts_at) > t - span && ms(s.starts_at) < t + span && ms(s.starts_at) + span > n
      && store.partners.some((p) => p.session_id === s.id && p.status === "locked" && (p.lifter_id === lifter || s.host_id === lifter)))
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at) || byId(a.id, b.id))[0];
  return hit ? hit.id : null;
}

/** lift_clear_offers: someone just became committed at `at` (session `keep`); what else they had on offer then closes. */
export function liftClearOffers(store, lifter, at, keep, rules, now) {
  const n = ms(now), t = ms(at), span = rule(rules, "span", 90) * MIN, lo = t - span, hi = t + span;
  const inside = (x) => ms(x) > lo && ms(x) < hi;
  const changed = [];
  for (const p of store.partners) {
    const s = sessionOf(store, p.session_id);
    if (!s || p.lifter_id !== lifter || p.status !== "requested" || s.id === keep || !inside(s.starts_at)) continue;
    end(p, "expired", "system", "busy", n);
    changed.push({ kind: "request", session_id: p.session_id, lifter_id: lifter, host_id: s.host_id });
  }
  const mine = store.sessions
    .filter((s) => s.host_id === lifter && lifter != null && s.status === "open" && s.id !== keep && ms(s.starts_at) > n && inside(s.starts_at)
      && !store.partners.some((p) => p.session_id === s.id && p.status === "locked"))
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at) || byId(a.id, b.id));
  for (const s of mine) {
    const told = [];
    for (const p of store.partners) if (p.session_id === s.id && p.status === "requested") { end(p, "expired", "system", "session_off", n); told.push(p.lifter_id); }
    Object.assign(s, { status: "cancelled", cancelled_at: iso(n), cancel_code: "busy", updated_at: iso(n) });
    changed.push({ kind: "session", session_id: s.id, host_id: lifter, told: told.sort(byId) });
  }
  for (const a of store.asks || []) {
    if (a.status !== "pending" || (a.from_id !== lifter && a.to_id !== lifter) || !inside(a.starts_at)) continue;
    Object.assign(a, { status: "expired", responded_at: iso(n) });
    changed.push({ kind: "ask", ask_id: a.id, from_id: a.from_id, to_id: a.to_id, busy_id: lifter });
  }
  return changed;
}

/** lift_post: { id } or { reason: "open_exists" | "busy", with }. row: the checked post, with gym, gym_id, gym_key from placeFrom. */
export function liftPost(store, host, row, rules, now) {
  const n = ms(now), at = ms(row.starts_at);
  if (store.sessions.some((s) => s.host_id === host && s.status === "open" && s.hidden_at == null && s.visibility === "board" && ms(s.starts_at) > n)) {
    return { reason: "open_exists" };
  }
  const clash = liftBusy(store, host, at, null, rules, n);
  if (clash != null) return { reason: "busy", with: clash };
  const id = store.newId();
  store.sessions.push({
    id, host_id: host, level: row.level ?? null, gym: row.gym ?? null, gym_id: row.gym_id || null, gym_key: row.gym_key ?? "",
    date: row.date ?? null, start_min: row.start_min == null ? null : Math.trunc(Number(row.start_min)), tz: row.tz ?? null, starts_at: iso(at),
    focus: row.focus ?? null, partners_wanted: Math.trunc(Number(row.partners_wanted)), note: row.note ?? "", open_to: row.open_to ?? "everyone",
    lat: row.lat ?? null, lng: row.lng ?? null, status: "open", cancelled_at: null, hidden_at: null, created_at: iso(n), updated_at: iso(n),
    visibility: "board", instant: row.focus === "Test day" || at - n < rule(rules, "instant", 120) * MIN,
    cancel_code: null, origin: "post", origin_id: null,
  });
  return { id };
}

/** lift_join (Spot me): see schema.sql for every code. seen: the start time the page was showing, or null. */
export function liftJoin(store, session, lifter, rules, seen, now) {
  const n = ms(now), closes = rule(rules, "close", 60) * MIN, fresh = rule(rules, "new_h", 24) * 3600000;
  const s0 = sessionOf(store, session);
  const h = s0 ? s0.host_id : null;
  if (h == null) return { code: "gone" };
  if (liftBlocked(store, h, lifter)) return { code: "gone" };
  const s = s0;
  if (s.host_id == null || s.status !== "open" || s.hidden_at != null || s.visibility !== "board") return { code: "gone" };
  const host = store.lifter(s.host_id);
  if (host && host.banned_at != null) return { code: "gone" };
  if (s.host_id === lifter) return { code: "host" };
  const T = ms(s.starts_at);
  if (T <= n) return { code: "started" };
  const r = rowOf(store, session, lifter);
  if (r && r.status === "locked") return { code: "ok", status: "locked", again: true, host_id: s.host_id };
  if (r && r.status === "requested" && !s.instant && n < T - closes) return { code: "ok", status: "requested", again: true, host_id: s.host_id };
  if (seen != null && ms(seen) !== T) return { code: "moved", starts_at: s.starts_at };
  if (r && (r.status === "declined" || r.ended_by === "host" || r.late_cancel)) return { code: "not_again" };
  const since = n - rule(rules, "not_again_d", 7) * 864e5;
  if (store.partners.some((p) => { const x = sessionOf(store, p.session_id); return x && x.host_id === s.host_id && p.lifter_id === lifter && p.status === "declined" && ms(p.ended_at) > since; })) {
    return { code: "not_again" };
  }
  if (s.open_to !== "everyone") {
    const who = (store.lifter(lifter) || {}).sex ?? null;
    if (who == null || (s.open_to === "women" && who !== "female") || (s.open_to === "men" && who !== "male")) return { code: "open_to" };
  }
  const k = lockedIn(store, session);
  if (k >= s.partners_wanted) return { code: "full" };
  const clash = liftBusy(store, lifter, T, session, rules, n);
  if (clash != null) return { code: "busy", with: clash };
  const put = (status) => {
    const vals = { status, requested_at: iso(n), locked_at: status === "locked" ? iso(n) : null, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false };
    if (r) Object.assign(r, vals); else store.partners.push({ session_id: session, lifter_id: lifter, joined_at: iso(n), ...vals });
  };
  let closed = [], cleared = [];
  if (s.instant) {
    if (liftBusy(store, s.host_id, T, session, rules, n) != null) return { code: "gone" };
    put("locked");
    if (k + 1 >= s.partners_wanted) {
      for (const p of store.partners) if (p.session_id === session && p.status === "requested") { end(p, "expired", "system", "filled", n); closed.push(p.lifter_id); }
      closed.sort(byId);
    }
    cleared = [...liftClearOffers(store, lifter, T, session, rules, n), ...liftClearOffers(store, s.host_id, T, session, rules, n)];
    return { code: "ok", status: "locked", again: false, host_id: s.host_id, closed, cleared };
  }
  if (n >= T - closes) return { code: "closing" };
  if (store.partners.filter((p) => p.session_id === session && p.status === "requested" && p.lifter_id !== lifter).length >= rule(rules, "max_pending", 6)) return { code: "crowded" };
  const isNew = (id) => { const l = store.lifter(id); return !!l && l.created_at != null && ms(l.created_at) > n - fresh; };
  if (isNew(lifter) && store.partners.filter((p) => p.session_id === session && p.status === "requested" && p.lifter_id !== lifter && isNew(p.lifter_id)).length >= rule(rules, "new_max", 2)) {
    return { code: "crowded" };
  }
  if (store.partners.filter((p) => { const x = sessionOf(store, p.session_id); return x && p.lifter_id === lifter && p.status === "requested" && p.session_id !== session && n < ms(x.starts_at) - closes; }).length
      >= rule(rules, "max_my_pending", 5)) return { code: "too_many" };
  put("requested");
  return { code: "ok", status: "requested", again: false, host_id: s.host_id, closed, cleared };
}

/** lift_lock: the host locks a request in; if that fills the session, the other requests close as filled. */
export function liftLock(store, session, host, lifter, rules, now) {
  const n = ms(now);
  const s = sessionOf(store, session);
  if (!s || s.status !== "open" || s.hidden_at != null) return { code: "gone" };
  if (s.host_id == null || !same(s.host_id, host)) return { code: "not_host" };
  const T = ms(s.starts_at);
  if (T <= n) return { code: "started" };
  const r = rowOf(store, session, lifter);
  if (!r) return { code: "no_request" };
  if (r.status === "locked") return { code: "ok", status: "locked", again: true, closed: [], cleared: [] };
  if (r.status !== "requested") return { code: "no_request", was: r.status, why: r.end_code };
  if (n >= T - rule(rules, "close", 60) * MIN) { end(r, "expired", "system", "timeout", n); return { code: "expired" }; }
  const who = store.lifter(lifter);
  if (who && who.banned_at != null) { end(r, "expired", "system", "account", n); return { code: "no_request", was: "expired", why: "account" }; }
  const k = lockedIn(store, session);
  if (k >= s.partners_wanted) return { code: "full" };
  if (liftBusy(store, lifter, T, session, rules, n) != null) { end(r, "expired", "system", "busy", n); return { code: "busy" }; }
  const clash = liftBusy(store, host, T, session, rules, n);
  if (clash != null) return { code: "host_busy", with: clash };
  Object.assign(r, { status: "locked", locked_at: iso(n) });
  const closed = [];
  if (k + 1 >= s.partners_wanted) {
    for (const p of store.partners) if (p.session_id === session && p.status === "requested") { end(p, "expired", "system", "filled", n); closed.push(p.lifter_id); }
    closed.sort(byId);
  }
  const cleared = [...liftClearOffers(store, lifter, T, session, rules, n), ...liftClearOffers(store, host, T, session, rules, n)];
  return { code: "ok", status: "locked", again: false, closed, cleared };
}

/** lift_drop: one person's row ends (withdraw, "Not this time", can't make it, removed by the host). */
export function liftDrop(store, session, actor, target, only, reason, rules, now, lateOk = true) {
  const n = ms(now), mine = actor != null && actor === target;
  const s = sessionOf(store, session);
  if (!s) return { code: "gone" };
  if (actor == null || (!mine && (s.host_id == null || s.host_id !== actor))) return { code: "not_host" };
  const r = rowOf(store, session, target);
  if (!r) return { code: "no_row" };
  if (!live(r)) return { code: "ok", was: r.status, now: r.status, late: r.late_cancel, again: true, emptied: false, host_id: s.host_id };
  if (only != null && r.status !== only) return { code: "changed", was: r.status };
  if (r.status === "requested") {
    const nxt = mine ? "cancelled" : "declined";
    end(r, nxt, mine ? "partner" : "host", mine ? "withdrawn" : "declined", n);
    return { code: "ok", was: "requested", now: nxt, late: false, again: false, emptied: false, host_id: s.host_id };
  }
  const T = ms(s.starts_at);
  if (T <= n) return { code: "started" };
  const late = n > T - rule(rules, "late_cancel", 120) * MIN && n > ms(r.locked_at) + rule(rules, "grace", 5) * MIN;
  if (late && !(lateOk ?? true)) return { code: "would_be_late" };
  end(r, "cancelled", mine ? "partner" : "host", mine ? "cant_make_it" : "removed", n);
  r.cancel_reason = mine && CANCEL_REASONS.some((c) => c.id === reason) ? reason : null;
  r.late_cancel = late;
  let emptied = false;
  if (s.visibility === "private" && s.status === "open" && lockedIn(store, session) === 0) {
    Object.assign(s, { status: "cancelled", cancelled_at: iso(n), cancel_code: "empty", updated_at: iso(n) });
    emptied = true;
  }
  return { code: "ok", was: "locked", now: "cancelled", late, again: false, emptied, private: s.visibility === "private", host_id: s.host_id };
}

/** lift_call_off: the whole session ends ("host" | "account" | "removed"). */
export function liftCallOff(store, session, actor, code, rules, now) {
  const n = ms(now);
  if (code == null || !["host", "account", "removed"].includes(code)) return { code: "bad" };
  const s = sessionOf(store, session);
  if (!s) return { code: "gone" };
  if (code === "host" && (s.host_id == null || !same(s.host_id, actor))) return { code: "not_host" };
  // a moderator's take-down hides a session at any time (S6b), one already over or called off too
  if (code === "removed" && s.status !== "open") {
    Object.assign(s, { hidden_at: s.hidden_at ?? iso(n), updated_at: iso(n) });
    return { code: "ok", again: true, late: false, told: [] };
  }
  if (s.status !== "open") return { code: "ok", again: true, late: false, told: [] };
  const T = ms(s.starts_at);
  let late = false;
  const told = [];
  if (T <= n) {
    if (code === "host" && lockedIn(store, session) > 0) return { code: "started" };
  } else {
    late = code === "host" && n > T - rule(rules, "late_cancel", 120) * MIN;
    const grace = rule(rules, "grace", 5) * MIN;
    for (const p of store.partners) {
      if (p.session_id !== session || !live(p)) continue;
      const wasLocked = p.locked_at != null, was = p.status;
      const lateOne = was === "locked" && late && n > ms(p.locked_at) + grace;
      end(p, was === "requested" ? "expired" : "cancelled", was === "locked" && code === "host" ? "host" : "system", "session_off", n);
      p.late_cancel = lateOne;
      told.push({ lifter_id: p.lifter_id, was_locked: wasLocked });
    }
    told.sort((a, b) => byId(a.lifter_id, b.lifter_id));
  }
  if (code === "removed") Object.assign(s, { hidden_at: s.hidden_at ?? iso(n), cancel_code: "removed", updated_at: iso(n) });
  else Object.assign(s, { status: "cancelled", cancelled_at: iso(n), cancel_code: code, updated_at: iso(n) });
  return { code: "ok", again: false, late, told };
}

/** lift_edit: time and place are fixed once anyone is locked in; who it's for and Test Day once anyone has asked. */
export function liftEdit(store, session, host, row, rules, now) {
  const n = ms(now), at = ms(row.starts_at), want = Math.trunc(Number(row.partners_wanted));
  const newOpen = row.open_to ?? "everyone", newKey = row.gym_key ?? "";
  const s = sessionOf(store, session);
  if (!s || s.host_id == null || !same(s.host_id, host)) return { code: "not_host" };
  if (s.status !== "open" || s.hidden_at != null) return { code: "gone" };
  if (s.visibility !== "board") return { code: "private" };
  if (ms(s.starts_at) <= n) return { code: "started" };
  const k = lockedIn(store, session);
  const q = store.partners.filter((p) => p.session_id === session && p.status === "requested").length;
  const moved = at !== ms(s.starts_at) || (s.gym_key === "" ? trimSp(row.gym) !== trimSp(s.gym) : newKey !== s.gym_key);
  const flip = (row.focus === "Test day") !== (s.focus === "Test day");
  if (moved && k > 0) return { code: "locked_in" };
  if ((newOpen !== s.open_to || flip) && k + q > 0) return { code: "frozen" };
  if (want < k) return { code: "below_locked" };
  if (moved) {
    const clash = liftBusy(store, host, at, session, rules, n);
    if (clash != null) return { code: "busy", with: clash };
  }
  let why = null;
  const closed = [];
  if (q > 0 && (moved || want === k)) {
    why = moved ? "moved" : "filled";
    for (const p of store.partners) if (p.session_id === session && p.status === "requested") { end(p, "expired", "system", why, n); closed.push(p.lifter_id); }
    closed.sort(byId);
  }
  Object.assign(s, {
    level: row.level ?? null, gym: row.gym ?? null, gym_id: row.gym_id || null, gym_key: newKey, date: row.date ?? null,
    start_min: row.start_min == null ? null : Math.trunc(Number(row.start_min)), starts_at: iso(at), focus: row.focus ?? null, partners_wanted: want,
    note: row.note ?? "", open_to: newOpen, lat: row.lat ?? null, lng: row.lng ?? null,
    instant: moved || flip ? row.focus === "Test day" || at - n < rule(rules, "instant", 120) * MIN : s.instant,
    updated_at: iso(n),
  });
  return { code: "ok", moved, why, closed };
}

/* ── ask to train (SPEC 2.3, slice LK7): the twins of lift_ask and lift_ask_answer. store.connections holds the
   lift_connections rows (an accepted one makes two people partners: their asks pass "connections" and the strangers' cap) ── */
const partnersOf = (store, a, b) => (store.connections || []).some((c) => c.status === "accepted"
  && ((c.requester_id === a && c.addressee_id === b) || (c.requester_id === b && c.addressee_id === a)));
const pairOf = (x, a, b) => (x.from_id === a && x.to_id === b) || (x.from_id === b && x.to_id === a);

/** lift_ask: { code: "ok", id, expires_at } or { code: "self" | "closed" | "too_new" | "too_soon" | "too_far" | "pending" (id, theirs)
 *  | "cooling" | "too_many" | "busy" (with) }. row: the checked ask, with gym, gym_id, gym_key from placeFrom. */
export function liftAsk(store, from, to, row, rules, now) {
  const n = ms(now), at = ms(row.starts_at);
  if (from === to) return { code: "self" };
  if (liftBlocked(store, from, to)) return { code: "closed" };
  const t = store.lifter(to);
  if (!t || t.banned_at != null || t.asks_from === "nobody") return { code: "closed" };
  const partners = partnersOf(store, from, to);
  if (t.asks_from === "connections" && !partners) return { code: "closed" };
  const me = store.lifter(from);
  if (!me || me.onboarded_at == null || (me.created_at != null && ms(me.created_at) > n - rule(rules, "new_h", 24) * 3600000)) return { code: "too_new" };
  if (at < n + rule(rules, "ask_lead", 120) * MIN) return { code: "too_soon" };
  if (at > n + rule(rules, "ask_days", 14) * 864e5) return { code: "too_far" };
  const asks = (store.asks ||= []);
  for (const a of asks) if (a.status === "pending" && n >= ms(a.expires_at) && pairOf(a, from, to)) Object.assign(a, { status: "expired", responded_at: iso(n) });
  const open = asks.find((a) => a.status === "pending" && pairOf(a, from, to));
  if (open) return { code: "pending", id: open.id, theirs: open.from_id === to };
  const cool = n - rule(rules, "ask_cool_d", 7) * 864e5;
  if (asks.some((a) => a.from_id === from && a.to_id === to && a.status === "declined" && a.decline_code !== "another_time" && ms(a.responded_at) > cool)) return { code: "cooling" };
  if (!partners && asks.filter((a) => a.to_id === to && a.status === "pending" && n < ms(a.expires_at) && !partnersOf(store, a.from_id, to)).length
      >= rule(rules, "ask_strangers", 2)) return { code: "closed" };
  if (asks.filter((a) => a.from_id === from && a.status === "pending" && n < ms(a.expires_at)).length >= rule(rules, "ask_max", 5)) return { code: "too_many" };
  const clash = liftBusy(store, from, at, null, rules, n);
  if (clash != null) return { code: "busy", with: clash };
  const ends = Math.min(at - rule(rules, "ask_close", 60) * MIN, n + rule(rules, "ask_ttl_h", 48) * 3600000);
  const id = store.newId();
  asks.push({ id, from_id: from, to_id: to, gym: row.gym, gym_id: row.gym_id || null, gym_key: row.gym_key ?? "", date: row.date ?? null,
    start_min: row.start_min == null ? null : Math.trunc(Number(row.start_min)), tz: row.tz ?? "UTC", starts_at: iso(at), focus: row.focus,
    status: "pending", decline_code: null, session_id: null, created_at: iso(n), expires_at: iso(ends), responded_at: null });
  return { code: "ok", id, expires_at: iso(ends) };
}

/** lift_ask_answer: do "accept" | "decline" (the person asked) | "withdraw" (the asker); code "another_time" with a decline
 *  (no cooling-off for either side, GC Δ L21). A yes makes the private session (host: the asker, 1 spot) and the locked row.
 *  { code: "ok", status, again, session_id, cleared } or { code: "gone" (status, session_id) | "not_yours" | "bad" | "expired"
 *  | "they_busy" | "busy" (with) }. */
export function liftAskAnswer(store, ask, actor, act, rules, now, code = null) {
  const n = ms(now), span = rules;
  if (act == null || !["accept", "decline", "withdraw"].includes(act)) return { code: "bad" };
  const a = (store.asks || []).find((x) => x.id === ask);
  if (!a) return { code: "gone" };
  if (actor == null || (act === "withdraw" && a.from_id !== actor) || (act !== "withdraw" && a.to_id !== actor)) return { code: "not_yours" };
  if ((act === "withdraw" && a.status === "withdrawn") || (act === "decline" && a.status === "declined") || (act === "accept" && a.status === "accepted")) {
    return { code: "ok", status: a.status, again: true, session_id: a.session_id ?? null, cleared: [] };
  }
  if (a.status !== "pending") return { code: "gone", status: a.status, session_id: a.session_id ?? null };
  if (act === "withdraw" || act === "decline") {
    const status = act === "withdraw" ? "withdrawn" : "declined";
    Object.assign(a, { status, responded_at: iso(n), decline_code: act === "decline" && code === "another_time" ? "another_time" : null });
    return { code: "ok", status, again: false, session_id: null, cleared: [] };
  }
  if (n >= ms(a.expires_at)) { Object.assign(a, { status: "expired", responded_at: iso(n) }); return { code: "expired" }; }
  const f = store.lifter(a.from_id) || {};
  if (f.banned_at != null || liftBusy(store, a.from_id, a.starts_at, null, span, n) != null) {
    Object.assign(a, { status: "expired", responded_at: iso(n) });
    return { code: "they_busy" };
  }
  const clash = liftBusy(store, a.to_id, a.starts_at, null, span, n);
  if (clash != null) return { code: "busy", with: clash };
  const sid = store.newId();
  store.sessions.push({
    id: sid, host_id: a.from_id, level: f.level ?? (store.lifter(a.to_id) || {}).level ?? "beginner", gym: a.gym, gym_id: a.gym_id || null, gym_key: a.gym_key ?? "",
    date: a.date ?? null, start_min: a.start_min ?? null, tz: a.tz ?? "UTC", starts_at: iso(ms(a.starts_at)), focus: a.focus, partners_wanted: 1, note: "",
    open_to: "everyone", lat: null, lng: null, status: "open", cancelled_at: null, hidden_at: null, created_at: iso(n), updated_at: iso(n),
    visibility: "private", instant: false, cancel_code: null, origin: "ask", origin_id: a.id,
  });
  store.partners.push({ session_id: sid, lifter_id: a.to_id, joined_at: iso(n), status: "locked", requested_at: a.created_at ?? iso(n), locked_at: iso(n),
    ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  Object.assign(a, { status: "accepted", responded_at: iso(n), session_id: sid });
  const cleared = [...liftClearOffers(store, a.from_id, a.starts_at, sid, rules, n), ...liftClearOffers(store, a.to_id, a.starts_at, sid, rules, n)];
  return { code: "ok", status: "accepted", again: false, session_id: sid, cleared };
}

/** lift_sweep: requests whose hour has come and asks that ran out (everyone's with lifter null, else that member's). */
export function liftSweep(store, lifter, rules, now) {
  const n = ms(now), closes = rule(rules, "close", 60) * MIN;
  const requests = [], asks = [];
  for (const p of store.partners) {
    const s = sessionOf(store, p.session_id);
    if (!s || p.status !== "requested" || s.instant || n < ms(s.starts_at) - closes) continue;
    if (!(lifter == null || p.lifter_id === lifter || s.host_id === lifter)) continue;
    end(p, "expired", "system", "timeout", n);
    requests.push({ session_id: p.session_id, lifter_id: p.lifter_id, host_id: s.host_id });
  }
  for (const a of store.asks || []) {
    if (a.status !== "pending" || n < ms(a.expires_at) || !(lifter == null || a.from_id === lifter || a.to_id === lifter)) continue;
    Object.assign(a, { status: "expired", responded_at: iso(n) });
    asks.push({ id: a.id, from_id: a.from_id, to_id: a.to_id });
  }
  requests.sort((a, b) => byId(a.session_id, b.session_id) || byId(a.lifter_id, b.lifter_id));
  asks.sort((a, b) => byId(a.id, b.id));
  return { requests, asks };
}

/** lift_purge (the cron, LK8): running-late notes older than 30 days and presence rows not seen for 30 days go.
 *  Returns { late, presence } (how many rows each lost). */
export function liftPurge(store, now) {
  const cut = ms(now) - 30 * 864e5;
  const drop = (list, old) => { let n = 0; for (let i = list.length - 1; i >= 0; i--) if (old(list[i])) { list.splice(i, 1); n++; } return n; };
  return { late: drop(store.late, (r) => ms(r.at) < cut), presence: drop(store.presence, (r) => ms(r.seen_at) < cut) };
}

/** lift_release: a member is banned, or is about to delete their account. Everything they still had ahead of them ends:
 *  the sessions they host are called off ("account"), their requests and locks end (code "account", never late; a private
 *  session ends with its only partner), their pending asks expire, and their presence row goes.
 *  Returns [{ kind: "session", session_id, told } | { kind: "partner", session_id, host_id, was_locked } | { kind: "ask", ask_id, other_id, other_asked }].
 *  (other_asked: the other member sent the ask; only an asker is told it closed.)
 *  (The SQL's UPDATE … RETURNING has no order; the twin lists by session id, then ask id: callers never rely on the order.) */
export function liftRelease(store, lifter, rules, now) {
  const n = ms(now), changed = [];
  const hosted = store.sessions.filter((s) => s.host_id === lifter && lifter != null && s.status === "open" && ms(s.starts_at) > n)
    .sort((a, b) => ms(a.starts_at) - ms(b.starts_at) || byId(a.id, b.id));
  for (const s of hosted) {
    const res = liftCallOff(store, s.id, null, "account", rules, n);
    changed.push({ kind: "session", session_id: s.id, told: res.told ?? null });
  }
  const rows = store.partners
    .filter((p) => { const s = sessionOf(store, p.session_id); return s && p.lifter_id === lifter && live(p) && ms(s.starts_at) > n; })
    .sort((a, b) => byId(a.session_id, b.session_id));
  for (const p of rows) {
    const s = sessionOf(store, p.session_id);
    end(p, p.status === "requested" ? "expired" : "cancelled", "system", "account", n);
    if (s.visibility === "private" && s.status === "open") Object.assign(s, { status: "cancelled", cancelled_at: iso(n), cancel_code: "empty", updated_at: iso(n) });
    changed.push({ kind: "partner", session_id: p.session_id, host_id: s.host_id, was_locked: p.locked_at != null });
  }
  const asks = (store.asks || []).filter((a) => a.status === "pending" && (a.from_id === lifter || a.to_id === lifter)).sort((a, b) => byId(a.id, b.id));
  for (const a of asks) {
    Object.assign(a, { status: "expired", responded_at: iso(n) });
    changed.push({ kind: "ask", ask_id: a.id, other_id: a.from_id === lifter ? a.to_id : a.from_id, other_asked: a.from_id !== lifter });
  }
  const i = (store.presence || []).findIndex((r) => r.lifter_id === lifter);
  if (i >= 0) store.presence.splice(i, 1);
  return changed;
}

/* ── check-in and running late (SPEC 2.4, slice LK4): the twins of lift_checkin and lift_late. store.checkins and
   store.late hold the session_checkins and session_late rows ── */
const committedTo = (store, s, lifter) => lifter != null
  && store.partners.some((p) => p.session_id === s.id && p.status === "locked" && (p.lifter_id === lifter || (s.host_id != null && s.host_id === lifter)));

/** lift_checkin: "I'm here", from LOCK.checkinBeforeMin before the start to LOCK.checkinAfterMin after; once per person.
 *  { code: "ok", again, here, need, everyone } or { code: "gone" | "not_in" | "early" (opens_at) | "closed" }. */
export function liftCheckin(store, session, lifter, near, rules, now) {
  const n = ms(now);
  const s = sessionOf(store, session);
  if (!s || s.status !== "open" || s.cancel_code === "removed") return { code: "gone" };   // report-hidden still works
  if (!committedTo(store, s, lifter)) return { code: "not_in" };
  const T = ms(s.starts_at), opens = T - rule(rules, "checkin_before", 30) * MIN;
  if (n < opens) return { code: "early", opens_at: iso(opens) };
  if (n > T + rule(rules, "checkin_after", 30) * MIN) return { code: "closed" };
  const rows = (store.checkins ||= []);
  const had = rows.some((c) => c.session_id === session && c.lifter_id === lifter);
  if (!had) rows.push({ session_id: session, lifter_id: lifter, at: iso(n), near: near ?? null });
  const need = lockedIn(store, session) + 1;
  const here = rows.filter((c) => c.session_id === session && ((s.host_id != null && c.lifter_id === s.host_id)
    || store.partners.some((p) => p.session_id === session && p.lifter_id === c.lifter_id && p.status === "locked"))).length;
  return { code: "ok", again: had, here, need, everyone: here >= need };
}

/** lift_late: "Running late" 5, 10 or 15 minutes, from LOCK.lateFromMin before the start until check-in closes, three
 *  times at most. { code: "ok", minutes, sent } or { code: "bad" | "gone" | "not_in" | "early" | "closed" | "here" | "enough" }. */
export function liftLate(store, session, lifter, minutes, rules, now) {
  const n = ms(now);
  if (minutes == null || ![5, 10, 15].includes(minutes)) return { code: "bad" };
  const s = sessionOf(store, session);
  if (!s || s.status !== "open" || s.cancel_code === "removed") return { code: "gone" };
  if (!committedTo(store, s, lifter)) return { code: "not_in" };
  const T = ms(s.starts_at);
  if (n < T - rule(rules, "late_from", 120) * MIN) return { code: "early" };
  if (n > T + rule(rules, "checkin_after", 30) * MIN) return { code: "closed" };
  if ((store.checkins || []).some((c) => c.session_id === session && c.lifter_id === lifter)) return { code: "here" };
  const rows = (store.late ||= []);
  const r = rows.find((x) => x.session_id === session && x.lifter_id === lifter);
  if (!r) { rows.push({ session_id: session, lifter_id: lifter, minutes, sent: 1, at: iso(n) }); return { code: "ok", minutes, sent: 1 }; }
  if (r.sent >= rule(rules, "late_max", 3)) return { code: "enough" };
  Object.assign(r, { minutes, sent: r.sent + 1, at: iso(n) });
  return { code: "ok", minutes, sent: r.sent };
}

/* ── blocks (GYMS_CONNECT_SPEC 6 part D, slice G6): the twin of lift_block. store.connections holds the lift_connections
   rows (the demo keeps its own links and passes none) ── */

/** lift_block: blocker blocks blocked. Silent: their connection ends (accepted → ended, pending → withdrawn), pending asks
 *  between them are withdrawn, every request or lock between them in a session not yet started ends with end_code
 *  "blocked" and never late, and a private session left with nobody locked in is off.
 *  { code: "ok", again, released: [{ session_id, host_id, lifter_id, was_locked }], asks: [ids] } or { code: "self" }. */
export function liftBlock(store, blocker, blocked, now) {
  const n = ms(now);
  if (blocker === blocked) return { code: "self" };
  const blocks = (store.blocks ||= []);
  const again = blocks.some((b) => b.blocker_id === blocker && b.blocked_id === blocked);
  if (!again) blocks.push({ blocker_id: blocker, blocked_id: blocked, created_at: iso(n) });
  const pair = (x, y) => (x === blocker && y === blocked) || (x === blocked && y === blocker);
  for (const c of store.connections || []) {
    if ((c.status === "pending" || c.status === "accepted") && pair(c.requester_id, c.addressee_id)) Object.assign(c, { status: c.status === "accepted" ? "ended" : "withdrawn", ended_at: iso(n) });
  }
  const asks = [];
  for (const a of store.asks || []) if (a.status === "pending" && pair(a.from_id, a.to_id)) { Object.assign(a, { status: "withdrawn", responded_at: iso(n) }); asks.push(a.id); }
  asks.sort(byId);
  const released = [];
  for (const p of store.partners) {
    const s = sessionOf(store, p.session_id);
    if (!s || !live(p) || !(ms(s.starts_at) > n) || !pair(s.host_id, p.lifter_id)) continue;
    end(p, p.status === "requested" ? "expired" : "cancelled", "system", "blocked", n);
    p.late_cancel = false;
    released.push({ session_id: p.session_id, host_id: s.host_id, lifter_id: p.lifter_id, was_locked: p.locked_at != null });
  }
  released.sort((a, b) => byId(a.session_id, b.session_id) || byId(a.lifter_id, b.lifter_id));
  for (const s of store.sessions) {
    if (s.visibility !== "private" || s.status !== "open" || !(ms(s.starts_at) > n) || (s.host_id !== blocker && s.host_id !== blocked)) continue;
    if (lockedIn(store, s.id) > 0 || !store.partners.some((p) => p.session_id === s.id && p.end_code === "blocked")) continue;
    Object.assign(s, { status: "cancelled", cancelled_at: iso(n), cancel_code: "empty", updated_at: iso(n) });
  }
  return { code: "ok", again, released, asks };
}
