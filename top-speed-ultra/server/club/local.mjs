// Private, loopback-only test fixture. The runner provisions synthetic accounts
// and verified score fixtures directly. No HTTP route can create or alter either.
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
export async function startVerifiedClub(html, { issuer, publicKey, members, now = Date.now }) {
  const auth = admissions(issuer,publicKey);
  return listen(html,now,auth,members);
}

async function listen(html, now, auth, members) {
  const accounts = new Map(), tickets = new Map(), sessions = new Map(), reports = new Map();
  const active = account => account?.allowed13Plus === true && !account.suspended;
  const blocked = (a,b) => a.blocked.has(b) || b.blocked.has(a);
  const near = (a,b) => {
    const p = BAYS[a.bay], q = BAYS[b.bay];
    return Math.hypot(p.x - q.x, p.z - q.z) <= RADIUS;
  };
  function provision({ code, alias, allowed13Plus, verifiedMileMs }, subject) {
    if (!Number.isInteger(alias) || !ALIASES[alias] || typeof code !== 'string' || !/^[A-Z0-9-]{4,32}$/.test(code)) throw Error('Bad fixture');
    const key = subject ?? randomUUID();
    if (accounts.has(key)) throw Error('Duplicate Club member');
    accounts.set(key, { id:subject ?? randomUUID(), code, alias, allowed13Plus, verifiedMileMs,
      requested:new Set(), blocked:new Set(), rate:new RateLimit(now) });
    return key;
  }
  if (auth) {
    for (const {subject,code,alias} of members) {
      provision({code,alias,allowed13Plus:true},auth.subject(subject));
    }
  }
  function snapshot(s) {
    const rows = [], present = [], hidden = [], a = s.account;
    for (const b of accounts.values()) {
      if (a === b || b.code !== a.code) continue;
      if (!active(b) || blocked(a,b)) {
        if (s.ids.has(b)) hidden.push(s.ids.get(b));
        continue;
      }
      const outgoing = a.requested.has(b), incoming = b.requested.has(a);
      const peer = sessions.get(b.session);
      if (!peer && !incoming && !outgoing && !b.verifiedMileMs) continue;
      // Even a reconnecting friend gets a new opaque identifier for each viewer session.
      if (!s.ids.has(b)) s.ids.set(b, randomUUID());
      const sid = s.ids.get(b), alias = b.alias;
      rows.push({ sid, alias, incoming, outgoing, mutual:incoming && outgoing, mileMs:b.verifiedMileMs });
      if (peer) present.push({ sid, alias, bay:peer.bay });
    }
    const lines = [];
    for (const {sender,text} of s.inbox.splice(0)) {
      if (sessions.get(sender.account.session) === sender && near(s,sender) && !blocked(a,sender.account))
        lines.push({ sid:s.ids.get(sender.account), text });
    }
    return { rows, present, hidden, lines };
  }

  function act(action, key, body) {
    const t = now();
    for (const [k,s] of sessions) if (s.expires <= t || !active(s.account)) sessions.delete(k);
    for (const [k,v] of tickets) if (v.expires <= t) tickets.delete(k);
    if (action === 'join') {
      const grant = auth?.read(key,t);
      const a = accounts.get(auth ? grant?.subject : key);
      if (!active(a) || body.code !== a.code || body.venue !== ROOM) return;
      if (auth && !auth.consume(grant,t)) return;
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
      return { session:a.session, id:randomUUID(), alias:a.alias };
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
    if (action === 'text') {
      const text = body.text;
      if (!PHRASES.includes(text) || sanitise(text).text !== text || mask(text,10) !== text || a.rate.take()) return;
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
      const duplicate = [...reports.values()].some(r=>r.status === 'open' &&
        r.by === a.id && r.subject === b.id && r.why === body.why);
      if (!duplicate) reports.set(randomUUID(), { by:a.id, subject:b.id, why:body.why, at:t, status:'open' });
    } else if (action === 'remove' || action === 'block') {
      a.requested.delete(b);
      b.requested.delete(a);
      if (action === 'block') a.blocked.add(b);
    } else if (action === 'request' && active(b) && !blocked(a,b)) {
      a.requested.add(b);
    } else return;
    return {};
  }

  // Runner-only review. The case, never a player's sign-in token, identifies the subject.
  function review(caseId, decision) {
    const r = reports.get(caseId);
    if (!r || r.status !== 'open' || !['dismiss','suspend'].includes(decision)) return false;
    if (decision === 'suspend') {
      const subject = [...accounts.values()].find(a=>a.id === r.subject);
      subject.suspended = true;
      sessions.delete(subject.session);
      tickets.delete(subject.ticket);
    }
    r.status = decision === 'suspend' ? 'suspended' : 'dismissed';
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
      let data = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 512) return deny();
      }
      const result = act(req.url.slice('/__club/'.length),key,JSON.parse(data));
      if (!result) return deny();
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify(result));
    } catch { deny(); }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  return {origin, ...(auth ? {} : {provision:fixture=>provision(fixture)}), reports, review,
    close:()=>new Promise(resolve=>server.close(resolve))};
}
