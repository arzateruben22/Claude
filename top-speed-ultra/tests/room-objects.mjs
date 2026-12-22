// The room Worker and its objects in this process: the real request handlers, directory and rooms, with stand-ins for
// Cloudflare's runtime (objects by name, storage, alarms, sockets, KV, the rate limiter) and Supabase's HTTP API. Virtual
// time: run(ms) moves the clock, the timers and the alarms together. No account, no port, no network.
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { build } from 'esbuild';
import { packAtlas } from '../server/rooms/src/atlas.ts';

// A straight kilometre, 10 m across, starting at 0,0,0 toward +z.
export const testRoad={version:1,strips:[[5,5,...Array.from({length:101},(_,i)=>[0,0,i*1000]).flat()]]};
/** the Worker as one module, with this road map in it. The load run (online-load.mjs) passes the game's own */
export async function workerCode(map) {
  const {outputFiles}=await build({
    entryPoints:['server/rooms/src/worker.ts'], format:'esm', platform:'browser', bundle:true, write:false,
    plugins:[{name:'map',setup(b){
      b.onResolve({filter:/\/roads\.ocmap$/},()=>({path:'road',namespace:'fixture'}));
      b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',
        contents:'export default Uint8Array.from(atob("'+Buffer.from(packAtlas(map)).toString('base64')+'"),c=>c.charCodeAt(0)).buffer;'}));
    }}],
  });
  return 'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64');
}
const straight=await workerCode(testRoad);
export const origin='https://owner.invalid', api='https://rooms.invalid';
export const account=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
export const frame=(i,change={})=>({seq:i,t:i*100,x:0,y:0,z:4*i,h:0,travel:0,lift:0,v:40,car:'rossini-gt',paint:1,plate:'OC1234',character:'marcus-bell',...change});
export const settle=async()=>{ for(let i=0;i<12;i++) await tick(); };

export class Socket extends EventTarget {
  sent=[]; closed=null;
  accept(){}
  send(s){ if(this.closed!==null) throw Error('closed'); this.sent.push(JSON.parse(s)); }
  close(_code,why){ if(this.closed===null) this.closed=why; }
  async issue(m){
    this.dispatchEvent(new MessageEvent('message',{data:typeof m==='string'?m:JSON.stringify(m)}));
    await settle();
  }
  // The phone went away: a dead line, or the app was closed.
  async hangUp(){ this.closed??='gone'; this.dispatchEvent(new Event('close')); await settle(); }
  last(type){ return this.sent.findLast(msg=>msg.type===type); }
}

