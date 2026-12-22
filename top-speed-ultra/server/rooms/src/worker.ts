// The room server (PROJECT_OC_MULTIPLAYER.md, slice 1): a Cloudflare Worker in front of one Durable Object per room.
//   POST /join   a signed-in player asks for a ticket: the sign-in, 13+, bans and the invite code are checked here
//   GET  /ws     the WebSocket, opened with that ticket (60 s, once); handed to the room's object
//   GET  /health counts only
// Nothing about a player is logged or stored here: tickets and positions live in memory, and only blocks, reports and
// bans are written (to Supabase, store.ts).
import { Room, type Conn, type VenueData } from './room';
import { readTicket, signTicket, randomId, type Ticket } from './ticket';
import { blocksOf, is13, ownerAccounts, redeem, roomStore, standing, whoIs, type Env } from './store';
import { setBlockWords, mask, blockedWhy } from '../../../src/net/filter';
import { CAP_FRIENDS, CODE_RE, FILTER_FLOOR, HANDLE_RE, SNAPSHOT_HZ, type ByeWhy, type JoinReply, type JoinWhy } from '../../../src/net/roomProtocol';
import VV from '../data/vv.json';
export { DriveObject } from './drive';

const VENUES: Record<string, VenueData> = { vv: VV as VenueData };
const CHARACTERS = /^[a-z0-9-]{2,32}$/;

const origins = (env: Env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
function originOk(env: Env, req: Request) { const o = req.headers.get('Origin'), list = origins(env); return list.includes('*') || (!!o && list.includes(o)); }
function cors(env: Env, req: Request): Record<string, string> {
  const o = req.headers.get('Origin');
  return originOk(env, req) && o ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' } : {};
}
const json = (body: unknown, status: number, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

// join tries per account or address, in this isolate's memory: a brake, not a ledger
const tries = new Map<string, number[]>();
function tooMany(key: string, now: number, max = 6) { const a = (tries.get(key) ?? []).filter((t) => now - t < 60_000); a.push(now); tries.set(key, a); if (tries.size > 5000) tries.clear(); return a.length > max; }

const local = (url:URL) => ['127.0.0.1','localhost','[::1]'].includes(url.hostname);

async function inviteBody(req:Request) {
  const reader=req.body?.getReader();
  if (!reader) throw Error('body');
  const buf=new Uint8Array(512);
  let offset=0;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    if (value.byteLength>buf.length-offset) { await reader.cancel(); throw Error('bytes'); }
    buf.set(value,offset);
    offset+=value.byteLength;
  }
  const obj=JSON.parse(new TextDecoder().decode(buf.subarray(0,offset)));
  if (!obj || typeof obj!=='object' || Array.isArray(obj) || !Object.keys(obj).every(k=>k==='code') ||
      ('code' in obj && (typeof obj.code!=='string' || obj.code.length!==6))) throw Error('shape');
  return obj as {code?:string};
}

async function drive(req:Request, env:Env, url:URL) {
  const origin=req.headers.get('Origin');
  if (!ownerAccounts(env).length) return json({ok:false,reason:'disabled'},403);
  if (!origin || origin==='null' || !origins(env).includes(origin) ||
      (!local(url) && (url.protocol!=='https:' || !origin.startsWith('https://')))) return new Response('origin',{status:403});
  const headers=cors(env,req);
  const fail=(reason:string,status:number)=>json({ok:false,reason},status,headers);
  // This one authority is deliberately bounded to the two private owner
  // accounts. An arbitrary code cannot create a new object or a public room.
  const obj=env.DRIVE.get(env.DRIVE.idFromName('owner-invites-v1'));
  if (url.pathname==='/drive/join') {
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (req.method!=='POST') return fail('method',405);
    if (tooMany('owner-trial',Date.now(),24)) return fail('rate',429);
    const token=/^Bearer ([^ ]+)$/i.exec(req.headers.get('Authorization')||'')?.[1];
    if (!token) return fail('signin',401);
    let code:string|undefined;
    try { ({code}=await inviteBody(req)); } catch { return fail('packet',400); }
    try {
      const uid=await whoIs(env,token);
      if (!uid) return fail('signin',401);
      if (!ownerAccounts(env).includes(uid)) return fail('policy',403);
      const target=new URL('https://drive/ticket');
      if (code!==undefined) target.searchParams.set('code',code);
      const r=await obj.fetch(new Request(target,{method:'POST',headers:{'x-account':uid}}));
      const body=await r.json() as {ticket?:string;reason?:string};
      if (!r.ok || !body.ticket) return fail(body.reason ?? 'server',r.status);
      const ws=(url.protocol==='https:'?'wss://':'ws://')+url.host+'/drive/ws';
      return json({ok:true,ticket:body.ticket,ws},200,headers);
    } catch { return fail('server',502); }
  }
  if (url.pathname!=='/drive/ws') return fail('unknown',404);
  const ticket=url.searchParams.get('t') || '';
  if (req.method!=='GET' || req.headers.get('Upgrade')!=='websocket') return fail('upgrade',426);
  if (!/^[0-9a-f]{48}$/.test(ticket)) return fail('ticket',401);
  return obj.fetch(new Request('https://drive/socket?t='+ticket,{headers:{Upgrade:'websocket'}}));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true, venues: Object.keys(VENUES) }, 200);
    if (url.pathname.startsWith('/drive/')) return drive(req,env,url);
    // The earlier bar prototype is only a local fixture. No handle or
    // chat endpoint on the owner-only driving test server.
    if (!local(url)) return json({ok:false,why:'server'},403);
    if (url.pathname === '/join') {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, req) });
      if (req.method !== 'POST') return json({ ok: false, why: 'server' }, 405);
      const refuse = (why: JoinWhy, status: number) => json({ ok: false, why } satisfies JoinReply, status, cors(env, req));
      if (!originOk(env, req)) return refuse('server', 403);
      const now = Date.now();
      const perMin = Number(env.JOIN_PER_MIN) || 6;                 // joins a minute per account (four times that per address)
      if (tooMany('ip:' + (req.headers.get('CF-Connecting-IP') ?? '?'), now, perMin * 4)) return refuse('rate', 429);
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      let b: { venue?: string; code?: string; handle?: string; ch?: string } = {};
      try { b = (await req.json()) as typeof b; } catch { return refuse('server', 400); }
      const venue = String(b.venue ?? ''), code = String(b.code ?? '').trim().toUpperCase();
      if (!VENUES[venue]) return refuse('server', 400);
      try {
        const uid = token ? await whoIs(env, token) : null;
        if (!uid) return refuse('signin', 401);
        if (tooMany('u:' + uid, now, perMin)) return refuse('rate', 429);
        if (!(await is13(env, uid))) return refuse('age', 403);
        const st = await standing(env, uid, now);
        if (st.banned) return refuse('banned', 403);
        // slice 1: friends rooms only, so a code is always needed
        if (!CODE_RE.test(code) || !(await redeem(env, code, uid))) return refuse('code', 403);
        let handle = String(b.handle ?? '').trim();
        if (!HANDLE_RE.test(handle) || blockedWhy(handle) || mask(handle, FILTER_FLOOR) !== handle) handle = 'Player' + (parseInt(randomId(2), 16) % 9000 + 1000);
        const ch = CHARACTERS.test(String(b.ch ?? '')) ? String(b.ch) : 'marcus-bell';
        const t: Ticket = { uid, sid: randomId(8), handle, ch, room: `venue:${venue}:${code}`, muted: st.muted, exp: now + (Number(env.TICKET_TTL_S) || 60) * 1000, n: randomId(8) };
        const ws = `${url.protocol === 'https:' ? 'wss' : 'ws'}://${url.host}/ws`;
        return json({ ok: true, ticket: await signTicket(env.TICKET_SECRET, t), ws } satisfies JoinReply, 200, cors(env, req));
      } catch { return refuse('server', 502); }
    }
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
      if (!originOk(env, req)) return new Response('origin', { status: 403 });
      const t = await readTicket(env.TICKET_SECRET, url.searchParams.get('t') ?? '', Date.now());
      if (!t) return new Response('ticket', { status: 401 });
      let blocks = '[]';
      try { blocks = JSON.stringify(await blocksOf(env, t.uid)); } catch { return new Response('server', { status: 502 }); }
      const h = new Headers(req.headers); h.set('x-ticket', JSON.stringify(t)); h.set('x-blocks', encodeURIComponent(blocks));
      return env.ROOM.get(env.ROOM.idFromName(t.room)).fetch(new Request('https://room/ws', { headers: h }));
    }
    return new Response('not found', { status: 404 });
  },
};

