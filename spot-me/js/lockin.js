/* Spot Me: the JavaScript twin of the SQL functions in server/schema.sql (SPEC 4.9).

   The SQL functions are the truth in production. The demo (js/api.js, on its localStorage store) and the test database
   (server/scripts/test-policy/mock.mjs) run the same transitions through this one file, so there are two implementations
   (SQL and this), not three. Each function returns exactly the JSON its SQL namesake returns (same codes, same keys) and
   changes the arrays in the store in place. server/scripts/test-sql.mjs runs one list of scenarios through both and
   compares every answer and every row.

   store = { presence: [rows with the SQL column names], lifter(id) → { display_name, level, banned_at } | null }
   Times in rows are ISO strings; `now` is a Date, a number (ms) or an ISO string. Plain ES module, no DOM, no network. */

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
