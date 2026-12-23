// The rooms in Cloudflare's own runtime on this machine (workerd, through `wrangler dev`): real processes, sockets,
// storage and the game's whole road map. Not in the test group: it needs `npm ci` in server/rooms. No account is used.
//   node tests/online-workerd.mjs [players=16] [seconds=18] [poses a second=10]
// It stands in for Supabase on a local port, drives the players along CA-91, kills the runtime in mid-drive and starts
// it again, and prints what was measured (messages, awake time, relay delay) for the cost table.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { bakeRoads, testRun } from '../server/drive/bake-roads.mjs';

const [players=16,seconds=18,rate=10]=process.argv.slice(2).map(Number);
const rooms=resolve('server/rooms'), wrangler=join(rooms,'node_modules/.bin/wrangler');
assert(seconds>0 && seconds<=18,'the test stretch of CA-91 is 18 seconds long');
assert(existsSync(wrangler),'run `npm ci` in server/rooms first');
const port=8791, api='http://127.0.0.1:'+port, origin='http://127.0.0.1:5173', key='local-counts-key-for-one-test';
const dir=mkdtempSync(join(process.env.ONLINE_TMP||tmpdir(),'workerd-'));
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');

const accounts=createServer((req,res)=>{
  const u=new URL(req.url,'http://x'), say=(body,status=200)=>{ res.writeHead(status,{'Content-Type':'application/json'}); res.end(JSON.stringify(body)); };
  if(u.pathname==='/auth/v1/user') {
    const i=/^Bearer player-(\d+)$/.exec(req.headers.authorization||'')?.[1];
    return i?say({id:id(i)}):say({},401);
  }
  if(u.pathname==='/rest/v1/ultra_policy') return say((u.searchParams.get('user_id').match(/[0-9a-f-]{36}/g)??[]).map(id=>({user_id:id,age_band:13,disabled:[]})));
  say([]);
});
await new Promise(done=>accounts.listen(0,'127.0.0.1',done));

let child, log='';
async function start() {
  const vars={ONLINE_ACCESS:'everyone',ALLOWED_ORIGINS:origin,SUPABASE_URL:'http://127.0.0.1:'+accounts.address().port,
    SUPABASE_SERVICE_KEY:'local',ONLINE_COUNTS_KEY:key};
  child=spawn(wrangler,['dev','--port',String(port),'--ip','127.0.0.1','--persist-to',join(dir,'state'),'--show-interactive-dev-session=false',
    ...Object.entries(vars).flatMap(([k,v])=>['--var',k+':'+v])],
    {cwd:rooms,detached:true,env:{...process.env,WRANGLER_SEND_METRICS:'false',CI:'1',CLOUDFLARE_CF_FETCH_ENABLED:'false',XDG_CONFIG_HOME:dir,NO_PROXY:'127.0.0.1,localhost'}});
  for(const s of [child.stdout,child.stderr]) s.on('data',b=>{log+=b;});
  for(let i=0;i<240;i++) {
    if(await fetch(api+'/health').then(r=>r.ok,()=>false)) return;
    assert.equal(child.exitCode,null,log);
    await wait(500);
  }
  throw Error('no answer\n'+log);
}
// The whole group this test started, and nothing else.
async function stop(signal) {
  if(!child || child.exitCode!==null || child.signalCode) return;
  const gone=new Promise(done=>child.once('exit',done));
  try { process.kill(-child.pid,signal); } catch { return; }
  await gone;
}
const address=i=>'10.0.'+(i>>8)+'.'+(i&255);
async function ask(i,code) {
  const r=await fetch(api+'/drive/join',{method:'POST',headers:{Origin:origin,Authorization:'Bearer player-'+i,'CF-Connecting-IP':address(i)},body:JSON.stringify({code})});
  return {status:r.status,...await r.json()};
}
async function enter(i,code) {
  const t=await ask(i,code);
  assert.equal(t.status,200,JSON.stringify(t));
  const p={i,delays:[],heard:0,errors:[],closed:null,sent:0};
  p.ws=new WebSocket(t.ws+'?t='+t.ticket,{headers:{Origin:origin,'CF-Connecting-IP':address(i)}});
  p.ws.onclose=e=>{p.closed=e.reason||'cut '+e.code;};
  await new Promise((done,fail)=>{
    p.ws.onerror=()=>fail(Error('socket '+i));
    p.ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.type==='joined') { p.me=m; done(); }
      else if(m.type==='state') { p.heard++; const at=sentAt.get(m.packet.id+m.packet.seq); if(at) p.delays.push(performance.now()-at); }
      else if(m.type==='error') { p.errors.push(m.reason); if(m.disconnect) fail(Error(m.reason)); }
    };
  });
  return p;
}
const sentAt=new Map();
const counts=async()=>(await fetch(api+'/drive/counts.json',{headers:{Authorization:'Bearer '+key}})).json();
const q=(list,x)=>list.sort((a,b)=>a-b)[Math.min(list.length-1,Math.floor(list.length*x))];

