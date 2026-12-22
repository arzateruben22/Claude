// CPU-only. Exercise the Worker and Durable Object with in-process substitutes
// for Cloudflare's upgrade response and the Supabase HTTP API. No account,
// listening server, service or browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { build } from 'esbuild';
import { packAtlas, readAtlas } from '../server/rooms/src/atlas.ts';

const testRoad={version:1,strips:[[5,5,...Array.from({length:101},(_,i)=>[0,0,i*1000]).flat()]]};
const packed=packAtlas(testRoad);
test('Worker road codec preserves centimetres and checks both truncation and overflow',()=>{
  assert.deepEqual(readAtlas(packed),testRoad);
  assert.throws(()=>readAtlas(packed.slice(0,-1)),/Truncated/);
  assert.throws(()=>packAtlas({version:1,strips:[[5,5,0,0,0,0,0,32768]]}),/packed range/);
});
const {outputFiles}=await build({
  entryPoints:['server/rooms/src/worker.ts'], format:'esm', platform:'browser', bundle:true, write:false,
  plugins:[{name:'straight',setup(b){
    b.onResolve({filter:/\/roads\.ocmap$/},()=>({path:'road',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',
      contents:'export default new Uint8Array('+JSON.stringify([...new Uint8Array(packed)])+').buffer;'}));
  }}],
});
const {default:worker,DriveObject}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const origin='https://owner.invalid', api='https://rooms.invalid', accounts=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
const credentials=accounts.map(()=>crypto.randomUUID());
const frame=(i)=>({seq:i,t:i*100,x:0,y:0,z:4*i,h:0,travel:0,lift:0,v:40,car:'rossini-gt',paint:1,plate:'OC1234',character:'marcus-bell'});

let epoch=0;
function fixture(t, failWrites=false) {
  class Socket extends EventTarget {
    sent=[]; closed=null;
    accept(){}
    send(s){this.sent.push(JSON.parse(s));}
    close(_code,why){this.closed=why;}
    async issue(m){
      this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}));
      await tick();
    }
    last(type){return this.sent.findLast(msg=>msg.type===type);}
  }
  const Original=globalThis.Response;
  let now=++epoch*1000000;
  t.mock.method(Date,'now',()=>now);
  globalThis.Response=class extends Original {
    constructor(body,opts){
      if(opts?.status===101) return {status:101,webSocket:opts.webSocket};
      super(body,opts);
    }
  };
  globalThis.WebSocketPair=class {constructor(){this[0]=this[1]=new Socket();}};
  const blocks=[],reports=[], disabled=[], bans=[];
  let age=13,kill=false;
  const env={
    ALLOWED_ORIGINS:origin,DRIVE_TEST:'owner-only',DRIVE_OWNER_ACCOUNTS:accounts.slice(0,2).join(','),
    SUPABASE_URL:'https://accounts.invalid',SUPABASE_SERVICE_KEY:crypto.randomUUID(),MOD:{get:async()=>kill?'1':null},
    DRIVE:{idFromName:n=>n,get:n=>{assert.equal(n,'owner-invites-v1');return obj;}},
  };
  const obj=new DriveObject({},env);
  t.after(async()=>{
    env.DRIVE_TEST='off';
    await obj.fetch(new Request('https://drive/ticket'));
    globalThis.Response=Original;
    delete globalThis.WebSocketPair;
  });
  t.mock.method(globalThis,'fetch',async(input,init)=>{
    const u=new URL(input), data=init.body?JSON.parse(init.body):null;
    assert.equal(u.origin,env.SUPABASE_URL);
    if(u.pathname==='/auth/v1/user'){
      const index=credentials.indexOf(init.headers.Authorization.split(' ')[1]);
      return index<0?new Response(null,{status:401}):Response.json({id:accounts[index]});
    }
    assert.equal(init.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_KEY);
    if (failWrites && data) return new Response(null,{status:503});
    switch(u.pathname) {
      case '/rest/v1/ultra_policy':return Response.json([{age_band:age,disabled}]);
      case '/rest/v1/room_bans':return Response.json(bans);
      case '/rest/v1/room_blocks':
        if(data) blocks.push({id:crypto.randomUUID(),...data});
        return Response.json(blocks);
      case '/rest/v1/room_reports':
        if(data)reports.push(data);
        return Response.json(reports);
      default:throw Error('Unexpected route '+u.pathname);
    }
  });
  const request=(idx,body={},from=origin)=>worker.fetch(new Request(api+'/drive/join',{method:'POST',
    headers:{Origin:from,Authorization:'Bearer '+credentials[idx],'x-account':accounts[0]},body:JSON.stringify(body)}),env);
  const ticket=async (idx,code)=>{
    const r=await request(idx,{code});
    assert.equal(r.status,200);
    const data=await r.json();
    assert.equal(data.ws,'wss://rooms.invalid/drive/ws');
    assert.deepEqual(Object.keys(data).sort(),['ok','ticket','ws']);
    return data.ticket;
  };
  const connect=nonce=>worker.fetch(new Request(api+'/drive/ws?t='+nonce,{headers:{Origin:origin,Upgrade:'websocket'}}),env);
  const join=async(idx,code)=>{
    const r=await connect(await ticket(idx,code));
    assert.equal(r.status,101);
    return r.webSocket;
  };
  return {env,blocks,reports,disabled,bans,request,ticket,connect,join,age:n=>age=n,kill:()=>kill=true,advance:n=>now+=n};
}

