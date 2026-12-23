// The load run: a crowd of drivers on the game's real roads against the real room and directory code. Not in the test group.
//   node --expose-gc tests/online-load.mjs [--steps=128,300,500,1000] [--minutes=3]     the real classes under Node, faster than real time
//   node tests/online-load.mjs --runtime=workers [--steps=128] [--minutes=2]             Cloudflare's own runtime (workerd) on this
//                                                                                        machine, in real time; `npm ci` in server/rooms first
// Each driver sends ten poses a second from cars that speed up, brake, change lanes and hit walls. Their lines have a delay
// of their own, jitter, lost packets (sent again, in order, as TCP does), stalls of up to STALL_MAX, and they skip poses.
// They drop out, go silent, come back, leave for good and are replaced. A join rush opens the run, a crowd beyond the
// ceiling is turned away, one room restarts, then the directory, then every room at once. An honest pose refused is a failure.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { loadavg, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { mock } from 'node:test';
import { setImmediate as turn, setTimeout as wait } from 'node:timers/promises';
import { bakeRoads } from '../server/drive/bake-roads.mjs';
import { SEATS } from '../server/drive/hub.ts';
import { BEAT_S, CALLS_PER_JOIN, MESSAGES_A_SECOND, monthCost, planned } from '../server/drive/cost.ts';
import { CAR_LIMITS, CAST_IDS } from '../src/net/driveLimits.ts';

const opt=Object.fromEntries(process.argv.slice(2).map(a=>{ const [k,v='1']=a.replace(/^--/,'').split('='); return [k,v]; }));
const steps=(opt.steps??'128').split(',').map(Number), minutes=Number(opt.minutes??3), workers=opt.runtime==='workers';
const STALL_MAX=2500, KEY='local-counts-key-for-one-test';

