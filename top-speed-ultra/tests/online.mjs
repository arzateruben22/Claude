// Requires the ordinary sportsbar build and local fixture for browser checks. Run the two commands below first.
// Live rooms, slice 1 (PROJECT_OC_MULTIPLAYER.md): the suite's `online` group. Everything runs on this machine: the
// room server under Cloudflare's local runner (wrangler dev), a stand-in for Supabase (accounts, invite codes, blocks,
// reports, bans) answered by this file, and two browser pages of Vega & Vinnie's built with that room server named.
// Nothing here reaches the internet and nothing is deployed.
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts                                             (the default page)
//   npx vite build --config tests/room-fixture.vite.ts
//   node tests/online.mjs [--only=wire|browsers]        (server/rooms dependencies required)
// Writes tests/out/online/online-checks.json and screenshots.
import { venueBrowser } from './venue-browser.mjs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests', 'out', 'online'); mkdirSync(OUT, { recursive: true });
const PAGE = path.join(ROOT, 'tests', 'out', 'vv-room-page', 'sportsbar.html'), PLAIN = path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html');
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const want = (g) => !only.length || only.includes(g);
if (want('browsers') && (!existsSync(PAGE) || !existsSync(PLAIN))) {
  throw new Error('Requires the ordinary sportsbar build and local fixture. Run npx vite build --config src/onfoot/vite.sportsbar.config.ts && npx vite build --config tests/room-fixture.vite.ts');
}
const V = JSON.parse(readFileSync(path.join(ROOT, 'server', 'rooms', 'data', 'vv.json'), 'utf8'));
const PORT = 8787, SB_PORT = 8799, URL_ = `http://127.0.0.1:${PORT}`, CAP = 4, TTL = 6, SERVICE = crypto.randomUUID(), HATE = 'zzhatezz';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, note = '') { results.push({ name, ok: !!ok, note: String(note) }); console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${note ? '  · ' + note : ''}`); writeFileSync(path.join(OUT, 'online-checks.json'), JSON.stringify(results, null, 1)); }

// ------------------------------------------------------------------------------------------- the stand-in Supabase
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = { A: uid(1), B: uid(2), C: uid(3), D: uid(4), E: uid(5), KID: uid(6), BANNED: uid(7), X: uid(8), Y: uid(9) };
const identity = Object.fromEntries([...Object.keys(U),'GHOST'].map(k => [k, crypto.randomUUID()]));
const db = {
  users: Object.fromEntries(Object.entries(U).map(([k, id]) => [identity[k], id])),
  profiles: Object.fromEntries(Object.values(U).map((id) => [id, { is_13_plus: id !== U.KID }])),
  bans: [{ user_id: U.BANNED, kind: 'ban', until: null }],
  codes: { 'FRIENDS-1': { max: 50, uses: 0, expires: null }, 'ONE-USE': { max: 1, uses: 0, expires: null }, 'OLD-CODE': { max: 5, uses: 0, expires: Date.now() - 1000 }, 'ROOM-2': { max: 50, uses: 0, expires: null }, 'ROOM-3': { max: 50, uses: 0, expires: null } },
  uses: new Set(), blocks: [], reports: [], calls: [], badKey: 0, n: 0,
};
const sb = createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const j = body ? JSON.parse(body) : null, q = u.searchParams, eq = (k) => (q.get(k) ?? '').replace(/^eq\./, '');
    db.calls.push(`${req.method} ${u.pathname}`);
    if (u.pathname === '/auth/v1/user') { const id = db.users[(req.headers.authorization ?? '').replace('Bearer ', '')]; return id ? send(200, { id }) : send(401, { msg: 'bad token' }); }
    if (req.headers.apikey !== SERVICE || req.headers.authorization !== 'Bearer ' + SERVICE) { db.badKey++; return send(401, { msg: 'service key' }); }
    if (u.pathname === '/rest/v1/profiles') return send(200, db.profiles[eq('id')] ? [db.profiles[eq('id')]] : []);
    if (u.pathname === '/rest/v1/room_bans' && req.method === 'GET') return send(200, db.bans.filter((b) => b.user_id === eq('user_id')));
    if (u.pathname === '/rest/v1/room_bans' && req.method === 'POST') { db.bans.push(j); return send(201, []); }
    if (u.pathname === '/rest/v1/rpc/redeem_invite') {
      const c = db.codes[j.p_code], k = j.p_code + '|' + j.p_user, live = c && (!c.expires || c.expires > Date.now());
      if (db.uses.has(k)) return send(200, !!live);
      if (!live || c.uses >= c.max) return send(200, false);
      c.uses++; db.uses.add(k); return send(200, true);
    }
    if (u.pathname === '/rest/v1/room_blocks' && req.method === 'GET') { const m = /blocker\.eq\.([0-9a-f-]+)/.exec(q.get('or') ?? ''); return send(200, db.blocks.filter((b) => b.blocker === m?.[1] || b.blocked === m?.[1])); }
    if (u.pathname === '/rest/v1/room_blocks' && req.method === 'POST') { let b = db.blocks.find((x) => x.blocker === j.blocker && x.blocked === j.blocked); if (!b) { b = { id: uid(900 + ++db.n), ...j }; db.blocks.push(b); } return send(201, [b]); }
    if (u.pathname === '/rest/v1/room_blocks' && req.method === 'DELETE') { const i = db.blocks.findIndex((b) => b.id === eq('id') && b.blocker === eq('blocker')); return send(200, i >= 0 ? db.blocks.splice(i, 1) : []); }
    if (u.pathname === '/rest/v1/room_reports' && req.method === 'POST') { db.reports.push({ ...j, created_at: new Date().toISOString() }); return send(201, []); }
    if (u.pathname === '/rest/v1/room_reports' && req.method === 'GET') return send(200, db.reports.filter((r) => r.target === eq('target')).map((r) => ({ reporter: r.reporter })));
    send(404, { msg: 'not stood in for: ' + u.pathname });
  });
});
await new Promise((r) => sb.listen(SB_PORT, '127.0.0.1', r));

// ------------------------------------------------------------------------------------------- the room server, locally
const vars = { SUPABASE_URL: `http://127.0.0.1:${SB_PORT}`, SUPABASE_SERVICE_KEY: SERVICE, TICKET_SECRET: crypto.randomUUID(), ALLOWED_ORIGINS: '*', FRIENDS_CAP: String(CAP), TICKET_TTL_S: String(TTL), HATE_WORDS: HATE, JOIN_PER_MIN: '30' };
if (await fetch(URL_ + '/health').then((r) => r.ok, () => false)) { console.error(`something is already listening on ${PORT}: stop it first (pkill -f workerd)`); sb.close(); process.exit(2); }
const wr = spawn('npx', ['--no-install', 'wrangler', 'dev', '--local', '--port', String(PORT), '--ip', '127.0.0.1', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: path.join(ROOT, 'server', 'rooms'), stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
let wrLog = ''; wr.stdout.on('data', (d) => (wrLog += d)); wr.stderr.on('data', (d) => (wrLog += d));
let browser = null;
const stop = async (code) => { try { await browser?.close(); } catch { /* closed */ } try { process.kill(-wr.pid, 'SIGTERM'); } catch { /* gone */ } sb.close(); writeFileSync(path.join(OUT, 'wrangler.log'), wrLog); setTimeout(() => process.exit(code), 300); };
process.on('uncaughtException', async (e) => { console.error(e); await stop(1); }); process.on('unhandledRejection', async (e) => { console.error(e); await stop(1); });
let up = false;
for (let i = 0; i < 90 && !up; i++) { await sleep(1000); up = await fetch(URL_ + '/health').then((r) => r.ok, () => false); }
if (!up) { console.error('the room server did not start:\n' + wrLog.slice(-1500)); await stop(2); }

// ------------------------------------------------------------------------------------------- a bare client (no game)
const NAME = { A: 'Ana', B: 'Ben', C: 'Cal', D: 'Dee', E: 'Eli', X: 'Xio', Y: 'Yan' };
const askJoin = (who, code, handle = NAME[who] ?? 'Someone', extra = {}) => fetch(URL_ + '/join', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://test', ...(who ? { Authorization: 'Bearer ' + identity[who] } : {}) }, body: JSON.stringify({ venue: 'vv', code, handle, ch: 'marcus-bell', ...extra }) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
function socket(ticket) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?t=${encodeURIComponent(ticket)}`), c = { ws, got: [], raw: [], open: false, closed: false, hi: null };
  ws.onopen = () => (c.open = true);
  ws.onmessage = (e) => { c.raw.push(String(e.data)); const m = JSON.parse(e.data); c.got.push(m); if (m.k === 'hi') c.hi = m; };
  // (the game sends its state once a second while still; a bare client keeps the link alive the same way)
  const beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"k":"p","c":0}'); }, 3000);
  ws.onclose = () => { c.closed = true; clearInterval(beat); }; ws.onerror = () => { c.closed = true; clearInterval(beat); };
  c.send = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  c.wait = async (pred, ms = 4000) => { const t0 = Date.now(); for (;;) { const m = c.got.find(pred); if (m) return m; if (Date.now() - t0 > ms) return null; await sleep(25); } };
  c.since = () => { const n = c.got.length; return () => c.got.slice(n); };
  c.at = (x, z, extra = {}) => c.send({ k: 's', x, z, h: 0, a: 'idle', seat: null, ...extra });
  return c;
}
async function enter(who, code = 'FRIENDS-1', handle = NAME[who]) { const j = await askJoin(who, code, handle); if (!j.ok) return { j }; const c = socket(j.ticket); await c.wait((m) => m.k === 'hi' || m.k === 'bye', 5000); c.j = j; return c; }
const bye = async (...cs) => { for (const c of cs) try { c.ws.close(); } catch { /* closed */ } await sleep(250); };
// places from the venue's own data: the seat nearest where you start, its neighbour, and a far walkable point
const A0 = V.anchors[0], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const S1 = V.seats.slice().sort((a, b) => dist(a, A0) - dist(b, A0))[0], S2 = V.seats.filter((s) => s.id !== S1.id).sort((a, b) => dist(a, S1) - dist(b, S1))[0];
const FAR = V.seats.slice().sort((a, b) => dist({ x: b.ax, z: b.az }, { x: S1.ax, z: S1.az }) - dist({ x: a.ax, z: a.az }, { x: S1.ax, z: S1.az }))[0];
const nearS1 = { x: S1.ax, z: S1.az };

if (want('wire')) {
  console.log('online: the room server at the wire');
  // ---- who gets a ticket
  check('no sign-in: no ticket', (await askJoin(null, 'FRIENDS-1')).why === 'signin');
  db.users[identity.GHOST] = undefined; check('an unknown sign-in: no ticket', (await askJoin('GHOST', 'FRIENDS-1')).why === 'signin');
  check('an account not marked 13 or over: no ticket', (await askJoin('KID', 'FRIENDS-1')).why === 'age');
  check('a banned account: no ticket', (await askJoin('BANNED', 'FRIENDS-1')).why === 'banned');
  check('a wrong invite code: no ticket', (await askJoin('A', 'NOT-A-CODE')).why === 'code');
  check('an expired invite code: no ticket', (await askJoin('A', 'OLD-CODE')).why === 'code');
  { const a = await askJoin('X', 'ONE-USE'), b = await askJoin('Y', 'ONE-USE'), again = await askJoin('X', 'ONE-USE');
    check('a one-use code: the first account in, the second refused, the first may come back', a.ok && b.why === 'code' && again.ok && db.codes['ONE-USE'].uses === 1, `uses ${db.codes['ONE-USE'].uses}`); }
  { const j = await askJoin('A', 'FRIENDS-1', 'ab<script>'); const c = socket(j.ticket); const hi = await c.wait((m) => m.k === 'hi');
    const j2 = await askJoin('B', 'FRIENDS-1', 'asshole'); const c2 = socket(j2.ticket); await c2.wait((m) => m.k === 'hi');
    const seen = (await c.wait((m) => m.k === 'in'))?.p.handle ?? '';
    check('a name the filter would mask, or with odd characters, is replaced', !!hi && /^Player\d{4}$/.test(seen), seen); await bye(c, c2); }

  // ---- the ticket
  { const j = await askJoin('A', 'FRIENDS-1'); const c1 = socket(j.ticket); await c1.wait((m) => m.k === 'hi');
    const c2 = socket(j.ticket); await sleep(700);
    check('a ticket works once', !!c1.hi && !c2.hi && c2.closed);
    const bad = socket(j.ticket.slice(0, -3) + 'abc'); await sleep(500); check('a ticket with a changed signature is refused', !bad.hi && bad.closed);
    const [body, sig] = j.ticket.split('.'); const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), uid: U.B }), 'utf8').toString('base64url') + '.' + sig;
    const f = socket(forged); await sleep(500); check('a ticket edited to another account is refused', !f.hi && f.closed);
    const late = await askJoin('C', 'FRIENDS-1'); await sleep((TTL + 1) * 1000); const l = socket(late.ticket); await sleep(600);
    check(`a ticket older than ${TTL} s is refused`, !l.hi && l.closed); await bye(c1); }

  // ---- the room's numbers: NPCs make way, the cap holds
  { const a = await enter('A'), b = await enter('B');
    const r2 = await a.wait((m) => m.k === 'room' && m.players === 2);
    const c = await enter('C'); const r3 = await a.wait((m) => m.k === 'room' && m.players === 3);
    check('guests = crowdTarget(players): 59, 58, 57 as 1, 2, 3 players arrive', a.hi.guests === 59 && b.hi.guests === 58 && r2?.guests === 58 && c.hi.guests === 57 && r3?.guests === 57, `${a.hi.guests}, ${b.hi.guests}, ${c.hi.guests}`);
    const d = await enter('D'), e = await enter('E'); await sleep(300);
    check(`the cap (${CAP} here) is the server's: the next join is refused`, d.hi?.players === CAP && !e.hi && e.got.some((m) => m.k === 'bye' && m.why === 'full'), `cap in hello ${a.hi.cap}`);
    { const raw = b.raw.concat(c.raw, d.raw).join(''), listed = b.hi.list.find((p) => p.sid === a.hi.sid);
      check('what others are told of a player: a room id and a name, no account id', !raw.includes(U.A) && !Object.values(identity).some(id=>raw.includes(id)) && listed?.handle === 'Ana', `${raw.includes(U.A)} ${Object.values(identity).some(id=>raw.includes(id))} ${JSON.stringify(listed)}`); }
    const a2 = await enter('A'); await sleep(300);
    check('one link per account: a second join replaces the first', !!a2.hi && a.got.some((m) => m.k === 'bye' && m.why === 'replaced') && a2.hi.players === CAP);
    await bye(a2, b, c, d);
    const again = await enter('A', 'ROOM-2'); check('a room that emptied starts again from one', again.hi?.players === 1 && again.hi?.guests === 59, JSON.stringify(again.j ?? again.hi)); await bye(again); }

  // ---- moves: speed, bounds, seats
  { const a = await enter('A', 'ROOM-2'), b = await enter('B', 'ROOM-2');
    a.at(nearS1.x, nearS1.z); b.at(S2.ax, S2.az); await sleep(300);
    const step = 0.2; let x = nearS1.x; const seen = b.since();
    for (let i = 0; i < 5; i++) { x += step; a.at(x, nearS1.z, { a: 'walk' }); await sleep(100); }   // 2 m/s: under the limit
    await sleep(300);
    const lastSeen = seen().filter((m) => m.k === 'u').flatMap((m) => m.ps).filter((p) => p[0] === a.hi.sid).pop();
    check('a walk at walking speed reaches the other player', !!lastSeen && Math.abs(lastSeen[1] - x) < 0.02 && lastSeen[4] === 'walk', lastSeen ? `x ${lastSeen[1]}` : 'nothing');
    const before = b.since(); a.at(FAR.ax, FAR.az); const fix = await a.wait((m) => m.k === 'fix' && m.why === 'speed'); await sleep(300);
    const leaked = before().filter((m) => m.k === 'u').flatMap((m) => m.ps).some((p) => p[0] === a.hi.sid && Math.abs(p[1] - FAR.ax) < 0.5 && Math.abs(p[2] - FAR.az) < 0.5);
    check(`a jump of ${dist({ x: FAR.ax, z: FAR.az }, nearS1).toFixed(0)} m is refused, the player told where they are, and nobody else sees it`, !!fix && Math.abs(fix.x - x) < 0.02 && !leaked);
    a.at(V.x0 - 40, V.z0 - 40); check('a position off the venue is refused', !!(await a.wait((m) => m.k === 'fix' && m.why === 'bounds')));
    a.at(x - step * 5, nearS1.z); await sleep(200);
    a.at(S1.x, S1.z, { a: 'sit', seat: S1.id }); const sat = await b.wait((m) => m.k === 'u' && m.ps.some((p) => p[0] === a.hi.sid && p[5] === S1.id));
    check('a seat within reach is granted and the other player sees it', !!sat);
    b.at(S1.x, S1.z, { a: 'sit', seat: S1.id }); const no = await b.wait((m) => m.k === 'fix' && m.why === 'seat');
    check('a seat someone is in is refused', !!no && no.seat === null);
    const c = await enter('C', 'ROOM-2'); c.at(FAR.ax, FAR.az); await sleep(150); c.at(S2.x, S2.z, { a: 'sit', seat: S2.id });
    check('a seat out of reach is refused', !!(await c.wait((m) => m.k === 'fix' && m.why === 'seat')));
    a.at(S1.ax, S1.az, { seat: null }); await sleep(200); b.at(S1.x, S1.z, { a: 'sit', seat: S1.id });
    check('a seat that was left can be taken', !!(await a.wait((m) => m.k === 'u' && m.ps.some((p) => p[0] === b.hi.sid && p[5] === S1.id))));
    for (let i = 0; i < 4; i++) { c.at(V.x0 - 40, V.z0 - 40); await sleep(60); } await sleep(300);
    check('five refused moves in a minute close the link', c.got.some((m) => m.k === 'bye' && m.why === 'moves') && c.closed);
    const d = await enter('D', 'ROOM-2'); for (let i = 0; i < 45; i++) d.at(nearS1.x, nearS1.z); await sleep(400);
    check('a flood of position messages closes the link', d.got.some((m) => m.k === 'bye' && m.why === 'flood') && d.closed);
    await bye(a, b); }

  // ---- text: the filter and the limits are the server's; distance; blocks; reports
  { const a = await enter('A', 'ROOM-3'), b = await enter('B', 'ROOM-3'), c = await enter('C', 'ROOM-3');
    a.at(nearS1.x, nearS1.z); b.at(S2.ax, S2.az); c.at(FAR.ax, FAR.az); await sleep(300);
    const farM = dist({ x: FAR.ax, z: FAR.az }, nearS1);
    a.send({ k: 't', id: '1', text: 'hello there' });
    const got = await b.wait((m) => m.k === 't' && m.id === '1'); await sleep(300);
    check('a line reaches a player nearby, with the sender\'s name', got?.text === 'hello there' && got.handle === 'Ana' && got.from === a.hi.sid);
    check(`and not one ${farM.toFixed(0)} m away (20 m in a venue)`, farM > 20 && !c.got.some((m) => m.k === 't'), `${farM.toFixed(1)} m`);
    await sleep(2100); a.send({ k: 't', id: '2', text: 'what an ass, call me 714 555 0199 or www.example.com' });
    const m2 = await b.wait((m) => m.k === 't' && m.id === '2');
    check('a client that skipped the filter gains nothing: masked, the number and the link removed', !!m2 && m2.text.includes('a**') && !/555|example/.test(m2.text), m2?.text);
    b.send({ k: 'lvl', level: 1 }); await sleep(2100); a.send({ k: 't', id: '3', text: 'well shit' });
    const m3 = await b.wait((m) => m.k === 't' && m.id === '3');
    check('a reader at strictness 1 still gets the server\'s floor (4)', m3?.text === 'well s***', m3?.text);
    await sleep(2100); const pre = b.since(); a.send({ k: 't', id: '4', text: "i'll kill you" }); const no4 = await a.wait((m) => m.k === 'no' && m.id === '4');
    await sleep(2100); a.send({ k: 't', id: '5', text: `you ${HATE}` }); const no5 = await a.wait((m) => m.k === 'no' && m.id === '5'); await sleep(300);
    check('a threat, and a word on the hate list, never leave the server', no4?.why === 'blocked' && no5?.why === 'blocked' && !pre().some((m) => m.k === 't'));
    await sleep(6500); for (let i = 0; i < 6; i++) a.send({ k: 't', id: 'r' + i, text: 'line ' + i }); await sleep(600);
    const through = b.got.filter((m) => m.k === 't' && /^r\d/.test(m.id)).length, refused = a.got.filter((m) => m.k === 'no' && m.why === 'rate').length;
    check('the send rate is the server\'s: a burst of six, some refused', through >= 1 && through <= 3 && refused >= 3, `${through} through, ${refused} refused`);
    a.send('x'.repeat(600)); a.send('{not json'); await sleep(200); check('an oversized or broken message is dropped and the link stays', !a.closed);

    // blocks, both ways, at the wire
    b.send({ k: 'b', sid: a.hi.sid });
    const outB = await b.wait((m) => m.k === 'out' && m.sid === a.hi.sid), outA = await a.wait((m) => m.k === 'out' && m.sid === b.hi.sid), listed = await b.wait((m) => m.k === 'blocked' && m.list.length === 1);
    check('a block hides each player from the other at once, and is kept', !!outB && !!outA && listed?.list[0].handle === 'Ana' && db.blocks.length === 1 && db.blocks[0].blocker === U.B && db.blocks[0].blocked === U.A);
    await sleep(2100); const bN = b.raw.length, aN = a.raw.length;
    a.send({ k: 't', id: 'blockedline', text: 'can you read this secretword' }); a.at(nearS1.x + 0.2, nearS1.z, { a: 'walk' });
    await sleep(2100); b.send({ k: 't', id: 'otherway', text: 'and this otherword' }); b.at(S2.ax + 0.2, S2.az, { a: 'walk' }); await sleep(800);
    const bAfter = b.raw.slice(bN).join('\n'), aAfter = a.raw.slice(aN).join('\n');
    check('a blocked player\'s text never arrives: no frame to the blocker carries it, or them', !bAfter.includes('secretword') && !bAfter.includes(a.hi.sid) && a.got.some((m) => m.k === 't' && m.id === 'blockedline'), `${b.raw.length - bN} frames to the blocker`);
    check('and the reverse: nothing of the blocker reaches the blocked player', !aAfter.includes('otherword') && !aAfter.includes(b.hi.sid));
    await bye(b); const b2 = await enter('B', 'ROOM-3');
    check('the block holds after leaving and coming back', !!b2.hi && !b2.hi.list.some((p) => p.handle === 'Ana') && b2.hi.blocked.length === 1 && !a.got.slice(-3).some((m) => m.k === 'in'));
    b2.send({ k: 'ub', ref: b2.hi.blocked[0].ref });
    check('unblocking brings each back to the other', !!(await b2.wait((m) => m.k === 'in' && m.p.handle === 'Ana')) && !!(await a.wait((m) => m.k === 'in' && m.p.handle === 'Ben')) && db.blocks.length === 0);

    // reports: the server's own copy of the lines
    c.at(FAR.ax, FAR.az); c.send({ k: 'r', sid: a.hi.sid, why: 'Threats' }); await c.wait((m) => m.k === 'ok');
    const rep = db.reports[0];
    check('a report carries the server\'s copy of the player\'s lines (the reporter sends none)', !!rep && rep.reporter === U.C && rep.target === U.A && rep.reason === 'Threats' && rep.lines.some((l) => l.text.includes('secretword')) && rep.lines.every((l) => !/kill/.test(l.text)), `${rep?.lines.length} lines`);
    b2.at(S2.ax, S2.az); b2.send({ k: 'r', sid: a.hi.sid, why: 'Spam' }); await b2.wait((m) => m.k === 'ok');
    const d = await enter('D', 'ROOM-3'); d.send({ k: 'r', sid: a.hi.sid, why: 'Spam' }); await d.wait((m) => m.k === 'ok');
    const muted = await a.wait((m) => m.k === 'muted' && m.on); await sleep(2100); a.send({ k: 't', id: 'm1', text: 'still here' });
    check('three reporters in a day mute the player\'s text until reviewed', !!muted && (await a.wait((m) => m.k === 'no' && m.id === 'm1'))?.why === 'muted' && db.bans.some((x) => x.user_id === U.A && x.kind === 'mute'));
    await bye(a, b2, c, d);
    db.bans = db.bans.filter((x) => x.user_id !== U.A); db.reports.length = 0; }
  { let last = null; for (let i = 0; i < 34; i++) last = await askJoin('Y', 'FRIENDS-1'); check('too many joins a minute from one account are refused (30 here; 6 when deployed)', last.why === 'rate' && last.status === 429); }
  check('every database call carried the service key; none without it', db.badKey === 0 && db.calls.length > 20, `${db.calls.length} calls`);
}

// ------------------------------------------------------------------------------------------- two browsers
if (want('browsers')) {
  console.log('online: two browsers in Vega & Vinnie\'s');
  if (!existsSync(PAGE)) { check('the online build exists (tests/out/vv-room-page)', false, 'build it first (the header says how)'); await stop(1); }
  browser = await venueBrowser();
  const errors = [];
  const COUNT = () => { const W = window.WebSocket; window.__ws = 0; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__ws++; } }; const f = window.fetch; window.__fetch = []; window.fetch = (...a) => { window.__fetch.push(String(a[0]?.url ?? a[0])); return f(...a); }; };
  async function boot(file, tag) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } }); await ctx.addInitScript(COUNT);
    const page = await ctx.newPage(); page.setDefaultTimeout(600000);
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`)); page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
    await page.goto(pathToFileURL(file).href + '?quality=low&day=Sat&hour=21');
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 600000, polling: 300 });
    return page;
  }
  const N = (page, js, arg) => page.evaluate(js, arg);
  const st = (page) => N(page, () => window.__onfoot.net.state());
  const until = (page, fn, arg, ms = 120000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }).then(() => true, () => false);
  const frames = async (page, n = 3) => { const f0 = await N(page, () => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 600000, polling: 100 }); };

  if (existsSync(PLAIN)) {
    const p = await boot(PLAIN, 'plain');
    const o = await N(p, () => ({ offered: window.__onfoot.net !== undefined || window.__onfoot.netData !== undefined, row: !!document.getElementById('onlineBtn'), ws: window.__ws, fetch: window.__fetch.length, chip: !!document.getElementById('netChip') }));
    check('the default build offers no Online, runs none of it and opens no link', !o.offered && !o.row && o.ws === 0 && !o.chip, JSON.stringify(o));
    await p.context().close();
  } else check('the default build offers no Online', false, 'dist/sportsbar/sportsbar.html is missing: build it first');

  const A = await boot(PAGE, 'A'), B = await boot(PAGE, 'B');
  const idle = await N(A, () => ({ offered: window.__onfoot.net.offered, row: document.getElementById('onlineBtn')?.textContent ?? '', ws: window.__ws, fetch: window.__fetch.length, guests: window.__onfoot.net.guests() }));
  check('the online build: an "Online · Friends test · invite only" row in Settings, and no link until you join', idle.offered && /Online/.test(idle.row) && /Friends test · invite only/.test(idle.row) && idle.ws === 0 && idle.fetch === 0, idle.row);
  check('offline the room has its 60 guests as before', idle.guests.target === 60 && idle.guests.players === 0, JSON.stringify(idle.guests));

  // the panel: the rules must be agreed, a bad code says so
  await N(A, () => window.__onfoot.net.show());
  const panel = await N(A, () => document.getElementById('netSheet').textContent);
  check('the join panel says what this is, asks for sign-in, 13+, a code and the rules', /Friends test · invite only · not a public server/.test(panel) && /signed in/.test(panel) && /13 or over/.test(panel) && /Invite code/.test(panel) && /zero tolerance/.test(panel));
  await A.fill('#netCode', 'FRIENDS-1'); await A.fill('#netHandle', 'Ana'); await A.click('#netSheet button[data-act=join]');
  check('joining without agreeing to the rules is refused in the panel', /Tick the box/.test(await N(A, () => document.querySelector('#netSheet .msg').textContent)) && (await N(A, () => window.__ws)) === 0);
  check('what was typed is still in the boxes', (await A.inputValue('#netCode')) === 'FRIENDS-1' && (await A.inputValue('#netHandle')) === 'Ana');
  await A.check('#netAgree'); await A.click('#netSheet button[data-act=join]');
  await until(A, () => /Sign in first/.test(document.querySelector('#netSheet .msg')?.textContent ?? ''), null, 20000);
  check('joining while signed out says to sign in, and opens no link', /Sign in first/.test(await N(A, () => document.querySelector('#netSheet .msg').textContent)) && (await N(A, () => window.__ws)) === 0);
  await A.click('#netSheet button[data-act=close]');

  // both in: the numbers, the label
  const g0 = await N(A, () => window.__onfoot.net.guests());
  const whyA = await N(A, id => window.__onfoot.net.join('FRIENDS-1', 'Ana', id), identity.A);
  await frames(A, 3); const sA1 = await st(A), gA1 = await N(A, () => window.__onfoot.net.guests());
  const whyB = await N(B, id => window.__onfoot.net.join('FRIENDS-1', 'Ben', id), identity.B);
  await until(A, () => window.__onfoot.net.state().players === 2); await frames(A, 3); await frames(B, 3);
  const sA2 = await st(A), sB2 = await st(B), gA2 = await N(A, () => window.__onfoot.net.guests()), gB2 = await N(B, () => window.__onfoot.net.guests());
  check('two browsers join the same room', whyA === '' && whyB === '' && sA2.online && sB2.online && sA2.room === sB2.room && sA2.players === 2 && sB2.players === 2, `${whyA}${whyB} ${sA2.room}`);
  check('NPCs drop as players join: the guest target 60, then 59, then 58, on both pages', g0.target === 60 && gA1.target === 59 && gA2.target === 58 && gB2.target === 58 && sA2.guests === 58, `${g0.target}, ${gA1.target}, ${gA2.target}`);
  check('and the guests in the room never pass the target', g0.now <= 60 && gA1.now <= 59 && gA2.now <= 58 && gB2.now <= 58 && gA2.now < g0.now + 1, `${g0.now} offline, ${gA1.now} with one player, ${gA2.now} and ${gB2.now} with two`);
  check('the label on screen while in a room', /Friends test · invite only · not a public server · 2 here/.test(sA2.label), sA2.label);
  check('each sees the other as a player: a body in the scene and a name tag', sA2.others.length === 1 && sA2.others[0].handle === 'Ben' && sB2.others[0].handle === 'Ana' && sB2.others[0].built && sB2.others[0].inScene, JSON.stringify(sB2.others[0]));

  // walk and sit: A walks to the nearest seat and sits; B watches A cross the lot
  const track = []; let moved = 0;
  await N(A, (id) => window.__onfoot.tapSeat(id), S1.id);
  for (let i = 0; i < 400; i++) { await sleep(500); const o = (await st(B)).others[0]; if (!o) break; const l = track[track.length - 1]; if (!l || Math.hypot(o.x - l.x, o.z - l.z) > 0.3) { track.push({ x: o.x, z: o.z }); moved++; } if (o.seat === S1.id) break; }
  const aPos = await N(A, () => { const p = window.__onfoot.pos(); return { x: p.lx, z: p.lz, sitting: window.__onfoot.net.state() && window.__onfoot.action?.().sitting }; });
  const oB = (await st(B)).others[0];
  check('B sees A walk: a run of positions between the start and the seat', moved >= 4, `${moved} positions seen`);
  check('B sees A sit, in that seat, at that place', oB?.seat === S1.id && oB.anim === 'sit' && Math.hypot(oB.x - S1.x, oB.z - S1.z) < 0.1 && Math.hypot(aPos.x - S1.x, aPos.z - S1.z) < 0.1, JSON.stringify(oB));
  check('no move was refused on the way', (await st(A)).log.fixes.length === 0, JSON.stringify((await st(A)).log.fixes));
  // B walks to the seat beside it, then tries A's seat
  await N(B, (id) => window.__onfoot.tapSeat(id), S2.id);
  await until(A, (id) => window.__onfoot.net.state().others[0]?.seat === id, S2.id, 300000);
  check('A sees B walk over and sit beside them', (await st(A)).others[0]?.seat === S2.id);
  await N(B, () => window.__onfoot.net.stand()); await sleep(600);
  await N(B, (id) => window.__onfoot.net.sit(id), S1.id);
  await until(B, () => window.__onfoot.net.state().log.fixes.length > 0, null, 20000); await frames(B, 3);
  const bFix = await st(B), bSeat = await N(B, () => window.__onfoot.pos());
  check('B cannot take A\'s seat: the server refuses, B is stood back up', bFix.log.fixes.some((f) => f.why === 'seat') && (await st(A)).others[0]?.seat === null, JSON.stringify(bFix.log.fixes));
  void bSeat;
  await A.screenshot({ path: path.join(OUT, 'a-sees-b.png') }); await B.screenshot({ path: path.join(OUT, 'b-sees-a.png') });

  // chat (B first sits a few metres off and turns to face A, so the screenshot shows A's name tag and the line)
  const S3 = V.seats.filter((s) => s.id !== S1.id && s.id !== S2.id).sort((a, b) => Math.abs(dist(a, S1) - 5) - Math.abs(dist(b, S1) - 5))[0];
  await N(B, (id) => window.__onfoot.tapSeat(id), S3.id);
  await until(A, (id) => window.__onfoot.net.state().others[0]?.seat === id, S3.id, 300000);
  await N(B, (s) => window.__onfoot.net.lookAt(s.x, 1.5, s.z), S1); await frames(B, 3);
  await N(A, () => window.__onfoot.net.say('hello from Ana'));
  await until(B, () => window.__onfoot.net.state().log.texts.some((t) => t.text === 'hello from Ana'), null, 20000); await frames(B, 2);
  await B.screenshot({ path: path.join(OUT, 'b-reads-a.png') }); await frames(A, 2);
  const tB = (await st(B)).log.texts.find((t) => t.text === 'hello from Ana'), tA = (await st(A)).log.texts.find((t) => t.text === 'hello from Ana');
  const bubB = await N(B, () => document.getElementById('hud')?.textContent ?? document.body.textContent), bubA = await N(A, () => document.body.textContent);
  check('a line typed in one browser shows in the other, under the sender\'s name', tB?.handle === 'Ana' && !tB.mine && tA?.mine && /hello from Ana/.test(bubB) && /hello from Ana/.test(bubA));
  const tagB = (await st(B)).others[0]?.tag;
  check('B, facing A, sees A\'s name tag on screen', tagB === 'Ana', String(tagB));
  await sleep(2200); await N(B, () => window.__onfoot.net.say('what an ass'));
  await until(A, () => window.__onfoot.net.state().log.texts.some((t) => /a\*\*/.test(t.text)), null, 20000);
  check('the server\'s filter is what both read', (await st(A)).log.texts.some((t) => t.text === 'what an a**') && (await st(B)).log.texts.some((t) => t.text === 'what an a**' && t.mine));

  // block
  await N(B, (sid) => window.__onfoot.net.block(sid), sB2.others[0].sid);
  await until(A, () => window.__onfoot.net.state().others.length === 0, null, 20000); await frames(B, 3);
  await sleep(2200); await N(A, () => window.__onfoot.net.say('a secretword for Ben'));
  await until(A, () => window.__onfoot.net.state().log.texts.some((t) => /secretword/.test(t.text)), null, 20000); await sleep(1500);
  const blA = await st(A), blB = await st(B);
  check('after a block neither sees the other, and the blocked player\'s line never arrives', blA.others.length === 0 && blB.others.length === 0 && !blB.log.texts.some((t) => /secretword/.test(t.text)) && blB.blocked.length === 1 && blB.blocked[0].handle === 'Ana' && !(await N(B, () => document.body.textContent)).includes('secretword'));
  await N(B, (ref) => window.__onfoot.net.unblock(ref), blB.blocked[0].ref);
  await until(A, () => window.__onfoot.net.state().others.length === 1, null, 20000);
  // report, from the name tag's menu
  await N(B, () => window.__onfoot.net.show()); await B.click('#netSheet button[data-act=menu]'); await B.click('#netSheet button[data-act=report][data-i="1"]');
  await until(B, () => window.__onfoot.net.state().log.reported > 0, null, 20000);
  check('a report from the player\'s menu reaches the queue with the server\'s lines', db.reports.length === 1 && db.reports[0].reason === 'Threats' && db.reports[0].target === U.A && db.reports[0].lines.some((l) => /secretword/.test(l.text)), `${db.reports[0]?.lines.length} lines`);
  await B.click('#netSheet button[data-act=close]');

  // leaving
  await N(A, () => window.__onfoot.net.leave());
  await until(B, () => window.__onfoot.net.state().players === 1, null, 20000); await frames(B, 3);
  const end = { a: await st(A), b: await st(B), ga: await N(A, () => window.__onfoot.net.guests()), gb: await N(B, () => window.__onfoot.net.guests()) };
  check('when one leaves, the other is told, a guest comes back, and the leaver is offline with 60 again', !end.a.online && end.a.label === '' && end.ga.target === 60 && end.b.players === 1 && end.b.others.length === 0 && end.gb.target === 59, `${end.ga.target} and ${end.gb.target}`);
  check('no page error in either browser', errors.length === 0, errors.slice(0, 3).join(' | '));
}

const bad = results.filter((r) => !r.ok);
console.log(`online: ${results.length - bad.length}/${results.length} passed${bad.length ? ' · failed: ' + bad.map((b) => b.name).join('; ') : ''}`);
await stop(bad.length ? 1 : 0);
