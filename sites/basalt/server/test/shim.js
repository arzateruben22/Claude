// A small stand-in for Supabase's REST + auth endpoints over local Postgres,
// just enough for supabase-js as js/remote.js uses it. Roles and RLS are real:
// every request runs as anon or authenticated with the JWT claims set.
const http = require('http');
const { Pool, types } = require('pg');
types.setTypeParser(1082, v => v); // dates as YYYY-MM-DD, like PostgREST
// Connection comes from the usual PG* variables (PGHOST, PGPORT, PGUSER, PGDATABASE).
const pool = new Pool({ max: 12 });
const PORT = +process.env.PORT || 8790;

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = p => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(p) + '.sig';
const unjwt = t => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()); } catch (e) { return null; } };
const ANON = jwt({ role: 'anon', iss: 'supabase', exp: 4102444800 });
const users = {}; // email -> id
const outbox = []; // emailed links
const log = [];

const userFor = email => {
  email = email.toLowerCase();
  if (!users[email]) users[email] = require('crypto').randomUUID();
  return { id: users[email], email, aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() };
};
const sessionFor = email => {
  const u = userFor(email), exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: jwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp }), refresh_token: 'r-' + u.email, token_type: 'bearer', expires_in: 3600, expires_at: exp, user: u };
};

const id = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error('bad identifier ' + s), { status: 400 }); return '"' + s + '"'; };

async function run(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('select set_config($1, $2, true), set_config($3, $4, true)', ['role', claims.role === 'authenticated' ? 'authenticated' : 'anon', 'request.jwt.claims', JSON.stringify(claims)]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}

function where(params, table, vals) {
  const parts = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'on_conflict', 'columns', 'offset'].includes(k)) continue;
    const m = /^(eq|neq|gt|gte|lt|lte|in|is)\.(.*)$/s.exec(v);
    if (!m) throw Object.assign(new Error('unsupported filter ' + k + '=' + v), { status: 400 });
    const col = id(table) + '.' + id(k);
    if (m[1] === 'in') {
      const list = m[2].replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, ''));
      vals.push(list); parts.push(col + '::text = any($' + vals.length + '::text[])');
    } else if (m[1] === 'is') parts.push(col + ' is ' + (m[2] === 'null' ? 'null' : m[2] === 'true' ? 'true' : 'false'));
    else { vals.push(m[2]); parts.push(col + ' ' + { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[m[1]] + ' $' + vals.length); }
  }
  return parts.length ? ' where ' + parts.join(' and ') : '';
}

async function rest(req, url, body, claims) {
  const seg = url.pathname.replace(/^\/rest\/v1\//, '').split('/');
  const p = [...url.searchParams];
  const prefer = req.headers.prefer || '';
  const wantsOne = /vnd\.pgrst\.object/.test(req.headers.accept || '');
  if (seg[0] === 'rpc') {
    const fn = seg[1], args = body || {};
    const meta = (await pool.query("select p.proretset, t.typtype, t.typname from pg_proc p join pg_type t on t.oid = p.prorettype where p.proname = $1 and p.pronamespace = 'public'::regnamespace", [fn])).rows[0];
    if (!meta) throw Object.assign(new Error('Could not find the function public.' + fn), { status: 404, code: 'PGRST202' });
    const keys = Object.keys(args), vals = keys.map(k => args[k]);
    const sql = 'select * from public.' + id(fn) + '(' + keys.map((k, i) => id(k) + ' => $' + (i + 1)).join(', ') + ')';
    const rows = await run(claims, c => c.query(sql, vals)).then(r => r.rows);
    if (meta.proretset || meta.typtype === 'c') return { status: 200, json: rows };
    if (meta.typname === 'void') return { status: 200, json: null };
    return { status: 200, json: rows[0] ? rows[0][fn] : null };
  }
  const t = seg[0], tq = 'public.' + id(t), vals = [];
  if (req.method === 'GET') {
    const sel = (url.searchParams.get('select') || '*').split(',').map(s => s === '*' ? '*' : id(s)).join(',');
    let sql = 'select ' + sel + ' from ' + tq + ' as ' + id(t) + where(p, t, vals);
    const order = url.searchParams.get('order');
    if (order) sql += ' order by ' + order.split(',').map(o => { const [c, dir, nulls] = o.split('.'); return id(c) + (dir === 'desc' ? ' desc' : ' asc') + (nulls === 'nullsfirst' ? ' nulls first' : nulls === 'nullslast' ? ' nulls last' : ''); }).join(', ');
    if (url.searchParams.get('limit')) sql += ' limit ' + (+url.searchParams.get('limit'));
    const rows = (await run(claims, c => c.query(sql, vals))).rows;
    if (wantsOne) { if (rows.length !== 1) throw Object.assign(new Error('JSON object requested, multiple (or no) rows returned'), { status: 406, code: 'PGRST116' }); return { status: 200, json: rows[0] }; }
    return { status: 200, json: rows };
  }
  const ret = /return=representation/.test(prefer);
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body];
    const cols = Object.keys(list[0] || {});
    vals.push(JSON.stringify(list));
    let sql = 'insert into ' + tq + ' (' + cols.map(id).join(',') + ') select ' + cols.map(id).join(',') + ' from json_populate_recordset(null::' + tq + ', $1)';
    if (/resolution=merge-duplicates/.test(prefer)) {
      const key = (url.searchParams.get('on_conflict') || 'id').split(',').map(id);
      const upd = cols.filter(c => !key.includes(id(c)));
      sql += ' on conflict (' + key.join(',') + ') do ' + (upd.length ? 'update set ' + upd.map(c => id(c) + ' = excluded.' + id(c)).join(', ') : 'nothing');
    }
    sql += ret ? ' returning *' : '';
    const rows = (await run(claims, c => c.query(sql, vals))).rows;
    return ret ? { status: 201, json: rows } : { status: 201 };
  }
  if (req.method === 'PATCH') {
    const cols = Object.keys(body);
    vals.push(JSON.stringify(body));
    const sql = 'update ' + tq + ' as ' + id(t) + ' set ' + cols.map(c => id(c) + ' = r.' + id(c)).join(', ') + ' from json_populate_record(null::' + tq + ', $1) r' + where(p, t, vals).replace(' where ', ' where ') + (ret ? ' returning ' + id(t) + '.*' : '');
    const rows = (await run(claims, c => c.query(sql, vals))).rows;
    return ret ? { status: 200, json: rows } : { status: 204 };
  }
  if (req.method === 'DELETE') {
    const sql = 'delete from ' + tq + ' as ' + id(t) + where(p, t, vals) + (ret ? ' returning *' : '');
    const rows = (await run(claims, c => c.query(sql, vals))).rows;
    return ret ? { status: 200, json: rows } : { status: 204 };
  }
  throw Object.assign(new Error('method'), { status: 405 });
}