let epoch=0;
export async function online(t,{env:settings={},failWrites=false,code=straight,Line=Socket}={}) {
  // A fresh copy of the Worker for each test: its brakes live in the module.
  const {default:worker,DriveObject,DirectoryObject}=await import(code+'#'+(++epoch));
  t.mock.timers.enable({apis:['Date','setInterval'],now:Date.UTC(2026,11,21,20)+epoch*1e6});   // noon in Anaheim
  const Original=globalThis.Response;
  globalThis.Response=class extends Original {
    constructor(body,opts){
      if(opts?.status===101) return {status:101,webSocket:opts.webSocket};
      super(body,opts);
    }
  };
  globalThis.WebSocketPair=class {constructor(){this[0]=this[1]=new Line();}};
  const db={policy:new Map(),bans:[],blocks:[],reports:[],testers:new Set(),mails:[],slow:null,down:false,calls:0};
  let killed=false;
  const env={
    ALLOWED_ORIGINS:origin,ONLINE_ACCESS:'owner',DRIVE_OWNER_ACCOUNTS:account(0)+','+account(1),
    SUPABASE_URL:'https://accounts.invalid',SUPABASE_SERVICE_KEY:'service',MOD:{get:async()=>killed?'1':null},...settings,
  };

  // Cloudflare's side of a Durable Object: one instance per name, storage that outlives it, one alarm.
  function namespace(Class,kind) {
    const objects=new Map();
    const spot=name=>{ if(!objects.has(name)) objects.set(name,{name,disk:new Map(),alarm:null,starts:0,calls:0,writes:0}); return objects.get(name); };
    async function wake(o) {
      if(o.live) return o.live;
      o.starts++;
      const storage={
        get:async k=>structuredClone(o.disk.get(k)), list:async()=>new Map(structuredClone([...o.disk])),
        put:async(k,v)=>{ for(const [key,value] of typeof k==='string'?[[k,v]]:Object.entries(k)) { o.disk.set(key,structuredClone(value)); o.writes++; } },
        delete:async k=>{ for(const key of [k].flat()) o.disk.delete(key); },
        deleteAll:async()=>o.disk.clear(), setAlarm:async at=>{o.alarm=at;}, deleteAlarm:async()=>{o.alarm=null;},
      };
      let ready;
      const made=new Class({storage,blockConcurrencyWhile:fn=>ready=fn()},env);
      o.live=made; o.ready=ready;
      await ready;
      return made;
    }
    return {
      kind, objects, wake,
      idFromName:n=>n,
      get:name=>({fetch:async(input,init)=>{
        const o=spot(name); o.calls++;
        if(o.broken) throw Error('object unavailable');
        const it=await wake(o); await o.ready;
        return it.fetch(input instanceof Request?input:new Request(input,init));
      }}),
      /** the object's machine goes away: its memory and its timers with it, its sockets cut, its storage kept */
      crash(name) {
        const o=objects.get(name), it=o.live;
        if(!it) return;
        clearInterval(it.timer);
        for(const s of it.seats?.values()??[]) s.socket.closed='crash';
        o.live=undefined;
      },
    };
  }
  env.DRIVE=namespace(DriveObject,'room');
  env.DIRECTORY=namespace(DirectoryObject,'directory');

  t.mock.method(globalThis,'fetch',async(input,init={})=>{
    const u=new URL(input), data=init.body?JSON.parse(init.body):null;
    if(env.RESEND_API_KEY && u.href==='https://api.resend.com/emails') { db.mails.push(data); return Response.json({}); }
    assert.equal(u.origin,env.SUPABASE_URL,'only the account service may be called');
    db.calls++;
    await db.slow?.();
    if(db.down) return new Response(null,{status:503});
    if(u.pathname==='/auth/v1/user') {
      const i=/^Bearer player-(\d+)$/.exec(init.headers.Authorization)?.[1];
      return i===undefined?new Response(null,{status:401}):Response.json({id:account(i)});
    }
    assert.equal(init.headers.Authorization,'Bearer service');
    if(failWrites && data) return new Response(null,{status:503});
    const asked=u.searchParams.get('user_id')?.match(/[0-9a-f-]{36}/g)??[];
    switch(u.pathname) {
      case '/rest/v1/ultra_policy': return Response.json(asked.filter(id=>db.policy.get(id)!==null).map(id=>({user_id:id,age_band:13,disabled:[],...db.policy.get(id)})));
      case '/rest/v1/room_testers': return Response.json(asked.filter(id=>db.testers.has(id)).map(id=>({user_id:id})));
      case '/rest/v1/room_bans': return Response.json(db.bans.filter(b=>asked.includes(b.user_id)&&(!u.searchParams.has('kind')||b.kind===u.searchParams.get('kind').slice(3))));
      case '/rest/v1/room_blocks': {
        if(data) { const row={id:crypto.randomUUID(),...data}; db.blocks.push(row); return Response.json([row]); }
        const who=u.searchParams.get('or').match(/[0-9a-f-]{36}/g);
        return Response.json(db.blocks.filter(b=>who.includes(b.blocker)||who.includes(b.blocked)));
      }
      case '/rest/v1/room_reports': {
        if(data) { db.reports.push({...data,created_at:new Date().toISOString()}); return Response.json([]); }
        const is=k=>u.searchParams.get(k)?.replace(/^(eq|gte)\./,''), since=Date.parse(is('created_at'));
        return Response.json(db.reports.filter(r=>(!is('target')||r.target===is('target'))&&(!is('reporter')||r.reporter===is('reporter'))&&Date.parse(r.created_at)>=since));
      }
      default: throw Error('Unexpected route '+u.pathname);
    }
  });
  t.after(()=>{
    for(const ns of [env.DRIVE,env.DIRECTORY]) for(const name of ns.objects.keys()) ns.crash(name);
    globalThis.Response=Original;
    delete globalThis.WebSocketPair;
  });

  const f={
    env,db,settle,
    kill:(on=true)=>{killed=on;},
    get directory(){ return env.DIRECTORY.objects.get('drive-directory-v1'); },
    room:code=>env.DRIVE.objects.get('room:'+code),
    call:(path,init)=>worker.fetch(new Request(api+path,init),env),
    request:(i,body={},headers={})=>worker.fetch(new Request(api+'/drive/join',{method:'POST',
      headers:{Origin:origin,Authorization:'Bearer player-'+i,'CF-Connecting-IP':'10.0.'+(i>>8)+'.'+(i&255),'x-account':account(0),...headers},body:JSON.stringify(body)}),env),
    async refusal(i,code){ const r=await f.request(i,{code}); return [r.status,(await r.json()).reason]; },
    async ticket(i,code){
      const r=await f.request(i,{code}), data=await r.json();
      assert.equal(r.status,200,JSON.stringify(data));
      assert.equal(data.ws,'wss://rooms.invalid/drive/ws');
      assert.deepEqual(Object.keys(data).sort(),['ok','ticket','ws']);
      return data.ticket;
    },
    connect:(nonce,i=0,headers={})=>worker.fetch(new Request(api+'/drive/ws?t='+nonce,{headers:{Origin:origin,Upgrade:'websocket','CF-Connecting-IP':'10.1.'+(i>>8)+'.'+(i&255),...headers}}),env),
    async join(i,code){
      const r=await f.connect(await f.ticket(i,code),i);
      assert.equal(r.status,101);
      await settle();
      r.webSocket.me=r.webSocket.last('joined');
      return r.webSocket;
    },
    /** time passes, alarms ring. `each` runs every second: a driver has to keep talking to stay */
    async run(ms,each) {
      for(let left=ms;left>0;left-=1000) {
        t.mock.timers.tick(Math.min(1000,left));
        await settle();
        await f.alarms();
        await each?.();
      }
    },
    async alarms() {
      for(const ns of [env.DRIVE,env.DIRECTORY]) for(const o of ns.objects.values()) if(o.alarm!==null && o.alarm<=Date.now()) {
        o.alarm=null;
        await (await ns.wake(o)).alarm();
        await settle();
      }
    },
    async counts(){
      const r=await worker.fetch(new Request(api+'/drive/counts.json',{headers:{Authorization:'Bearer '+env.ONLINE_COUNTS_KEY}}),env);
      assert.equal(r.status,200);
      return r.json();
    },
  };
  return f;
}
/** cars that keep moving: a pose a second each, 12 m on and 12 m back */
export function drivers(sockets) {
  const seq=new Map(sockets.map(s=>[s,0]));
  return async()=>{
    for(const s of sockets) if(s.closed===null) {
      const n=seq.get(s)+1; seq.set(s,n);
      await s.issue({type:'state',packet:frame(n,{t:n*1000,z:n%2?12:0,v:n%2?20:-20})});
    }
  };
}