try {
  const at=testRun(await bakeRoads());
  await start();
  const all=[];
  for(let i=0,code;i<players;i++) { const p=await enter(i,i%8?code:undefined); code=p.me.code; all.push(p); }
  const made=new Set(all.map(p=>p.me.code));
  assert.equal(made.size,Math.ceil(players/8));
  assert.equal((await ask(9000,'BCDFGH')).reason,'code');
  if(players>=8) assert.equal((await ask(9001,all[0].me.code)).reason,'full');
  assert.equal((await ask(0)).reason,'joined');

  const from=await counts(), t0=performance.now();
  let n=0;
  while(performance.now()-t0<seconds*1000) {
    const due=t0+n*1000/rate;
    if(due>performance.now()) await wait(due-performance.now());
    n++;
    const t=Math.round(n*1000/rate);
    for(const p of all) {
      const a=at(t/1000,(p.i%5-2)*3.66), id=p.me.id;
      sentAt.set(id+n,performance.now());
      p.ws.send(JSON.stringify({type:'state',packet:{seq:n,t,x:a.x,y:a.y,z:a.z,h:a.h,travel:a.h,lift:0,v:a.v,car:'rossini-gt',paint:1,plate:'OC1234',character:'marcus-bell'}}));
      p.sent++;
    }
  }
  await wait(500);
  const took=(performance.now()-t0)/1000;
  await wait(11000);                                     // one more report from every room
  assert.deepEqual(all.filter(p=>p.errors.length).map(p=>[p.i,p.errors.slice(0,3)]),[]);
  const delays=all.flatMap(p=>p.delays), expected=all.reduce((s,p)=>s+p.sent*(all.filter(o=>o.me.code===p.me.code).length-1),0);
  const c=await counts(), awake=c.days[0].awakeS-from.days[0].awakeS;
  console.log({players,rooms:made.size,seconds:+took.toFixed(1),sent:all.reduce((s,p)=>s+p.sent,0),counted:c.days[0].messages-from.days[0].messages,
    relayed:all.reduce((s,p)=>s+p.heard,0),expected,delayMs:{p50:+q(delays,.5).toFixed(1),p95:+q(delays,.95).toFixed(1),max:+q(delays,1).toFixed(1)},
    awakeS:+awake.toFixed(1),month:c.monthUsd,today:c.today});
  assert.equal(all.reduce((s,p)=>s+p.heard,0),expected,'a pose went missing');

  // The whole runtime dies in mid-drive.
  await stop('SIGKILL');
  await wait(300);
  assert(all.every(p=>p.closed!==null));
  await start();
  assert.equal((await counts()).seats,players,'seats survive on disk');
  const code=all[0].me.code, back=await enter(0,code);
  assert(back.me.host && back.me.label==='Driver 1');
  if(players>1) assert.equal((await enter(1,code)).me.host,false);
  assert.equal((await counts()).seats,players);
  console.log('PASS: refusals, one seat, every pose relayed, restart kept the room, its host and all '+players+' seats');
} catch(e) { console.log(log.slice(-3000)); throw e; }
finally { await stop('SIGTERM'); accounts.close(); accounts.closeAllConnections(); rmSync(dir,{recursive:true,force:true}); }
process.exit(0);
