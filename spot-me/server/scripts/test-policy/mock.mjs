// An in-memory stand-in for the Supabase client: the query calls the Spot Me functions make, the RPCs, auth.getUser,
// and the unique keys that matter (sent_messages, lift_reports, lift_notices). Grown from Lumevina's test-policy/mock.mjs.
// Every RPC runs its twin in js/lockin.js, the same file the demo runs (SPEC 4.9, 7.4): there are two implementations
// of each rule (schema.sql and the twin, kept equal by test-sql's parity run), never a third one written here.

import * as twins from "../../../js/lockin.js";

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
  const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  // rows a test pushes straight into db.tables skip DEFAULTS: give them the schema's defaults before anything reads them
  const fill = () => {
    for (const r of T("lift_sessions")) for (const [k, v] of Object.entries(DEFAULTS.lift_sessions)) if (r[k] === undefined) r[k] = k === "instant" ? r.focus === "Test day" : v;
    for (const r of T("lift_partners")) {
      for (const [k, v] of Object.entries(DEFAULTS.lift_partners)) if (r[k] === undefined) r[k] = v;
      r.joined_at ??= clockIso(); r.requested_at ??= r.joined_at;
      if (r.status === "locked" && r.locked_at == null) r.locked_at = r.joined_at;
      if (r.locked_at === undefined) r.locked_at = null;
    }
  };
  const DEFAULTS = { lift_reports: { status: "open", details: "" }, lifters: { email_ok: true, banned_at: null, sex: null, stats: {}, contact: "", role: "member", show_on_sex_boards: false, home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null, tz: "", shows_up: false, rely: {}, usual_times: [], onboarded_at: null, asks_from: "everyone", alerts_on: false, quiet_start: 1320, quiet_end: 420 }, lift_connections: { note: "", session_id: null, ended_at: null }, workouts: { hidden_at: null, with_ids: [], prs: [], flags: [], cleared_at: null, rejected_at: null, gym: "", notes: "" }, test_results: { status: "pending", confirmed_by: null }, workout_comments: { hidden_at: null }, lift_messages: { read_at: null, session_id: null, quick: null }, lift_reviews: { tags: [], note: "", hidden_at: null },
    lift_sessions: { status: "open", hidden_at: null, cancelled_at: null, visibility: "board", instant: false, cancel_code: null, origin: "post", origin_id: null, gym_id: null, gym_key: "", open_to: "everyone", note: "" },
    // SPEC 7.4: a row a test builds without a status was an old instant join, so it means "locked"
    lift_partners: { status: "locked", ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false },
    lift_notices: { read_at: null, emailed_at: null, session_id: null, actor_id: null, facts: {} },
    lift_photos: { status: "pending", verdict: "", tries: 0, screened_at: null, hidden_at: null, deleted_at: null, bytes: 0 } }; // column defaults from schema.sql
  const UNIQUE = { lift_blocks: ["blocker_id", "blocked_id"], sent_messages: ["kind", "ref"], lift_reports: ["reporter_id", "subject_type", "subject_id"], lift_partners: ["session_id", "lifter_id"], lift_connections: ["requester_id", "addressee_id"], workout_spots: ["workout_id", "lifter_id"], workout_confirms: ["workout_id", "lifter_id"], lift_reviews: ["session_id", "reviewer_id", "subject_id"], lifter_presence: ["lifter_id"], lift_notices: ["lifter_id", "kind", "ref"] };
  // partial unique indexes: the keys only count among rows the condition holds for (test_results_one_pending)
  const UNIQUE_WHERE = { test_results: [["session_id", "lifter_id", "event"], (r) => r.status === "pending"] };
  const DROPPED = { sent_messages: ["email"] };   // columns schema.sql no longer has: writing one is an error, as in Postgres
  const failing = new Set();                       // db.failReads("lifters"): selects on it return an error, like a timeout
  // a jsonb text field as PostgREST filters it ("rely->>at"): the field as text, null when missing
  const cell = (r, k) => { const m = /^(\w+)->>(\w+)$/.exec(k); if (!m) return r[k]; const v = r[m[1]]?.[m[2]]; return v == null ? null : String(v); };
  const from = (name) => {
    const q = { op: "select", filters: [], patch: null, rows: null, single: false, maybe: false, count: false, head: false, order: [], limit: null };
    const b = {
      select(_c, o) { q.returning = true; if (o?.count) { q.count = true; q.head = !!o.head; } return b; },
      insert(r) { q.op = "insert"; q.rows = Array.isArray(r) ? r : [r]; return b; },
      update(p) { q.op = "update"; q.patch = p; return b; },
      delete() { q.op = "delete"; return b; },
      eq(k, v) { q.filters.push((r) => r[k] === v); return b; },
      is(k, v) { q.filters.push((r) => (r[k] ?? null) === v); return b; },
      not(k, op, v) { if (op !== "is" || v !== null) throw new Error(`mock: not(${k}, ${op}) isn't modelled`); q.filters.push((r) => (r[k] ?? null) !== null); return b; },
      in(k, a) { q.filters.push((r) => a.includes(r[k])); return b; },
      gt(k, v) { q.filters.push((r) => cell(r, k) != null && cell(r, k) > v); return b; },
      gte(k, v) { q.filters.push((r) => cell(r, k) != null && cell(r, k) >= v); return b; },
      lte(k, v) { q.filters.push((r) => cell(r, k) != null && cell(r, k) <= v); return b; },
      lt(k, v) { q.filters.push((r) => cell(r, k) != null && cell(r, k) < v); return b; },
      neq(k, v) { q.filters.push((r) => r[k] !== v); return b; },
      like(k, pat) { q.filters.push((r) => r[k] != null && likeRe(pat).test(String(r[k]))); return b; },
      or(tree) { q.filters.push(logicTree(tree)); return b; },   // each or() is one more condition, ANDed with the rest
      order(k, o) { q.order.push([k, o?.ascending === false ? -1 : 1]); return b; }, limit(n) { q.limit = n; return b; },
      maybeSingle() { q.maybe = true; return b; }, single() { q.single = true; return b; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    const run = () => {
      fill();
      const t = T(name);
      const hit = () => t.filter((r) => q.filters.every((f) => f(r)));
      if (q.op === "insert") {
        const keys = UNIQUE[name];
        for (const r of q.rows) if (keys && t.some((x) => keys.every((k) => x[k] === r[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
        // lift_connections_pair: one row per pair, whoever asked first (least/greatest of the two ids)
        const pair = (x) => [x.requester_id, x.addressee_id].sort().join();
        if (name === "lift_connections") for (const r of q.rows) if (t.some((x) => pair(x) === pair(r))) return { data: null, error: { code: "23505", message: "duplicate" } };
        const [pk, when] = UNIQUE_WHERE[name] ?? [];
        for (const r of q.rows) {
          const row = { ...DEFAULTS[name], ...r };
          if (pk && when(row) && t.some((x) => when(x) && pk.every((k) => x[k] === row[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
        }
        for (const r of q.rows) for (const c of Object.keys(r)) if (DROPPED[name]?.includes(c)) return { data: null, error: { code: "PGRST204", message: `column ${name}.${c} doesn't exist` } };
        const added = q.rows.map((r) => ({ id: r.id ?? newId(), created_at: clockIso(), ...DEFAULTS[name], ...(name === "request_log" ? { at: clockIso() } : {}), ...r }));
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
  // the twin's store over the mock's own tables (the function-owned tables are only written through it, I9)
  const store = () => ({
    sessions: T("lift_sessions"), partners: T("lift_partners"), asks: T("lift_asks"), blocks: T("lift_blocks"), presence: T("lifter_presence"),
    checkins: T("session_checkins"), late: T("session_late"), connections: T("lift_connections"),
    lifter: (id) => T("lifters").find((l) => l.id === id) ?? null, newId,
  });
  const now = clockNow;
  // name → the twin, with the SQL argument names (schema.sql signatures); p_rules is lockRules() from the edge code
  const rpcs = {
    lift_post: (a) => twins.liftPost(store(), a.p_host, a.p_row, a.p_rules, now()),
    lift_join: (a) => twins.liftJoin(store(), a.p_session, a.p_lifter, a.p_rules, a.p_seen ?? null, now()),
    lift_lock: (a) => twins.liftLock(store(), a.p_session, a.p_host, a.p_lifter, a.p_rules, now()),
    lift_drop: (a) => twins.liftDrop(store(), a.p_session, a.p_actor, a.p_target, a.p_only ?? null, a.p_reason ?? null, a.p_rules, now(), a.p_late_ok ?? true),
    lift_call_off: (a) => twins.liftCallOff(store(), a.p_session, a.p_actor ?? null, a.p_code, a.p_rules, now()),
    lift_edit: (a) => twins.liftEdit(store(), a.p_session, a.p_host, a.p_row, a.p_rules, now()),
    lift_sweep: (a) => twins.liftSweep(store(), a.p_lifter ?? null, a.p_rules, now()),
    lift_busy: (a) => twins.liftBusy(store(), a.p_lifter, a.p_at, a.p_except ?? null, { span: a.p_span }, now()),
    lift_blocked: (a) => twins.liftBlocked(store(), a.p_a, a.p_b),
    lift_release: (a) => twins.liftRelease(store(), a.p_lifter, a.p_rules, now()),
    lift_block: (a) => twins.liftBlock(store(), a.p_blocker, a.p_blocked, now()),
    lift_purge: () => twins.liftPurge(store(), now()),
    lift_ask: (a) => twins.liftAsk(store(), a.p_from, a.p_to, a.p_row, a.p_rules, now()),
    lift_ask_answer: (a) => twins.liftAskAnswer(store(), a.p_ask, a.p_actor ?? null, a.p_do, a.p_rules, now(), a.p_code ?? null),
    lift_checkin: (a) => twins.liftCheckin(store(), a.p_session, a.p_lifter, a.p_near ?? null, a.p_rules, now()),
    lift_late: (a) => twins.liftLate(store(), a.p_session, a.p_lifter, a.p_minutes ?? null, a.p_rules, now()),
    presence_pulse: (a) => {
      db.calls.push(["presence_pulse", a.p_lifter ?? null, a.p_set ?? null]);
      return twins.presencePulse(store(), a.p_lifter ?? null, a.p_set ?? null, a.p_gym ?? "", a.p_gym_id ?? null, a.p_gym_key ?? "", a.p_rules ?? {}, now());
    },
  };
  const failingRpcs = new Set();
  // Supabase Storage (slice PHOTO): buckets of path → bytes. failStorage(true) makes every upload fail
  const buckets = {};
  let storageDown = false;
  const storage = {
    from: (bucket) => {
      const b = (buckets[bucket] ??= new Map());
      return {
        upload: async (path, bytes, opts = {}) => {
          if (storageDown) return { data: null, error: { message: "mock: storage down" } };
          if (b.has(path) && !opts.upsert) return { data: null, error: { message: "The resource already exists", statusCode: "409" } };
          b.set(path, new Uint8Array(bytes)); return { data: { path }, error: null };
        },
        download: async (path) => (b.has(path) ? { data: new Blob([b.get(path)]), error: null } : { data: null, error: { message: "Object not found" } }),
        remove: async (paths) => { for (const p of paths) b.delete(p); return { data: [], error: null }; },
        createSignedUrls: async (paths, sec) => ({ data: paths.map((p) => ({ path: p, signedUrl: b.has(p) ? `https://proj.supabase.co/storage/v1/object/sign/${bucket}/${p}?token=t&ttl=${sec}` : null, error: b.has(p) ? null : "not found" })), error: null }),
      };
    },
  };
  const db = {
    storage, buckets, failStorage: (on = true) => { storageDown = on; },
    calls: [],   // rpc calls in order: [name, ...] (the presence tests check what a refused call never reached)
    // the clock: now() in ms; at(iso) pins it; tick(minutes) moves it (pinning real time first); realTime() lets it go
    now: clockNow,
    at: (iso) => { const ms = Date.parse(iso); if (Number.isNaN(ms)) throw new Error("mock: db.at needs a date, got " + iso); globalThis.__now = ms; },
    tick: (minutes) => { globalThis.__now = clockNow() + minutes * 60_000; },
    realTime: () => { delete globalThis.__now; },
    from, tables, failReads: (t, on = true) => (on ? failing.add(t) : failing.delete(t)),
    // failRpc(fn): that function answers an error (as a dropped connection would) until failRpc(fn, false)
    failRpc: (fn, on = true) => (on ? failingRpcs.add(fn) : failingRpcs.delete(fn)),
    rpc: async (fn, args) => {
      // the SQL functions that get their twin in a later slice (liftAsk, liftAskAnswer in LK7) fail loudly here
      // rather than pass on a rule nobody ran
      if (!rpcs[fn]) throw new Error(`mock: no twin for ${fn} yet`);
      if (failingRpcs.has(fn)) return { data: null, error: { message: `mock: ${fn} failed` } };
      fill();
      if (fn !== "presence_pulse") db.calls.push([fn]);
      return { data: rpcs[fn](args ?? {}), error: null };
    },
    auth: {
      getUser: async (jwt) => ({ data: { user: users[jwt] ?? null } }),
      // deleting the auth user cascades to everything that references the member (schema.sql: on delete cascade). C27 /
      // scan #8: first the lifters_release trigger runs lift_release (their upcoming hosted sessions are called off with
      // cancel_code 'account', their requests and locks end), then lift_sessions.host_id is set null, so past sessions,
      // results and reviews stay
      admin: { deleteUser: async (id) => {
        fill();
        twins.liftRelease(store(), id, {}, clockNow());   // the lifters_release trigger (schema.sql)
        for (const s of T("lift_sessions")) if (s.host_id === id) s.host_id = null;
        for (const x of T("lift_notices")) if (x.actor_id === id) x.actor_id = null;
        const refs = { lifters: ["id"], lift_partners: ["lifter_id"], lift_notices: ["lifter_id"], lift_asks: ["from_id", "to_id"], lift_blocks: ["blocker_id", "blocked_id"],
          session_checkins: ["lifter_id"], session_late: ["lifter_id"], lift_connections: ["requester_id", "addressee_id"], lift_messages: ["sender_id", "recipient_id"],
          lift_reports: ["reporter_id"], lifter_presence: ["lifter_id"], workouts: ["lifter_id"], workout_spots: ["lifter_id"], workout_comments: ["lifter_id"], workout_confirms: ["lifter_id"], test_results: ["lifter_id"], lift_reviews: ["reviewer_id", "subject_id"], lift_photos: ["lifter_id"] };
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

// The network: only the email service may be called, and the image screen (slice PHOTO), whose answer a test sets:
// net.screen = (request) => answer object | "down" (a 503) | "throw" (no connection). Unset: the screen is down.
export function makeNet() {
  const net = { emails: [], screens: [], screen: null };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (/^https:\/\/rekognition\.[a-z0-9-]+\.amazonaws\.com\/$/.test(u)) {
      const req = { headers: init.headers, body: JSON.parse(init.body) };
      net.screens.push(req);
      const a = net.screen ? net.screen(req) : "down";
      if (a === "throw") throw new Error("mock: connection refused");
      if (a === "down") return { ok: false, status: 503, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => a };
    }
    if (u.includes("api.resend.com/emails")) {
      const body = JSON.parse(init.body);
      net.emails.push({ to: body.to, subject: body.subject, text: String(body.html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() });
      return { ok: true, status: 200, json: async () => ({ id: "em_1" }) };
    }
    throw new Error("unexpected network call in test: " + u);
  };
  return net;
}