test('Drive Worker defaults off, requires origin, signed-in allowlisted accounts and authoritative social policy',async t=>{
  const f=fixture(t);
  f.env.DRIVE_TEST='off';
  assert.equal((await f.request(0)).status,403);
  f.env.DRIVE_TEST='owner-only';
  f.env.ULTRA_OFF='cases, social';
  assert.equal((await f.request(0)).status,403);
  f.env.ULTRA_OFF='';
  assert.equal((await f.request(0,{},'https://wrong.invalid')).status,403);
  assert.equal((await f.request(4)).status,401);
  assert.equal((await f.request(2)).status,403);
  assert.equal((await f.request(0,{age:18,social:true})).status,400);
  assert.equal((await f.request(0,{code:'A'.repeat(513)})).status,400);
  f.age(1);
  assert.equal((await f.request(0)).status,403);
  f.age(13); f.disabled.push('social');
  assert.equal((await f.request(0)).status,403);
  f.disabled.length=0; f.bans.push({kind:'ban',until:null});
  assert.equal((await f.request(0)).status,403);
  f.bans.length=0;
  const nonce=await f.ticket(0);
  f.age(1);
  assert.equal((await f.connect(nonce)).status,403);
  f.age(13);
  assert.equal((await f.connect(nonce)).status,401);
  f.env.DRIVE_OWNER_ACCOUNTS=accounts.join(',');
  assert.equal((await f.request(0)).status,403);
});

test('Drive Worker enforces ticket lifetime and counts denied requests',async t=>{
  const f=fixture(t);
  const nonce=await f.ticket(0);
  f.advance(60000);
  assert.equal((await f.connect(nonce)).status,401);
  for(let n=0;n<5;n++)assert.equal((await f.request(0,{code:'!!!!!!'})).status,403);
  assert.equal((await f.request(0)).status,429);
});

test('failed moderation writes identify the action, hide the blocked driver for this room and keep the drive running',async t=>{
  const f=fixture(t,true), host=await f.join(0), a=host.last('joined');
  const guest=await f.join(1,a.code), b=guest.last('joined');
  for (const action of ['report','block']) {
    await host.issue({type:action,id:b.id,...(action==='report'?{why:'other'}:{})});
    assert.deepEqual(host.last('error'),{type:'error',ok:false,reason:'storage',action});
  }
  assert.equal(host.last('ok'),undefined);
  assert.equal(host.last('left').id,b.id);
  assert.equal(guest.last('left').id,a.id);
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(host.last('state'),undefined);
  assert.equal(host.closed,null);
  assert.deepEqual(f.blocks,[]);
  assert.deepEqual(f.reports,[]);
});

test('Socket reports, removes, blocks both ways, hides accounts, and stops on the kill switch',async t=>{
  const f=fixture(t), nonce=await f.ticket(0);
  const host=(await f.connect(nonce)).webSocket, a=host.last('joined');
  assert.equal((await f.connect(nonce)).status,401);
  assert.equal(a.label,'Driver 1');
  const guest=await f.join(1,a.code),b=guest.last('joined');
  assert.equal(b.label,'Driver 2');
  assert.equal(guest.last('peers').peers[0].id,a.id);
  await guest.issue({type:'ping',sent:101});
  assert.equal(guest.last('pong').sent,101);
  await guest.issue({type:'remove',id:a.id});
  assert.equal(guest.last('error').reason,'host');
  await host.issue({type:'state',packet:frame(0)});
  assert.equal(guest.last('state').packet.label,'Driver 1');
  f.advance(100);
  await host.issue({type:'state',packet:{...frame(1),z:200}});
  assert.equal(host.last('error').correction.z,0);
  f.advance(100);
  await host.issue({type:'state',packet:frame(2)});
  assert.equal(guest.last('state').packet.z,8);
  await guest.issue({type:'report',id:a.id,why:'abuse'});
  assert.equal(f.reports.length,1);
  assert.equal(f.reports[0].target,accounts[0]);
  assert.deepEqual(f.reports[0].lines,[]);
  await host.issue({type:'block',id:b.id});
  assert.equal(f.blocks[0].blocked,accounts[1]);
  assert.equal(host.last('left').id,b.id);
  assert.equal(guest.last('left').id,a.id);
  f.advance(100);
  await host.issue({type:'state',packet:frame(3)});
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(guest.last('state').packet.z,8);
  assert.equal(host.last('state'),undefined);
  for(const id of accounts) assert.ok(!JSON.stringify([host.sent,guest.sent]).includes(id));
  await host.issue({type:'remove',id:b.id});
  assert.equal(guest.closed,'removed');
  for(let i=4;i<20;i++) {
    f.advance(1000);
    await host.issue({type:'state',packet:frame(i)});
  }
  assert.equal(host.closed,null);
  const denied=await f.join(1,a.code);
  assert.equal(denied.last('error').reason,'code');
  f.kill();
  assert.equal((await f.request(0)).status,403);
  assert.equal(host.closed,'disabled');
});

test('A pre-existing account block protects a returning host, including after a four minute app switch',async t=>{
  const f=fixture(t), host=await f.join(0), a=host.last('joined');
  host.dispatchEvent(new Event('close'));
  f.advance(240000);
  f.blocks.push({id:crypto.randomUUID(),blocker:accounts[1],blocked:accounts[0],blocked_handle:'Driver 1'});
  const guest=await f.join(1,a.code), back=await f.join(0,a.code);
  assert.notEqual(back.last('joined').id,a.id);
  assert.equal(back.last('joined').label,a.label);
  assert.deepEqual(guest.last('peers').peers,[]);
  assert.deepEqual(back.last('peers').peers,[]);
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(back.last('state'),undefined);
  await guest.issue({type:'state',packet:{...frame(1),plate:'🔹'.repeat(100)}});
  assert.equal(guest.closed,'size');
});