/** one room: Vega & Vinnie's for one invite code. It lives while someone is in it and keeps nothing afterwards */
export class RoomObject {
  private room: Room | null = null;
  private used = new Map<string, number>();     // ticket nonces already spent -> their expiry
  private timer: ReturnType<typeof setInterval> | null = null;
  private ready: Promise<void>;
  constructor(_state: DurableObjectState, private env: Env) {
    // the hate-term list: the Worker's storage, or (local tests) a variable. Empty until the owner uploads one
    this.ready = (async () => {
      const fromKv = env.MOD ? await env.MOD.get('hate-list').catch(() => null) : null;
      const words = (fromKv ?? env.HATE_WORDS ?? '').split(/[\n,]/).map((w) => w.trim()).filter(Boolean);
      if (words.length) setBlockWords(words);
    })();
  }
  async fetch(req: Request): Promise<Response> {
    await this.ready;
    if (new URL(req.url).pathname === '/stats') return json({ size: this.room?.size ?? 0, stats: this.room?.stats ?? null }, 200);
    const t = JSON.parse(req.headers.get('x-ticket') ?? 'null') as Ticket | null;
    if (!t) return new Response('ticket', { status: 401 });
    const now = Date.now();
    for (const [n, exp] of this.used) if (exp < now) this.used.delete(n);
    if (this.used.has(t.n)) return new Response('ticket used', { status: 401 });
    this.used.set(t.n, t.exp);
    const venue = VENUES[t.room.split(':')[1]];
    if (!venue) return new Response('room', { status: 404 });
    if (!this.room) this.room = new Room(t.room, Number(this.env.FRIENDS_CAP) || CAP_FRIENDS, venue, () => Date.now(), roomStore(this.env, () => Date.now()));
    const pair = new WebSocketPair(), [client, server] = [pair[0], pair[1]];
    server.accept();
    const room = this.room;
    const conn: Conn = { send: (s) => server.send(s), close: (why: ByeWhy) => { try { server.close(4000, why); } catch { /* closed */ } } };
    const blocks = JSON.parse(decodeURIComponent(req.headers.get('x-blocks') ?? '%5B%5D'));
    if (room.join(conn, { uid: t.uid, sid: t.sid, handle: t.handle, ch: t.ch, muted: t.muted }, blocks)) {
      server.addEventListener('message', (e) => { if (typeof e.data === 'string') room.message(t.sid, e.data); });
      const gone = () => { room.leave(t.sid); this.idle(); };
      server.addEventListener('close', gone); server.addEventListener('error', gone);
      if (!this.timer) this.timer = setInterval(() => { room.tick(); this.idle(); }, 1000 / SNAPSHOT_HZ);
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  /** nobody left: stop the clock, so an empty room costs nothing */
  private idle() { if (this.room && this.room.size === 0 && this.timer) { clearInterval(this.timer); this.timer = null; } }
}
