// An in-memory stand-in for the Supabase client: the query calls the Spot Me functions make, the three RPCs
// (same rules as schema.sql), auth.getUser, and the unique keys that matter (sent_messages, lift_reports).
// Grown from Lumevina's test-policy/mock.mjs. presence_pulse runs js/lockin.js, the same twin the demo runs (SPEC 4.9).

import { presencePulse } from "../../../js/lockin.js";

// PostgREST's logic-tree syntax, as supabase-js hands it over: or("a.eq.1,and(b.lt.2,c.is.null),d.in.(x,y)").
// A value holding , . : ( ) is double-quoted. Like SQL, a comparison with a null column is never true. An operator this
// doesn't model throws, so a test can't pass on a filter the stand-in silently ignored.
const same = (cell, v) => (typeof cell === "number" ? cell === Number(v) : typeof cell === "boolean" ? String(cell) === v : String(cell) === v);
const order = (cell, v) => (typeof cell === "number" ? cell - Number(v) : String(cell) < v ? -1 : String(cell) > v ? 1 : 0);
const OPS = {
  eq: (c, v) => same(c, v), neq: (c, v) => !same(c, v),
  lt: (c, v) => order(c, v) < 0, lte: (c, v) => order(c, v) <= 0, gt: (c, v) => order(c, v) > 0, gte: (c, v) => order(c, v) >= 0,
};
export function logicTree(src) {
  let i = 0;
  const stop = (what) => { throw new Error(`mock: ${what} in or(${src}) at ${i}`); };
  const value = () => {
    if (src[i] === '"') { let v = ""; for (i++; src[i] !== '"'; i++) { if (i >= src.length) stop("an unclosed quote"); if (src[i] === "\\") i++; v += src[i]; } i++; return v; }
    const from = i; while (i < src.length && src[i] !== "," && src[i] !== ")") i++;
    return src.slice(from, i);
  };
  const list = () => { const out = [term()]; while (src[i] === ",") { i++; out.push(term()); } return out; };
  const term = () => {
    const group = /^(and|or)\(/.exec(src.slice(i));
    if (group) { i += group[0].length; const parts = list(); if (src[i++] !== ")") stop("an unclosed group"); return group[1] === "and" ? (r) => parts.every((f) => f(r)) : (r) => parts.some((f) => f(r)); }
    const head = /^([a-z_][a-z0-9_]*)\.([a-z]+)\./i.exec(src.slice(i)) ?? stop("no column.operator.value");
    i += head[0].length;
    const [, col, op] = head;
    if (op === "is") { const v = value(); if (!["null", "true", "false"].includes(v)) stop(`is.${v}`); return (r) => (v === "null" ? (r[col] ?? null) === null : r[col] === (v === "true")); }
    if (op === "in") { if (src[i++] !== "(") stop("in without a (list)"); const vals = []; while (src[i] !== ")") { if (i >= src.length) stop("an unclosed list"); vals.push(value()); if (src[i] === ",") i++; } i++; return (r) => r[col] != null && vals.some((v) => same(r[col], v)); }
    if (!OPS[op]) stop(`an operator the mock doesn't model (${op})`);
    const v = value();
    return (r) => r[col] != null && OPS[op](r[col], v);
  };
  const parts = list();
  if (i !== src.length) stop("something left over");
  return (r) => parts.some((f) => f(r));
}

// SQL LIKE: % any run, _ any one character, a backslash makes the next one literal.
const likeRe = (pat) => {
  let re = "";
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    re += c === "\\" ? (pat[++i] ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : c === "%" ? ".*" : c === "_" ? "." : c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$", "s");
};

// One clock, shared with the edge code (SPEC 7.4, D21): server/functions/_shared/clock.ts reads globalThis.__now too, so
// db.at / db.tick move the board filter, the review window and the rate limits with the mock's own timestamps.
// Tests that never touch it run on real time.
const clockNow = () => (typeof globalThis.__now === "number" ? globalThis.__now : Date.now());
const clockIso = () => new Date(clockNow()).toISOString();

export function makeDb(seed = {}, users = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const T = (n) => (tables[n] ??= []);
  let n = 0;
  const DEFAULTS = { lift_reports: { status: "open", details: "" }, lifters: { email_ok: true, banned_at: null, sex: null, stats: {}, contact: "", role: "member", show_on_sex_boards: false, home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null, tz: "" }, lift_connections: { note: "", session_id: null, ended_at: null }, workouts: { hidden_at: null, with_ids: [], prs: [], flags: [], cleared_at: null, rejected_at: null, gym: "", notes: "" }, test_results: { status: "pending", confirmed_by: null }, workout_comments: { hidden_at: null }, lift_messages: { read_at: null }, lift_reviews: { tags: [], note: "", hidden_at: null } }; // column defaults from schema.sql
  const UNIQUE = { sent_messages: ["kind", "ref"], lift_reports: ["reporter_id", "subject_type", "subject_id"], lift_partners: ["session_id", "lifter_id"], lift_connections: ["requester_id", "addressee_id"], workout_spots: ["workout_id", "lifter_id"], workout_confirms: ["workout_id", "lifter_id"], lift_reviews: ["session_id", "reviewer_id", "subject_id"], lifter_presence: ["lifter_id"] };
  // partial unique indexes: the keys only count among rows the condition holds for (test_results_one_pending)
  const UNIQUE_WHERE = { test_results: [["session_id", "lifter_id", "event"], (r) => r.status === "pending"] };
  const DROPPED = { sent_messages: ["email"] };   // columns schema.sql no longer has: writing one is an error, as in Postgres
  const failing = new Set();                       // db.failReads("lifters"): selects on it return an error, like a timeout
  const from = (name) => {
    const q = { op: "select", filters: [], patch: null, rows: null, single: false, maybe: false, count: false, head: false, order: [], limit: null };
    const b = {
      select(_c, o) { q.returning = true; if (o?.count) { q.count = true; q.head = !!o.head; } return b; },
      insert(r) { q.op = "insert"; q.rows = Array.isArray(r) ? r : [r]; return b; },
      update(p) { q.op = "update"; q.patch = p; return b; },
      delete() { q.op = "delete"; return b; },
      eq(k, v) { q.filters.push((r) => r[k] === v); return b; },
      is(k, v) { q.filters.push((r) => (r[k] ?? null) === v); return b; },
      in(k, a) { q.filters.push((r) => a.includes(r[k])); return b; },
      gt(k, v) { q.filters.push((r) => r[k] > v); return b; },
      gte(k, v) { q.filters.push((r) => r[k] >= v); return b; },
      lte(k, v) { q.filters.push((r) => r[k] <= v); return b; },
      lt(k, v) { q.filters.push((r) => r[k] < v); return b; },
      neq(k, v) { q.filters.push((r) => r[k] !== v); return b; },
      like(k, pat) { q.filters.push((r) => r[k] != null && likeRe(pat).test(String(r[k]))); return b; },
      or(tree) { q.filters.push(logicTree(tree)); return b; },   // each or() is one more condition, ANDed with the rest
      order(k, o) { q.order.push([k, o?.ascending === false ? -1 : 1]); return b; }, limit(n) { q.limit = n; return b; },
      maybeSingle() { q.maybe = true; return b; }, single() { q.single = true; return b; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    const run = () => {
      const t = T(name);
      const hit = () => t.filter((r) => q.filters.every((f) => f(r)));
      if (q.op === "insert") {
        const keys = UNIQUE[name];
        for (const r of q.rows) if (keys && t.some((x) => keys.every((k) => x[k] === r[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
        const [pk, when] = UNIQUE_WHERE[name] ?? [];
        for (const r of q.rows) {
          const row = { ...DEFAULTS[name], ...r };
          if (pk && when(row) && t.some((x) => when(x) && pk.every((k) => x[k] === row[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
        }
        for (const r of q.rows) for (const c of Object.keys(r)) if (DROPPED[name]?.includes(c)) return { data: null, error: { code: "PGRST204", message: `column ${name}.${c} doesn't exist` } };
        const added = q.rows.map((r) => ({ id: r.id ?? `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, created_at: clockIso(), ...DEFAULTS[name], ...(name === "request_log" ? { at: clockIso() } : {}), ...r }));
        t.push(...added);
        return { data: q.single || q.maybe ? added[0] : added, error: null };
      }
      if (q.op === "update") { const h = hit(); h.forEach((r) => Object.assign(r, q.patch)); return { data: q.returning ? h.map((r) => ({ ...r })) : null, error: null }; }   // update().select() returns the rows it changed
      if (q.op === "delete") { hit().forEach((r) => t.splice(t.indexOf(r), 1)); return { data: null, error: null }; }
      if (failing.has(name)) return { data: null, count: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
      let rows = hit();
      // order by each key in turn (a later order() breaks ties in the ones before it), nulls last going up and first going down, as Postgres does
      const cmp = (x, y) => (x == null || y == null ? (x == null) - (y == null) : typeof x === "number" && typeof y === "number" ? x - y : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0);
      if (q.order.length) rows = [...rows].sort((a, b) => { for (const [k, dir] of q.order) { const d = cmp(a[k], b[k]) * dir; if (d) return d; } return 0; });
      if (q.limit != null) rows = rows.slice(0, q.limit);
      if (q.count && q.head) return { data: null, count: rows.length, error: null };
      if (q.maybe || q.single) return { data: rows[0] ? { ...rows[0] } : null, error: null };
      return { data: rows.map((r) => ({ ...r })), error: null };
    };
    return b;
  };
  const now = clockIso;
  const rpcs = {
    lift_post({ p_host, p_row }) {
      if (T("lift_sessions").some((s) => s.host_id === p_host && s.status === "open" && !s.hidden_at && s.starts_at > now())) return { reason: "open_exists" };
      const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
      T("lift_sessions").push({ id, host_id: p_host, ...p_row, status: "open", hidden_at: null, created_at: now(), updated_at: now() });
      return { id };
    },
    lift_join({ p_session, p_lifter }) {
      const s = T("lift_sessions").find((x) => x.id === p_session);
      if (!s || s.status !== "open" || s.hidden_at) return "gone";
      if (T("lifters").find((l) => l.id === s.host_id)?.banned_at) return "gone";   // a banned host's session is off the board
      if (s.starts_at <= now()) return "started";
      if (s.host_id === p_lifter) return "host";
      if (s.open_to && s.open_to !== "everyone") {
        const who = T("lifters").find((l) => l.id === p_lifter)?.sex;
        if (!who || (s.open_to === "women" && who !== "female") || (s.open_to === "men" && who !== "male")) return "open_to";
      }
      const ps = T("lift_partners").filter((p) => p.session_id === p_session);
      if (ps.some((p) => p.lifter_id === p_lifter)) return "already";
      if (ps.length >= s.partners_wanted) return "full";
      T("lift_partners").push({ session_id: p_session, lifter_id: p_lifter, joined_at: now() });
      return "ok";
    },
    lift_edit({ p_session, p_host, p_row }) {
      const s = T("lift_sessions").find((x) => x.id === p_session);
      if (!s || s.host_id !== p_host) return "not_host";
      if (s.status !== "open" || s.hidden_at) return "gone";
      if (s.starts_at <= now()) return "started";
      if (p_row.partners_wanted < T("lift_partners").filter((p) => p.session_id === p_session).length) return "below_joined";
      const { tz: _tz, ...rest } = p_row;
      Object.assign(s, rest, { updated_at: now() });
      return "ok";
    },
  };
  // the twin's store over the mock's own tables (function-owned: only presence_pulse writes lifter_presence, I9)
  const twin = () => ({ presence: T("lifter_presence"), lifter: (id) => T("lifters").find((l) => l.id === id) ?? null });
  rpcs.presence_pulse = ({ p_lifter, p_set, p_gym, p_gym_id, p_gym_key, p_rules }) => {
    db.calls.push(["presence_pulse", p_lifter ?? null, p_set ?? null]);
    return presencePulse(twin(), p_lifter ?? null, p_set ?? null, p_gym ?? "", p_gym_id ?? null, p_gym_key ?? "", p_rules ?? {}, clockNow());
  };
  const db = {
    calls: [],   // rpc calls in order: [name, ...] (the presence tests check what a refused call never reached)
    // the clock: now() in ms; at(iso) pins it; tick(minutes) moves it (pinning real time first); realTime() lets it go
    now: clockNow,
    at: (iso) => { const ms = Date.parse(iso); if (Number.isNaN(ms)) throw new Error("mock: db.at needs a date, got " + iso); globalThis.__now = ms; },
    tick: (minutes) => { globalThis.__now = clockNow() + minutes * 60_000; },
    realTime: () => { delete globalThis.__now; },
    from, tables, failReads: (t, on = true) => (on ? failing.add(t) : failing.delete(t)),
    rpc: async (fn, args) => ({ data: rpcs[fn](args), error: null }),
    auth: {
      getUser: async (jwt) => ({ data: { user: users[jwt] ?? null } }),
      // deleting the auth user cascades to everything that references the member (schema.sql: on delete cascade)
      admin: { deleteUser: async (id) => {
        const refs = { lifters: ["id"], lift_sessions: ["host_id"], lift_partners: ["lifter_id"], lift_connections: ["requester_id", "addressee_id"], lift_messages: ["sender_id", "recipient_id"],
          lift_reports: ["reporter_id"], lifter_presence: ["lifter_id"], workouts: ["lifter_id"], workout_spots: ["lifter_id"], workout_comments: ["lifter_id"], workout_confirms: ["lifter_id"], test_results: ["lifter_id"], lift_reviews: ["reviewer_id", "subject_id"] };
        for (const [t, cols] of Object.entries(refs)) tables[t] = T(t).filter((r) => !cols.some((c) => r[c] === id));
        const sids = new Set(T("lift_sessions").map((s) => s.id)), wids = new Set(T("workouts").map((w) => w.id));
        tables.lift_partners = T("lift_partners").filter((p) => sids.has(p.session_id));
        tables.lift_reviews = T("lift_reviews").filter((x) => sids.has(x.session_id));
        tables.workout_spots = T("workout_spots").filter((x) => wids.has(x.workout_id));
        tables.workout_comments = T("workout_comments").filter((x) => wids.has(x.workout_id));
        delete users[Object.keys(users).find((k) => users[k].id === id)];
        return { error: null };
      } },
    },
  };
  return db;
}

// The network: only the email service may be called.
export function makeNet() {
  const net = { emails: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes("api.resend.com/emails")) {
      const body = JSON.parse(init.body);
      net.emails.push({ to: body.to, subject: body.subject, text: String(body.html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() });
      return { ok: true, status: 200, json: async () => ({ id: "em_1" }) };
    }
    throw new Error("unexpected network call in test: " + u);
  };
  return net;
}