// Counts per tenth of a unit, so that millions of values cost nothing.
class Spread {
  bins=new Uint32Array(100_001); n=0; sum=0; max=0;
  add(v){ this.bins[Math.min(100_000,Math.max(0,Math.round(v*10)))]++; this.n++; this.sum+=v; if(v>this.max) this.max=v; }
  at(q){ let left=Math.ceil(this.n*q); for(let i=0;i<this.bins.length;i++) if((left-=this.bins[i])<=0) return i/10; return 0; }
  get all(){ const r=x=>+x.toFixed(1); return this.n?{p50:this.at(.5),p95:this.at(.95),p99:this.at(.99),max:r(this.max),mean:+(this.sum/this.n).toFixed(2)}:null; }
}
/** what happens next. Two things at the same moment keep their order: a line never swaps messages */
class Queue {
  a=[]; n=0;
  push(at,run) {
    const a=this.a, e={at,run,n:this.n++}; let i=a.length;
    a.push(e);
    while(i) { const p=(i-1)>>1; if(this.first(a[p],e)) break; a[i]=a[p]; i=p; }
    a[i]=e;
  }
  pop() {
    const a=this.a, top=a[0], e=a.pop();
    if(a.length) {
      let i=0;
      for(;;) { let c=2*i+1; if(c>=a.length) break; if(c+1<a.length && this.first(a[c+1],a[c])) c++; if(this.first(e,a[c])) break; a[i]=a[c]; i=c; }
      a[i]=e;
    }
    return top;
  }
  first(x,y) { return x.at<y.at || (x.at===y.at && x.n<y.n); }
  get next(){ return this.a.length?this.a[0].at:Infinity; }
}
let seed=Number(opt.seed??1682);
const rnd=()=>{ seed=(seed+0x6d2b79f5)>>>0; let t=Math.imul(seed^seed>>>15,seed|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; };
const between=(a,b)=>a+(b-a)*rnd(), late=mean=>-mean*Math.log(1-rnd());

const data=await bakeRoads();
// Every freeway carriageway of 20 km or more and every street of 1 km or more, as a line with headings at its points.
const lines=data.strips.map((row,id)=>{
  const n=(row.length-2)/3, at=new Float64Array(n), h=new Float64Array(n), X=i=>row[2+3*i]/100, Z=i=>row[4+3*i]/100;
  for(let i=1;i<n;i++) at[i]=at[i-1]+Math.hypot(X(i)-X(i-1),Z(i)-Z(i-1));
  // The way it points, over ten metres each side. The map's centimetres are too coarse for less: a car in the outside
  // lane would swing about at every point.
  for(let i=0,a=0,b=0;i<n;i++) { while(at[i]-at[a]>10) a++; while(b<n-1 && at[b]-at[i]<10) b++; h[i]=Math.atan2(X(b)-X(a),Z(b)-Z(a)); }
  return {row,at,h,len:at[n-1],right:row[0],left:row[1],taper:!!data.widths[id]};
}).filter((l,id)=>id<data.openings && !l.taper && l.len>1000);   // the bare strips at an opening are crossed, not driven along
const freeways=lines.filter(l=>l.len>20000), streets=lines.filter(l=>l.len<=5000);
function place(line,s,lat) {
  const {at,h,row}=line; let lo=0, hi=at.length-1;
  while(hi-lo>1) { const m=(lo+hi)>>1; if(at[m]<=s) lo=m; else hi=m; }
  const u=(s-at[lo])/(at[hi]-at[lo]), j=2+3*lo, mix=k=>(row[j+k]+u*(row[j+k+3]-row[j+k]))/100;
  const g=h[lo]+u*Math.atan2(Math.sin(h[hi]-h[lo]),Math.cos(h[hi]-h[lo]));
  return {x:mix(0)-Math.cos(g)*lat,y:mix(1),z:mix(2)+Math.sin(g)*lat,h:g};
}
const turned=h=>Math.atan2(Math.sin(h),Math.cos(h));
const CARS=Object.keys(CAR_LIMITS);

/** one phone: its car, its line and its seat */
class Driver {
  constructor(crowd,i) {
    this.crowd=crowd; this.account=i; this.group=crowd.groups[i>>3]; this.group.members.push(this);
    this.car=CARS[i%CARS.length]; this.top=CAR_LIMITS[this.car].top.race*.99;
    this.look={car:this.car,paint:i*7919&0xffffff,plate:'OC'+String(i%10000).padStart(4,'0'),character:CAST_IDS[i%CAST_IDS.length]};
    this.base=between(15,110); this.loss=between(0,.03); this.jitter=between(3,25);
    this.poseAt=new Float64Array(256); this.v256=new Float64Array(256); this.wireAt=new Float64Array(256); this.spot=[];
    this.fresh();
  }
  fresh() {
    this.line=rnd()<.75?freeways[Math.floor(rnd()*freeways.length)]:streets[Math.floor(rnd()*streets.length)];
    this.fast=this.line.len>20000;
    this.s=between(30,this.line.len*(this.fast?.6:.3)); this.lat=this.lane=this.pick(); this.v=between(5,this.fast?30:14);
    this.moved=this.crowd.now; this.plan=0; this.want=this.v; this.p=place(this.line,this.s,this.lat);
  }
  pick() { return between(-this.line.right+1.2,this.line.left-1.2); }
  // The car itself, 50 steps a second.
  drive(now) {
    const dt=.02;
    while(this.moved<=now) {
      if(this.moved>=this.plan) { this.plan=this.moved+between(3000,15000); this.want=this.fast?between(12,this.top):between(0,24); if(rnd()<.5) this.lane=this.pick(); this.brake=between(3,11); }
      if(rnd()<dt/240) this.v=0;                                                         // a wall
      this.v=this.v<this.want?Math.min(this.want,this.v+(.6+9*Math.max(0,1-this.v/this.top))*dt):Math.max(this.want,this.v-this.brake*dt);
      const side=this.lane-this.lat, step=Math.min(Math.abs(side),Math.min(3,this.v*.15)*Math.min(1,Math.abs(side)+.05)*dt)*Math.sign(side);
      const a=this.p, go=this.v*dt;
      this.lat+=step; this.moved+=20;
      // In a bend the outside of the road is longer: move along it until the car itself has covered what its speed says.
      let p=place(this.line,this.s+go,this.lat), d=Math.hypot(p.x-a.x,p.z-a.z);
      const along=d>.01?go*Math.min(1.5,Math.max(.6,go/d)):go;
      this.s+=along; p=place(this.line,this.s,this.lat);
      const dx=p.x-a.x, dz=p.z-a.z; d=Math.hypot(dx,dz);
      this.speed=d/dt; this.travel=d>.002?Math.atan2(dx,dz):p.h; this.p=p;
    }
    return this.s<this.line.len-40-this.v*3;
  }
  // The way up: in order, late, sometimes lost and sent again, sometimes held.
  arrives(now) {
    if(now>=this.nextStall) { this.heldFrom=now; this.held=now+Math.min(STALL_MAX,300+late(600)); this.nextStall=now+late(45000); this.crowd.stat.stalls++; }
    let at=now+this.base+late(this.jitter);
    if(rnd()<this.loss) { at+=200+2*this.base; this.crowd.stat.lost++; }
    if(now<this.held) at=Math.max(at,this.held+this.base);
    // Three seconds of silence is the end of a drive, by the rules. The worst line here stays just inside it.
    return this.up=Math.max(Math.min(at,this.up+2900),this.up);
  }
  way(now) {
    let at=now+this.base+late(this.jitter);
    if(rnd()<this.loss) at+=200+2*this.base;
    return this.down=Math.max(at,this.down);
  }
  async join() {
    const {crowd,group}=this, again=ms=>crowd.after(ms,()=>this.join());
    if(crowd.over || this.link) return;
    if(!group.code && group.opening) return again(700);
    const host=!group.code;
    if(host) group.opening=true;
    crowd.waiting++;
    let r;
    try { r=await crowd.net.join(this,group.code); } finally { crowd.waiting--; if(host) group.opening=false; }
    if(!r.ok) {
      crowd.stat.turned[r.reason]=(crowd.stat.turned[r.reason]??0)+1;
      if(r.reason==='code') group.code=undefined;                                        // everyone had left: open another
      return again(r.reason==='rate'?15500:between(3000,6000));
    }
    crowd.stat.joins++;
    this.link=r.link; this.me=r.me; this.room=group.code=r.me.code;
    crowd.byId.set(this.me.id,this); crowd.stat.peak=Math.max(crowd.stat.peak,++crowd.driving);
    if(!this.drive(crowd.now)) this.fresh();
    this.seq=0; this.up=crowd.now; this.down=this.held=this.heldFrom=0; this.mute=false; this.t0=crowd.now-1; this.since=crowd.now;
    this.nextStall=crowd.now+late(45000); this.next=crowd.now; this.ping=crowd.now;
    r.link.attach(this);
    crowd.after(0,()=>this.pose(r.link));
    if(crowd.churn) this.fate();
  }
  /** what will happen to this one, once in 200 s on average */
  fate() {
    const link=this.link;
    this.crowd.after(late(200_000),()=>{
      if(this.link!==link || !this.crowd.churn) return;
      const x=rnd();
      if(x<.45) this.away('dropped');
      else if(x<.8) { this.mute=true; this.crowd.stat.silent++; }                        // the line is dead and nobody says so
      else { this.quits=true; this.say('{"type":"leave"}'); this.mute=true; }
    });
  }
  say(text,seq) {
    const link=this.link, now=this.crowd.now;
    if(this.mute) return;
    this.crowd.queue.push(this.arrives(now),()=>{
      if(this.link!==link) return;
      if(seq) { this.sending=seq; this.wireAt[seq&255]=this.crowd.exact(); this.crowd.stat.arrived++; }
      this.crowd.stat.sent++;
      link.send(text);
    });
  }
  pose(link) {
    const {crowd}=this, now=crowd.now;
    if(this.link!==link || this.mute || crowd.over) return;
    if(!this.drive(now)) return this.away('end of the road');
    if(now-this.ping>=5000) { this.ping=now; this.say('{"type":"ping","sent":'+now+'}'); }
    const {p}=this;
    this.poseAt[++this.seq&255]=now; this.v256[this.seq&255]=this.speed;
    this.spot[this.seq&255]=[p.x,p.y,p.z,turned(this.travel)].map(n=>+n.toFixed(2));
    this.say(JSON.stringify({type:'state',packet:{seq:this.seq,t:now-this.t0,...this.look,x:p.x,y:p.y,z:p.z,h:turned(p.h),travel:turned(this.travel),v:this.speed,lift:0}}),this.seq);
    this.next=Math.max(now,this.next)+100;
    if(rnd()<.008) { this.next+=100*Math.ceil(between(0,4)); crowd.stat.skipped++; }     // the phone hitched
    crowd.queue.push(this.next+between(0,16),()=>this.pose(link));
  }
  /** this side hangs up */
  away(why) { const {link}=this; this.gone(why); link.hangUp(); }
  /** the line is gone: come back later. Never within three seconds of the last pose: the game asks the player to join again */
  gone(why) {
    const {crowd}=this;
    if(!this.link) return;
    this.link=null; crowd.driving--; crowd.byId.delete(this.me.id); crowd.stat.drove+=(crowd.now-this.since)/1000;
    crowd.stat.ends[why]=(crowd.stat.ends[why]??0)+1;
    if(!['dropped','end of the road','silent','leave','crash'].includes(why)) crowd.bad.push({why,car:this.car,seq:this.seq});
    if(crowd.over) return;
    if(this.quits) { this.quits=false; this.account=crowd.accounts++; this.fresh(); }     // somebody else takes the seat
    crowd.after(why==='silent'?between(500,15000):between(4000,25000),()=>this.join());
  }
  hear(text) {
    const {crowd}=this;
    if(text.startsWith('{"type":"state","packet":{"seq":')) {
      const seq=parseInt(text.slice(32,42)), k=text.indexOf('"id":"')+6, from=crowd.byId.get(text.slice(k,k+36));
      crowd.stat.relayed++; crowd.stat.bytes+=text.length;
      if(!from) return;                                                                  // its driver hung up a moment ago
      if(from.room!==this.room) crowd.bad.push({why:'another room'});
      const now=crowd.exact();
      crowd.server.add(now-from.wireAt[seq&255]);
      crowd.delay.add(this.way(now)-from.poseAt[seq&255]);
      return;
    }
    const m=JSON.parse(text);
    if(m.type==='error') { crowd.stat.refused++; if(crowd.refusals.length<12) { const at=n=>n===undefined?null:{n,phone:Math.round(this.poseAt[n&255]),server:Math.round(this.wireAt[n&255]),mps:+this.v256[n&255].toFixed(1),spot:this.spot[n&255]};
      crowd.refusals.push({reason:m.reason,road:this.line.row===undefined?0:lines.indexOf(this.line),lat:+this.lat.toFixed(2),width:[this.line.right,this.line.left],car:this.car,refused:at(this.sending),accepted:at(m.correction?.seq)}); } }
  }
}
class Crowd {
  queue=new Queue(); groups=[]; byId=new Map(); drivers=[]; driving=0; waiting=0; churn=false; over=false; bad=[]; refusals=[];
  delay=new Spread(); server=new Spread();
  stat={joins:0,peak:0,sent:0,arrived:0,relayed:0,bytes:0,refused:0,lost:0,stalls:0,skipped:0,silent:0,drove:0,ends:{},turned:{}};
  constructor(players,net,clock,exact=clock) {
    this.net=net; this.clock=clock; this.exact=exact; this.now=clock(); this.accounts=players;
    this.groups=Array.from({length:Math.ceil(players/SEATS)},()=>({members:[]}));
    for(let i=0;i<players;i++) this.drivers.push(new Driver(this,i));
  }
  after(ms,run) { this.queue.push(this.now+ms,run); }
  /** everybody at the door within `ms` */
  rush(ms) { for(const d of this.drivers) this.after(between(0,ms),()=>d.join()); }
  work() { const to=this.clock(); while(this.queue.next<=to) { const e=this.queue.pop(); this.now=Math.max(this.now,e.at); e.run(); } this.now=to; }
  settleDown() { this.churn=true; for(const d of this.drivers) if(d.link) d.fate(); }
  report() {
    for(const d of this.drivers) if(d.link) { this.stat.drove+=(this.now-d.since)/1000; d.since=this.now; }
    const {ends,turned,drove,...s}=this.stat;
    return {...s,drivingSeconds:Math.round(drove),messagesPerDriverSecond:+(s.sent/drove).toFixed(2),relayBytes:Math.round(s.bytes/s.relayed),ends,turned,endToEndMs:this.delay.all};
  }
  check() {
    assert.equal(this.stat.refused,0,this.stat.refused+' honest messages refused: '+JSON.stringify(this.refusals));
    assert.equal(this.bad.length,0,this.bad.length+' drives ended wrongly: '+JSON.stringify(this.bad.slice(0,8)));
  }
}
/** what a month costs at the rates this run measured */
function costs({perDriver,callsPerJoin}) {
  const usd=(n,h,k)=>'$'+monthCost(planned(n,h,k,perDriver)).toFixed(0);
  console.log({perDriver,callsPerJoin,assumed:{MESSAGES_A_SECOND,CALLS_PER_JOIN}});
  console.table(Object.fromEntries([100,128,300,1000].map(n=>[n,Object.fromEntries([3,6,24].flatMap(h=>[8,4,2].map(k=>[h+' h, '+k+' a room',usd(n,h,k)])))])));
}
const mb=n=>+(n/1048576).toFixed(2);

async function underNode(players) {
  const {online,workerCode}=await import('./room-objects.mjs');
  const code=underNode.code??=await workerCode(data), out=[];
  // The room's side only fills a list: what the phones do with it is not the room's time.
  class Line {
    closed=null; on={}; early=[];
    accept(){} addEventListener(type,fn){ this.on[type]=fn; }
    send(s){ if(this.closed!==null) throw Error('closed'); if(this.driver) out.push(this.driver,s); else this.early.push(s); }
    close(_c,why){ if(this.closed===null) { this.closed=why; if(this.driver) out.push(this.driver,null,why,this); } }
  }
  const undo=[];
  const f=await online({mock,after:fn=>undo.push(fn)},{code,Line,env:{ONLINE_ACCESS:'everyone',DRIVE_OWNER_ACCOUNTS:'',ONLINE_CAP:String(players),ONLINE_COUNTS_KEY:KEY}});
  const began=Date.now(), clock=()=>Date.now()-began;
  const slices=new Spread(), sweeps=new Spread(), asks=new Spread(), slot=new Map();
  let slice=0, expected=0;
  const spent=(room,ms)=>slot.set(room,(slot.get(room)??0)+ms);
  const drain=()=>{ for(let i=0;i<out.length;) { const d=out[i++], s=out[i++]; if(s!==null) d.hear(s); else { const why=out[i++], l=out[i++]; if(d.link?.line===l) d.gone(why); } } out.length=0; };
  const net={async join(d,want){
    const r=await f.request(d.account,want?{code:want}:{}), t=await r.json();
    if(!t.ok) return t;
    const c=await f.connect(t.ticket,d.account), line=c.webSocket, hello=line&&JSON.parse(line.early[0]);
    if(hello?.type!=='joined') return {ok:false,reason:hello?.reason??'http '+c.status};
    const room=f.room(hello.code);
    return {ok:true,me:hello,link:{line,
      attach(driver){ line.driver=driver; if(line.closed!==null) out.push(driver,null,line.closed,line); },
      send(text){ expected+=crowd.driving&&line.closed===null&&text.startsWith('{"type":"state"')?mates(d):0;
        const t0=performance.now(); line.on.message({data:text}); spent(room,performance.now()-t0); drain(); },
      hangUp(){ if(line.closed===null) { line.closed='gone'; line.on.close(); } drain(); }}};
  }};
  const mates=d=>{ let n=0; for(const m of d.group.members) if(m!==d && m.link && m.room===d.room) n++; return n; };
  const crowd=new Crowd(players,net,clock);
  // The map first, on its own, then the rooms.
  global.gc?.(); const h0=process.memoryUsage().heapUsed+process.memoryUsage().arrayBuffers;
  const first=await net.join({account:900_000});
  assert(first.ok,JSON.stringify(first));
  first.link.send('{"type":"leave"}');
  const room0=[...f.env.DRIVE.objects.values()][0], dir0=f.directory;
  time(Object.getPrototypeOf(room0.live),'tick',(ms,self)=>{ sweeps.add(ms*1000); spent(f.room(self.code),ms); });
  for(const what of ['reserve','claim','report']) time(Object.getPrototypeOf(dir0.live.dir),what,ms=>asks.add(ms*1000));
  function time(proto,name,done) { const own=proto[name]; proto[name]=function(...a){ const t0=performance.now(); try { return own.apply(this,a); } finally { done(performance.now()-t0,this); } }; }
  global.gc?.(); const h1=process.memoryUsage().heapUsed+process.memoryUsage().arrayBuffers;
  const run=async(until)=>{
    while(crowd.now<until) {
      mock.timers.tick(10); drain();
      crowd.work(); drain();
      const now=Math.floor(crowd.now/100);
      if(now!==slice) { slice=now; for(const [room,ms] of slot) slices.add(ms*1000); slot.clear(); }
      await turn();
      if(crowd.now%1000<10) await f.alarms();
      drain();
    }
  };
  const real=performance.now(), rush=Math.max(5000,players*20), end=minutes*60000, at=x=>rush+15000+(end-rush-15000)*x;
  await run(6000);
  crowd.rush(rush);
  await run(6000+rush+12000);
  crowd.check();
  const c1=await f.counts();
  assert.equal(crowd.stat.peak,players,'everyone was in at once: '+JSON.stringify(crowd.report()));
  global.gc?.(); const h2=process.memoryUsage().heapUsed+process.memoryUsage().arrayBuffers;
  // Forty more at the door of a full house.
  let full=0;
  for(let i=0;i<40;i++) { const r=await f.request(800_000+i), b=await r.json(); if(r.status===503 && b.reason==='online-full') full++; }
  assert.equal(full,40);
  assert.equal(c1.seats,players); assert.equal(c1.rooms,Math.ceil(players/SEATS));
  crowd.settleDown();
  const crash=code=>{ f.env.DRIVE.crash('room:'+code); for(const d of crowd.drivers) if(d.link && d.room===code) d.gone('crash'); };
  await run(at(.3)); crash(crowd.groups.find(g=>g.code).code);
  await run(at(.5)); f.env.DIRECTORY.crash('drive-directory-v1');
  await run(at(.7)); for(const g of crowd.groups) if(g.code) crash(g.code);              // a new version goes out: every room at once
  await run(end);
  const calls=f.directory.calls, c=await f.counts(), told=crowd.report(), day=c.days.reduce((s,d)=>({messages:s.messages+d.messages,awakeS:s.awakeS+d.awakeS,errors:s.errors+d.errors}),{messages:0,awakeS:0,errors:0});
  const roomCalls=[...f.env.DRIVE.objects.values()].reduce((n,o)=>n+o.calls,0), writes=[...f.env.DRIVE.objects.values(),f.directory].reduce((n,o)=>n+o.writes,0);
  // Everybody goes home: nothing may be left behind.
  crowd.over=true; crowd.churn=false;
  for(const d of crowd.drivers) if(d.link) { const {link}=d; link.send('{"type":"leave"}'); }
  await run(crowd.now+700_000);                                                          // a room cut off with its seats taken waits twice: five minutes, and the alarm
  const left=await f.counts(), stored=[...f.env.DRIVE.objects.values()].filter(o=>o.disk.size||o.alarm!==null||o.live?.timer!==undefined).length;
  const result={players,rooms:Math.ceil(players/SEATS),simulatedMin:minutes,realS:Math.round((performance.now()-real)/1000),load:+loadavg()[0].toFixed(1),
    ...told,expectedRelays:expected,roomMicrosPer100ms:slices.all,sweepMicros:sweeps.all,directoryMicrosPerCall:asks.all,
    memoryMB:global.gc?{map:mb(h1-h0),perRoom:mb((h2-h1)/Math.ceil(players/SEATS))}:'run with --expose-gc',
    billed:{messages:day.messages,awakeS:day.awakeS,directoryCalls:calls,roomCalls,storageWrites:writes},errors:day.errors,peakSeen:c.today.peak,
    after:{seats:left.seats,players:left.players,roomsWithSomethingStored:stored}};
  for(const u of undo) u(); mock.timers.reset(); mock.restoreAll();
  console.log(JSON.stringify(result,null,1));
  crowd.check();
  assert.equal(told.relayed,expected,'a pose went missing');
  assert.equal(told.peak,players); assert.equal(day.errors,0);
  assert.deepEqual(result.after,{seats:0,players:0,roomsWithSomethingStored:0});
  return {players,perDriver:told.messagesPerDriverSecond,callsPerJoin:+((calls-full-end/1000/BEAT_S*result.rooms+roomCalls)/told.joins).toFixed(2)};
}

async function underWorkers(players) {
  const need=createRequire(resolve('server/rooms/package.json')), {Miniflare}=need('miniflare');
  const {WebSocket}=createRequire(need.resolve('miniflare'))('ws');
  const {build}=await import('esbuild'), {packAtlas}=await import('../server/rooms/src/atlas.ts');
  const {outputFiles}=await build({entryPoints:['server/rooms/src/worker.ts'],format:'esm',platform:'browser',bundle:true,write:false,
    plugins:[{name:'map',setup(b){ b.onResolve({filter:/roads\.ocmap$/},()=>({path:'./roads.ocmap',external:true})); }}]});
  const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'), origin='http://127.0.0.1:5173';
  const accounts=createServer((req,res)=>{
    const u=new URL(req.url,'http://x'), i=/^Bearer player-(\d+)$/.exec(req.headers.authorization||'')?.[1];
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify(u.pathname==='/auth/v1/user'?{id:uuid(i)}:u.pathname==='/rest/v1/ultra_policy'?(u.searchParams.get('user_id').match(/[0-9a-f-]{36}/g)??[]).map(id=>({user_id:id,age_band:13,disabled:[]})):[]));
  });
  await new Promise(done=>accounts.listen(0,'127.0.0.1',done));
  const dir=mkdtempSync(join(process.env.ONLINE_TMP||tmpdir(),'load-'));
  let mf, api, pid;
  const step=opt.verbose?(...a)=>console.log((performance.now()/1000).toFixed(1),...a):()=>{};
  // The runtime's own process: its memory and its processor time.
  const child=()=>readdirSync('/proc').filter(p=>/^\d+$/.test(p)).map(Number).find(p=>{ try { const s=readFileSync(`/proc/${p}/stat`,'utf8'); return s.includes('(workerd)') && Number(s.slice(s.lastIndexOf(')')+2).split(' ')[1])===process.pid; } catch { return false; } });
  const cpu=()=>{ const s=readFileSync(`/proc/${pid}/stat`,'utf8'), a=s.slice(s.lastIndexOf(')')+2).split(' '); return (Number(a[11])+Number(a[12]))/100; };
  const rss=()=>Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`,'utf8'))[1])/1024;
  async function start() {
    const text=(value)=>({type:'text',value}), object=(exportName)=>({type:'durable-object',exportName,worker:'oc-ultra-rooms'});
    mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,resourcePersistencePath:dir,telemetry:{enabled:false},workers:[{config:{
      name:'oc-ultra-rooms',compatibilityDate:'2026-11-01',
      manifest:{mainModule:'worker.mjs',modulesRoot:'/',modules:{'worker.mjs':{type:'esm',contents:outputFiles[0].text},'roads.ocmap':{type:'data',contents:new Uint8Array(packAtlas(data))}}},
      exports:Object.fromEntries(['DriveObject','DirectoryObject','RoomObject'].map(k=>[k,{type:'durable-object',storage:'sqlite'}])),
      env:{DRIVE:object('DriveObject'),DIRECTORY:object('DirectoryObject'),ROOM:object('RoomObject'),
        JOIN_LIMIT:{type:'rate-limit',namespace:'1001',simple:{limit:30,period:60}},
        ONLINE_ACCESS:text('everyone'),ONLINE_CAP:text(String(players)),ALLOWED_ORIGINS:text(origin),
        SUPABASE_URL:text('http://127.0.0.1:'+accounts.address().port),SUPABASE_SERVICE_KEY:text('local'),ONLINE_COUNTS_KEY:text(KEY)},
    },dev:{stripCfConnectingIp:false}}]});
    step('starting'); api=(await mf.ready).origin; step('ready at',api); pid=child(); step('process',pid); assert(pid,'no workerd process');
  }
  const counts=async()=>(await fetch(api+'/drive/counts.json',{headers:{Authorization:'Bearer '+KEY}})).json();
  const address=i=>'10.'+(i>>16&255)+'.'+(i>>8&255)+'.'+(i&255);
  const joinMs=new Spread(), lag=new Spread();
  const net={async join(d,code){
    const from={Origin:origin,'CF-Connecting-IP':address(d.account)}, t0=performance.now();
    const t=await fetch(api+'/drive/join',{method:'POST',headers:{...from,Authorization:'Bearer player-'+d.account},body:JSON.stringify(code?{code}:{})}).then(r=>r.json()).catch(()=>({ok:false,reason:'no answer'}));
    if(!t.ok) return t;
    const ws=new WebSocket(t.ws+'?t='+t.ticket,{headers:from,perMessageDeflate:false}), early=[];
    let driver;
    step('ticket',t); const why=await new Promise(done=>{
      ws.onmessage=({data})=>{ if(driver) return driver.hear(data); early.push(data); if(early.length===1) done(JSON.parse(data)); };
      ws.onerror=()=>done({reason:'socket'});
      ws.onclose=e=>{ done({reason:'socket '+e.code}); if(driver?.link?.ws===ws) driver.gone(e.reason||'crash'); };
    });
    if(why.type!=='joined') return {ok:false,reason:why.reason};
    joinMs.add(performance.now()-t0);
    return {ok:true,me:why,link:{ws,attach(x){ driver=x; for(const s of early.slice(1)) x.hear(s); },send:s=>ws.readyState===1&&ws.send(s),hangUp(){ ws.close(); }}};
  }};
  try {
    await start();
    const t0=performance.now(), clock=()=>performance.now()-t0, crowd=new Crowd(players,net,clock);
    const run=async until=>{ while(clock()<until) { const due=crowd.queue.next; if(due<Infinity && due<clock()) lag.add(clock()-due); crowd.work(); await wait(1); } };
    // One room first, so that the road map is in memory: it is shared.
    const first=await net.join({account:900_000});
    assert(first.ok,JSON.stringify(first));
    first.link.send('{"type":"leave"}');
    await wait(1500);
    const empty=rss(), rush=Math.max(5000,players*20);
    crowd.rush(rush);
    await run(rush+8000);
    for(let i=0;i<30 && crowd.driving<players;i++) await run(clock()+1000);
    assert.equal(crowd.driving,players,'everyone is in: '+JSON.stringify(crowd.report()));
    // The steady part: every seat driving. Then people start to come and go, then the whole runtime dies.
    await run(clock()+11000);
    const a={cpu:cpu(),at:clock(),c:await counts(),s:crowd.stat.sent,r:crowd.stat.relayed};
    crowd.server=new Spread(); crowd.delay=new Spread(); lag.n=lag.sum=lag.max=0; lag.bins.fill(0);
    if(minutes>.7) crowd.settleDown();
    await run(clock()+minutes*60000);
    const z={cpu:cpu(),at:clock(),c:await counts(),s:crowd.stat.sent,r:crowd.stat.relayed}, took=(z.at-a.at)/1000, rooms=Math.ceil(players/SEATS), full=rss();
    const awake=z.c.days[0].awakeS-a.c.days[0].awakeS;
    const told=crowd.report();
    const result={players,rooms,realS:Math.round(took),load:+loadavg()[0].toFixed(1),...told,
      roomAddsMs:crowd.server.all,toolLateMs:lag.all,joinMs:joinMs.all,
      steady:{messagesASecond:Math.round((z.s-a.s)/took),relaysASecond:Math.round((z.r-a.r)/took),runtimeCpuPercent:Math.round((z.cpu-a.cpu)/took*100),
        cpuMsPerRoomSecond:+((z.cpu-a.cpu)*1000/took/rooms).toFixed(2),awakeObjectsBilled:+(awake/took).toFixed(1)},
      memoryMB:{withTheMap:Math.round(empty),full:Math.round(full),perRoom:+((full-empty)/rooms).toFixed(2)},
      counted:z.c.days[0].messages,errors:z.c.days[0].errors};
    console.log(JSON.stringify(result,null,1));
    crowd.check();
    assert.equal(result.errors,0);
    if(opt.kill!=='0') {
      const seats=(await counts()).seats, disk=clock();
      process.kill(pid,'SIGKILL');
      await run(clock()+300);
      await Promise.race([mf.dispose().catch(()=>{}),wait(3000)]);
      await start();
      crowd.churn=false;
      assert.equal((await counts()).seats,seats,'the seats survive on disk');
      // Every one of them has to have joined again. Not all in the same second: somebody is always between two drives,
      // having come to the end of the road, and with a hundred of them that would be luck.
      const away=()=>crowd.drivers.filter(d=>!(d.since>=disk)).length;
      for(let i=0;i<60 && away();i++) await run(clock()+1000);
      assert.equal(away(),0,'not everyone is back: '+JSON.stringify(crowd.report()));
      console.log(JSON.stringify({killed:true,seatsKept:seats,everyoneBackS:Math.round((clock()-disk)/1000)}));
      await run(clock()+5000);
      crowd.check();
    }
    crowd.over=true;
    for(const d of crowd.drivers) if(d.link) { d.link.ws.onclose=null; d.link.ws.terminate(); }
  } finally { await Promise.race([mf?.dispose().catch(()=>{}),wait(5000)]); accounts.close(); accounts.closeAllConnections(); rmSync(dir,{recursive:true,force:true}); }
}

let failed=false, measured;
for(const n of steps) {
  assert(Number.isInteger(n) && n>=8 && n<=1000,'8 to 1000 players');
  try { measured=await (workers?underWorkers:underNode)(n); console.log('PASS '+n+' players, '+(workers?'Cloudflare\'s runtime here':'the real classes under Node')); }
  catch(e) { failed=true; console.log('FAIL '+n+' players: '+(e.message??e)); if(!e.code?.startsWith?.('ERR_ASSERTION')) console.log(e.stack); }
}
if(measured) costs(measured);
process.exit(failed?1:0);