async function auth(req, url, body, claims) {
  const path = url.pathname.replace(/^\/auth\/v1\//, '');
  if (path === 'otp') {
    const s = sessionFor(body.email);
    const back = (url.searchParams.get('redirect_to') || body.redirect_to || (body.options || {}).emailRedirectTo || 'http://localhost:8765/dashboard.html');
    const link = back + '#access_token=' + s.access_token + '&expires_at=' + s.expires_at + '&expires_in=3600&refresh_token=' + s.refresh_token + '&token_type=bearer&type=magiclink';
    outbox.push({ email: body.email, link });
    return { status: 200, json: {} };
  }
  if (path === 'user') {
    if (claims.role !== 'authenticated') return { status: 401, json: { message: 'invalid JWT', code: 401 } };
    return { status: 200, json: userFor(claims.email) };
  }
  if (path === 'token') {
    const email = String(body.refresh_token || '').replace(/^r-/, '');
    return { status: 200, json: sessionFor(email) };
  }
  if (path === 'logout') return { status: 204 };
  return { status: 404, json: { message: 'not here: ' + path } };
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (url.pathname === '/_outbox') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify(outbox)); }
  if (url.pathname === '/_log') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify(log)); }
  let raw = ''; for await (const ch of req) raw += ch;
  let body = null; try { body = raw ? JSON.parse(raw) : null; } catch (e) {}
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  const claims = unjwt(tok) || { role: 'anon' };
  let out;
  try {
    if (url.pathname.startsWith('/rest/v1/')) out = await rest(req, url, body, claims);
    else if (url.pathname.startsWith('/auth/v1/')) out = await auth(req, url, body, claims);
    else out = { status: 404, json: { message: 'no route' } };
  } catch (e) {
    const code = e.code || '';
    const status = e.status || (code === '42501' ? (claims.role === 'anon' ? 401 : 403) : code.startsWith('P0') ? 400 : code === '23P01' || code === '23505' ? 409 : 400);
    out = { status, json: { message: e.message, code, details: e.detail || null, hint: e.hint || null } };
  }
  log.push(req.method + ' ' + url.pathname + url.search + ' [' + (claims.role) + '] -> ' + out.status + (out.status >= 400 ? ' ' + JSON.stringify(out.json) : ''));
  res.writeHead(out.status, { ...cors, 'content-type': 'application/json' });
  res.end(out.json === undefined ? '' : JSON.stringify(out.json));
}).listen(PORT, () => console.log('shim on', PORT, 'anon key', ANON));
module.exports = { ANON };
