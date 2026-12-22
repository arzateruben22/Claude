// The way into Free Drive's rooms. Everything about the person is checked here, before anything about rooms: the page's
// origin, the sign-in, the access step, the age and social policy, bans. Then the directory gives out a seat, and only
// then does the room's own object see a socket.
//   POST /drive/join          {} hosts a room, {"code":"BCD246"} joins one -> a one-minute, one-time ticket
//   GET  /drive/ws?t=ticket   the socket; policy and standing are read again
//   GET  /drive/counts        the owner's page (counts-page.ts); /drive/counts.json its numbers, with the key
import type { Refusal } from '../../drive/directory';
import { access, killed, mayDrive } from './access';
import { countsPage } from './counts-page';
import { ask } from './directory';
import type { Entry } from './drive';
import { blocksOf, whoIs, type Env } from './store';
import { cors, json, local, origins, Brake } from './http';

// A join is a request and a socket. Each has its own brake, so thirty people behind one address can all get in.
const perAddress=new Brake(30), socketsPerAddress=new Brake(30), perAccount=new Brake(10), keyTries=new Brake(10);
const STATUS:Partial<Record<Refusal|'disabled',number>>={rate:429,busy:503,'online-full':503};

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

const room=(env:Env,code:string)=>env.DRIVE.get(env.DRIVE.idFromName('room:'+code));
type Reserved={ok:true;ticket:string}|{ok:false;reason:Refusal|'disabled';code?:string};

export async function drive(req:Request, env:Env, url:URL):Promise<Response> {
  if (url.pathname==='/drive/counts' || url.pathname==='/drive/counts.json') return counts(req,env,url);
  const origin=req.headers.get('Origin');
  if (access(env)==='off') return json({ok:false,reason:'disabled'},403);
  if (!origin || origin==='null' || !origins(env).includes(origin) ||
      (!local(url) && (url.protocol!=='https:' || !origin.startsWith('https://')))) return new Response('origin',{status:403});
  const headers=cors(env,req);
  const fail=(reason:string,status:number)=>json({ok:false,reason},status,headers);
  if (url.pathname==='/drive/join') {
    if (req.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (req.method!=='POST') return fail('method',405);
    // Cheapest first: a flood is turned away before it costs a question to the account service.
    const address=req.headers.get('CF-Connecting-IP') ?? '?';
    if (perAddress.over(address)) return fail('rate',429);
    if (env.JOIN_LIMIT && !(await env.JOIN_LIMIT.limit({key:address})).success) return fail('rate',429);
    const token=/^Bearer ([^ ]+)$/i.exec(req.headers.get('Authorization')||'')?.[1];
    if (!token) return fail('signin',401);
    let code:string|undefined;
    try { ({code}=await inviteBody(req)); } catch { return fail('packet',400); }
    try {
      const uid=await whoIs(env,token);
      if (!uid) return fail('signin',401);
      if (perAccount.over(uid)) return fail('rate',429);
      if (await killed(env)) return fail('disabled',403);
      const {reason}=await mayDrive(env,uid);
      if (reason) return fail(reason,403);
      let seat=await ask<Reserved>(env,'reserve',{uid,code});
      if (seat && !seat.ok && seat.reason==='elsewhere' && seat.code) {
        // One seat per account. A seat nobody is driving any more (a closed app) is given up for the new one.
        const old=JSON.stringify({uid,code:seat.code});
        const left=await room(env,seat.code).fetch('https://room/give-up',{method:'POST',body:old,signal:AbortSignal.timeout(5000)})
          .then(r=>r.json() as Promise<{ok:boolean}>).catch(()=>null);
        if (left && !left.ok) return fail('joined',403);
        // That room is out. Asleep, nobody was driving in it, and the directory can settle it alone. Otherwise wait for its lease.
        if (!left && !(await ask<{ok:boolean}>(env,'abandon',{uid,code:seat.code}))?.ok) throw Error('room');
        seat=await ask<Reserved>(env,'reserve',{uid,code,again:true});
      }
      if (!seat) return fail('server',502);
      if (!seat.ok) return fail(seat.reason==='elsewhere'?'joined':seat.reason,STATUS[seat.reason] ?? 403);
      const ws=(url.protocol==='https:'?'wss://':'ws://')+url.host+'/drive/ws';
      return json({ok:true,ticket:seat.ticket,ws},200,headers);
    } catch { await ask(env,'failed'); return fail('server',502); }
  }
  if (url.pathname!=='/drive/ws') return fail('unknown',404);
  const ticket=url.searchParams.get('t') || '';
  if (req.method!=='GET' || req.headers.get('Upgrade')!=='websocket') return fail('upgrade',426);
  if (!/^[0-9a-f]{48}$/.test(ticket)) return fail('ticket',401);
  if (socketsPerAddress.over(req.headers.get('CF-Connecting-IP') ?? '?')) return fail('rate',429);
  const seat=await ask<{uid:string|null;code:string;owner:string}>(env,'claim',{ticket});
  if (!seat) return fail('server',502);
  if (!seat.uid) return fail('ticket',401);
  const {uid,code,owner}=seat;
  try {
    const [{principal,reason},blocks,off]=await Promise.all([mayDrive(env,uid),blocksOf(env,uid),killed(env)]);
    if (!principal || off) { await ask(env,'release',{uid,code}); return fail(off?'disabled':reason!,403); }
    const entry:Entry={code,owner,principal,blocks:blocks.map(b=>b.blocker===uid?b.blocked:b.blocker)};
    const answer=await room(env,code).fetch(new Request('https://room/socket',
      {headers:{Upgrade:'websocket','x-entry':encodeURIComponent(JSON.stringify(entry))}}));
    if (answer.status!==101) await ask(env,'release',{uid,code});
    return answer;
  } catch {
    await ask(env,'release',{uid,code}); await ask(env,'failed');
    return fail('server',502);
  }
}

/** the owner's counts. With no key set there is no page; with one, ten tries a minute from one address */
async function counts(req:Request, env:Env, url:URL) {
  const key=env.ONLINE_COUNTS_KEY ?? '';
  if (key.length<24 || req.method!=='GET') return json({ok:false},404);
  if (url.pathname==='/drive/counts') return countsPage();
  const given=/^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1] ?? '';
  const address=req.headers.get('CF-Connecting-IP') ?? '?';
  if (keyTries.at(address)>=10) return json({ok:false,reason:'rate'},429);
  const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  const [a,b]=await Promise.all([digest(given),digest(key)]);
  let diff=0;
  for (let i=0;i<a.length;i++) diff|=a[i]^b[i];
  if (diff) { keyTries.over(address); return json({ok:false,reason:'key'},401); }
  const c=await ask(env,'counts');
  return c ? json(c,200) : json({ok:false,reason:'server'},502);
}
