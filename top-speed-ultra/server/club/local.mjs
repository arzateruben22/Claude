// Private loopback host. Synthetic fixtures and signed admission use separate
// instances. Neither accepts account provisioning or a claimed time over HTTP.
import { openState } from './state.mjs';
import { admissions } from './identity.mjs';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { ALIASES } from '../../src/game/clubProfile.ts';
import { RateLimit, sanitise, mask } from '../../src/net/filter.ts';
import { ROOM, CAP, RADIUS, PHRASES, REASONS, BAYS } from '../../src/net/clubRules.ts';

export async function startClub(html, now = Date.now) {
  return listen(html,now);
}

// Never mix synthetic provision() credentials or preassigned scores into a
// signed room. Membership, aliases and invite codes are private server data.
export async function startVerifiedClub(html, { issuer, publicKey, members, database, timedMile = false, now = Date.now }) {
  const auth = admissions(issuer,publicKey);
  const mile = timedMile === true ? await (await import('./mile.mjs')).course() : null;
  return listen(html,now,auth,members,database,mile);
}

async function listen(html, now, auth, members, database, mile) {
  const accounts = new Map(), tickets = new Map(), sessions = new Map();
  const active = account => account?.allowed13Plus === true && !state.suspended(account.id);
  const blocked = (a,b) => state.blocked(a.id,b.id);
  const near = (a,b) => {
    const p = BAYS[a.bay], q = BAYS[b.bay];
    return Math.hypot(p.x - q.x, p.z - q.z) <= RADIUS;
  };
  function provision({ code, alias, allowed13Plus, verifiedMileMs }, subject) {
    if (!Number.isInteger(alias) || !ALIASES[alias] || typeof code !== 'string' || !/^[A-Z0-9-]{4,32}$/.test(code)) throw Error('Bad fixture');
    const key = subject ?? randomUUID();
    if (accounts.has(key)) throw Error('Duplicate Club member');
    accounts.set(key, { id:subject ?? randomUUID(), code, alias, allowed13Plus, verifiedMileMs,
      phrases:[], rate:new RateLimit(now) });
    return key;
  }
  if (auth) {
    for (const {subject,code,alias,allowed13Plus} of members) {
      provision({code,alias,allowed13Plus},auth.subject(subject));
    }
  }
  const state = openState(database);
  state.prune(now());
  function snapshot(s) {
    const rows = [], present = [], hidden = [], a = s.account;
    for (const b of accounts.values()) {
      if (a === b || b.code !== a.code) continue;
      if (!active(b) || blocked(a,b)) {
        if (s.ids.has(b)) hidden.push(s.ids.get(b));
        continue;
      }
      const outgoing = state.requested(a.id,b.id), incoming = state.requested(b.id,a.id);
      const peer = sessions.get(b.session);
      const mileMs = mile ? state.best(b.id,mile.version) : b.verifiedMileMs;
      if (!peer && !incoming && !outgoing && !mileMs) continue;
      // Even a reconnecting friend gets a new opaque identifier for each viewer session.
      if (!s.ids.has(b)) s.ids.set(b, randomUUID());
      const sid = s.ids.get(b), alias = b.alias;
      rows.push({ sid, alias, incoming, outgoing, mutual:incoming && outgoing, mileMs });
      if (peer) present.push({ sid, alias, bay:peer.bay });
    }
    const lines = [];
    for (const {sender,text} of s.inbox.splice(0)) {
      if (sessions.get(sender.account.session) === sender && !state.muted(sender.account.id,now()) && near(s,sender) && !blocked(a,sender.account))
        lines.push({ sid:s.ids.get(sender.account), text });
    }
    return { rows, present, hidden, lines };
  }

  function act(action, key, body) {
    const t = now();
    state.prune(t);
    for (const [k,s] of sessions) if (s.expires <= t || !active(s.account)) sessions.delete(k);
    for (const [k,v] of tickets) if (v.expires <= t) tickets.delete(k);
    if (action === 'join') {
      const grant = auth?.read(key,t);
      const a = accounts.get(auth ? grant?.subject : key);
      if (!active(a) || body.code !== a.code || body.venue !== ROOM) return;
      if (auth && !state.consume(grant,t)) return;
      const until = grant?.until ?? Infinity;
      tickets.delete(a.ticket);
      a.ticket = randomUUID();
      tickets.set(a.ticket, {account:a, until, expires:Math.min(until,t+60000)});
      return { ticket:a.ticket };
    }
    if (action === 'open') {
      const ticket = tickets.get(key), a = ticket?.account;
      tickets.delete(key);
      if (!active(a)) return;
      sessions.delete(a.session);
      if ([...sessions.values()].filter(p=>p.account.code === a.code).length >= CAP) return;
      a.session = randomUUID();
      sessions.set(a.session, {account:a, until:ticket.until, expires:Math.min(ticket.until,t+30000), bay:0, ids:new Map(), inbox:[]});
      return { session:a.session, id:randomUUID(), alias:a.alias, ...(mile && {timedMile:true}) };
    }
    const s = sessions.get(key);
    if (!s) return;
    const a = s.account;
    s.expires = Math.min(s.until,t+30000);
    if (action === 'leave') { sessions.delete(key); return {}; }
    if (action === 'sync') {
      if (!Number.isInteger(body.bay) || !BAYS[body.bay]) return;
      s.bay = body.bay;
      return snapshot(s);
    }
    if (mile && action === 'mile-start') {
      const display = body?.display === true;
      if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).length !== (display ? 1 : 0) ||
          (s.race && t < s.race.due) || t < a.nextStart) return;
      a.nextStart = t+2000;
      s.race = mile.begin(t,display);
      return {run:s.race.run, version:mile.version, tick:0};
    }
    if (mile && action === 'mile-cancel') {
      if (!s.race || body?.run !== s.race.run || Object.keys(body).length !== 1) return;
      s.race = null;
      return {};
    }
    if (mile && action === 'mile-input') {
      if (!s.race || body?.run !== s.race.run) return;
      const race = s.race;
      s.race = null; // Invalid, repeated or stale inputs end this run.
      const result = race.advance(body,t);
      if (!result) return;
      if (result.ms) state.finish(a.id,mile.version,result.tick);
      else s.race = race;
      return result;
    }
    if (action === 'text') {
      const text = body.text;
      if (state.muted(a.id,t) || !PHRASES.includes(text) || sanitise(text).text !== text || mask(text,10) !== text || a.rate.take()) return;
      a.phrases.push({at:t,phrase:PHRASES.indexOf(text)});
      if (a.phrases.length > 5) a.phrases.shift();
      for (const peer of sessions.values()) {
        const b = peer.account;
        if (a === b || a.code !== b.code || blocked(a,b) || !near(s,peer)) continue;
        peer.inbox.push({sender:s,text});
        if (peer.inbox.length > 24) peer.inbox.shift();
      }
      return {};
    }
    const b = [...s.ids].find(([,sid])=>sid === body.sid)?.[0];
    if (!b) return;
    if (action === 'report' && REASONS.includes(body.why)) {
      state.report(a.id,b.id,body.why,t,b.phrases.filter(p=>p.at >= t-300000));
    } else if (action === 'remove' || action === 'block' || (action === 'request' && active(b) && !blocked(a,b))) {
      state.contact(action,a.id,b.id);
    } else return;
    return {};
  }

  function disconnect(account) {
    tickets.delete(account.ticket);
    sessions.delete(account.session);
    account.ticket = account.session = undefined;
  }

  // Trusted provider sign-out, never a player route. Commit the cutoff
  // before invalidating the live ticket, session and any unfinished run.
  function revoke(subject) {
    const account = accounts.get(auth.subject(subject));
    if (!account) return false;
    state.revoke(account.id,now());
    disconnect(account);
    return true;
  }

  // Only the runner holds this function. A case ID never doubles as a credential.
  function review(caseId,decision) {
    const id = state.review(caseId,decision,now());
    if (!id) return false;
    if (decision === 'suspend') {
      const subject = [...accounts.values()].find(a=>a.id === id);
      if (subject) disconnect(subject);
    }
    return true;
  }

  const server = createServer(async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const deny = () => { res.writeHead(403); res.end(); };
    if ('http://'+req.headers.host !== origin) return deny();
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      return res.end(html);
    }
    const key = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_.-]{1,1400})$/)?.[1];
    if (req.headers.origin !== origin || req.method !== 'POST' || req.headers['content-type'] !== 'application/json'
      || !req.url.startsWith('/__club/') || !key) return deny();
    try {
      let data = '', size = 0;
      req.setEncoding('utf8');
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > 512) return deny();
        data += chunk;
      }
      const result = act(req.url.slice('/__club/'.length),key,JSON.parse(data));
      if (!result) return deny();
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify(result));
    } catch { deny(); }
  });
  try { await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve)); }
  catch (e) { state.close(); throw e; }
  const origin = 'http://127.0.0.1:'+server.address().port;
  return {origin, ...(auth ? {revoke} : {provision:fixture=>provision(fixture)}), review,
    get reports() { state.prune(now()); return state.reports(); },
    close:()=>new Promise(resolve=>server.close(()=>{ state.close(); resolve(); }))};
}
