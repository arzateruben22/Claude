// node --test tests/online-directory.mjs — the ceiling, the seats, the counts and the bill. Rules only, no objects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Directory, LEASE_MS, TICKET_MS, capOf, goBigger, pacificDay } from '../server/drive/directory.ts';
import { RESERVE_MS } from '../server/drive/hub.ts';
import { MONTH_DAYS, OBJECT_GB, PRICE, monthCost, planned } from '../server/drive/cost.ts';

const start=Date.UTC(2026,11,21,20);
function setup(cap) {
  let now=start;
  const dir=new Directory(()=>now,cap), rooms=new Map();
  const say=(code,uids,more={})=>dir.report({code,owner:uids[0]??'x',uids,gone:[],removed:[],live:uids.length,waitMs:0,used:{requests:0,messages:0,awakeS:0},errors:0,...more});
  return {dir,say,pass:ms=>now+=ms,set:ms=>now=ms,
    /** the whole way in: a ticket, its socket, the room's report */
    sit(uid,code) {
      const r=dir.reserve(uid,code);
      if(!r.ok) return r.reason;
      const seat=dir.claim(r.ticket), list=rooms.get(seat.code)??[];
      if(!list.includes(uid)) list.push(uid);
      rooms.set(seat.code,list);
      assert.deepEqual(say(seat.code,list).evict,[]);
      return seat.code;
    }};
}
const fill=(d,n,from=0)=>{ let code; for(let i=0;i<n;i++) { code=d.sit('p'+(from+i),i%8?code:undefined); assert.match(code,/^[A-Z0-9]{6}$/); } return code; };

test('the setting: 128 unless told, whole numbers only, never past what was tested',()=>{
  for(const [setting,cap] of [[undefined,128],['',128],['128',128],[' 300 ',300],['1000',1000],['5000',1000],['0',0],
    ['-1',0],['1e9',0],['12.5',0],['lots',0],['99999999999',0]]) assert.equal(capOf(setting),cap,String(setting));
});
test('at the ceiling the next player is told, a leaver makes room, and those inside can still come back',()=>{
  for(const cap of [128,300,1000]) {
    const d=setup(cap), last=fill(d,cap-cap%8);
    if(cap%8) for(let i=0,code;i<cap%8;i++) code=d.sit('q'+i,code);
    assert.equal(d.dir.size,cap);
    assert.deepEqual(d.dir.reserve('late'),{ok:false,reason:'online-full'});
    assert.deepEqual(d.dir.reserve('late2',last),{ok:false,reason:'online-full'});
    assert.equal(d.dir.counts().today.full,2);
    assert(d.dir.reserve('p'+(cap-cap%8-1),last).ok,'a dropped phone comes back at the ceiling');
    const left=Array.from({length:7},(_,i)=>'p'+(cap-cap%8-8+i));
    d.say(last,left);
    assert.equal(d.dir.size,cap-1);
    d.pass(1000);
    assert(d.dir.reserve('late').ok);
    assert.equal(d.dir.size,cap);
    assert.equal(d.dir.counts().players,cap-1);
  }
});
test('eight to a room, one seat per account, and an unused ticket gives its seat back after a minute',()=>{
  const d=setup(128), full=fill(d,8);
  assert.equal(d.dir.reserve('ninth',full).reason,'full');
  assert.equal(d.dir.reserve('ninth','BCDFGH').reason,'code');
  assert.deepEqual(d.dir.reserve('p3'),{ok:false,reason:'elsewhere',code:full});
  const other=d.sit('q');
  assert.deepEqual(d.dir.reserve('p3',other),{ok:false,reason:'elsewhere',code:full});
  // Asking twice before the first socket opened is one seat, one room and one working ticket.
  const one=d.dir.reserve('r'), two=d.dir.reserve('r');
  assert(one.ok && two.ok && d.dir.size===10);
  assert.equal(d.dir.claim(one.ticket),undefined);
  d.pass(TICKET_MS-1);
  d.say(full,Array.from({length:8},(_,i)=>'p'+i)); d.say(other,['q']);
  assert.equal(d.dir.size,10);
  d.pass(1);
  assert.equal(d.dir.claim(two.ticket),undefined);
  assert.equal(d.dir.size,9);
  const used=d.dir.reserve('s');
  assert.equal(d.dir.claim(used.ticket).uid,'s');
  assert.equal(d.dir.claim(used.ticket),undefined);
});
test('a room that dies without a word gives every seat back; a sleeping one keeps them its five minutes',()=>{
  const d=setup(128), a=fill(d,8), b=d.sit('q');
  d.pass(LEASE_MS-1);
  d.say(b,['q'],{live:0,waitMs:RESERVE_MS});
  assert.equal(d.dir.size,9);
  d.pass(1); d.dir.sweep();
  assert.equal(d.dir.size,1);
  assert.equal(d.dir.reserve('p0',a).reason,'code');
  assert(d.dir.reserve('p1').ok);
  d.pass(RESERVE_MS);
  assert(d.dir.reserve('q',b).ok,'the invite outlives the absence');
  d.pass(LEASE_MS+TICKET_MS); d.dir.sweep();
  assert.equal(d.dir.size,0);
  assert.equal(d.dir.busy,false);
  // Nothing about anybody is left in what its object would store.
  const disk=new Map();
  for(const [k,v] of d.dir.dirty) if(v===undefined) disk.delete(k); else disk.set(k,v);
  assert.deepEqual([...disk.keys()].filter(k=>!k.startsWith('day:')),[]);
  assert(!JSON.stringify([...disk]).includes('p1'));
});
test('a restarted directory still knows every seat, and a lost one learns them back from the rooms',()=>{
  const d=setup(16), a=fill(d,8), b=d.sit('q');
  const disk=[...d.dir.dirty].filter(([,v])=>v!==undefined), next=setup(16);
  next.dir.load(structuredClone(disk));
  assert.equal(next.dir.size,9);
  assert.equal(next.dir.reserve('p0').reason,'elsewhere');
  assert.equal(next.dir.reserve('ninth',a).reason,'full');
  assert(next.dir.reserve('q',b).ok);
  const empty=setup(16);
  empty.say(a,['p0','p1']); empty.say(b,['q']);
  assert.equal(empty.dir.size,3);
  // The same account in two rooms: the first to report keeps it, the second is told to let go.
  assert.deepEqual(empty.say(b,['q','p1']).evict,['p1']);
  assert.equal(empty.dir.size,3);
});
test('five tries in fifteen seconds, six a minute, four new rooms in ten minutes',()=>{
  const d=setup(128);
  for(let i=0;i<5;i++) assert.equal(d.dir.reserve('a','XXXXXX').reason,'code');
  assert.equal(d.dir.reserve('a').reason,'rate');
  d.pass(15000);
  assert.equal(d.dir.reserve('a','XXXXXX').reason,'code');
  assert.equal(d.dir.reserve('a').reason,'rate');
  assert(d.dir.reserve('b').ok,'one account never slows another');
  for(let i=0;i<4;i++) { d.pass(60000); assert(d.dir.reserve('c').ok); }
  d.pass(60000);
  assert.equal(d.dir.reserve('c').reason,'rate');
  d.pass(6*60000);
  assert(d.dir.reserve('c').ok);
});
test('a day of random comings, goings and crashes never leaks or doubles a seat',()=>{
  let seed=7;
  const rnd=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
  const d=setup(40), rooms=new Map();
  let refused=0,crashed=0;
  for(let step=0;step<20000;step++) {
    d.pass(1000+rnd(4000));
    const uid='p'+rnd(70), open=[...rooms.keys()], code=rnd(3)&&open.length?open[rnd(open.length)]:undefined;
    const r=d.dir.reserve(uid,code);
    if(r.ok && rnd(10)) {
      const seat=d.dir.claim(r.ticket);
      if(!rooms.has(seat.code)) rooms.set(seat.code,new Set());
      rooms.get(seat.code).add(uid);
    } else if(r.reason==='online-full') refused++;
    for(const [c,set] of rooms) {
      if(set.size && !rnd(30)) set.delete([...set][rnd(set.size)]);
      if(!rnd(1500)) { rooms.delete(c); crashed++; continue; }            // gone without a word
      for(const u of d.say(c,[...set]).evict) set.delete(u);
      if(!set.size) rooms.delete(c);
    }
    assert(d.dir.size<=40);
    const all=[...rooms.values()].flatMap(s=>[...s]);
    assert.equal(new Set(all).size,all.length,'an account in two rooms');
    for(const set of rooms.values()) assert(set.size<=8);
  }
  console.log({refused,crashed});
  assert(refused>100 && crashed>50);
  d.pass(LEASE_MS+TICKET_MS); d.dir.sweep();
  assert.equal(d.dir.size,0);
  assert.equal(d.dir.counts().players,0);
});
test('a ticket asked for again keeps its seat as long as itself, and nobody holds a seat by asking for ever',()=>{
  const d=setup(128), code=d.sit('host');
  assert(d.dir.reserve('a',code).ok);
  d.pass(55_000); d.say(code,['host']);
  const again=d.dir.reserve('a',code);
  d.pass(6000);
  assert.equal(d.dir.claim(again.ticket)?.uid,'a','the second ticket is six seconds old');
  d.dir.release('a',code);
  // Asked for every 31 seconds and never used: five, then a wait, then the seat is a friend's.
  let held=0;
  for(let i=0;i<19;i++) { d.say(code,['host']); if(d.dir.reserve('b',code).ok) held++; d.pass(31_000); }
  assert.equal(held,5);
  assert.equal(d.dir.size,1);
  // Somebody who does arrive starts from nothing, however often the line drops.
  for(let i=0;i<12;i++) { assert.equal(d.sit('host',code),code); d.pass(15_000); d.say(code,['host']); }
});
test('a removed driver, a claimed ticket and a sleeping room are in what storage holds',()=>{
  const d=setup(9), code=fill(d,8), all=Array.from({length:8},(_,i)=>'p'+i);
  d.say(code,all.slice(0,7),{gone:['p7'],removed:['p7']});
  assert.equal(d.dir.reserve('p7',code).reason,'code');
  const other=d.sit('q');
  d.say(other,['q'],{live:0,waitMs:RESERVE_MS});
  const late=d.dir.reserve('late',code);
  d.pass(TICKET_MS-1);
  d.say(code,all.slice(0,7),{removed:['p7']});
  assert.equal(d.dir.claim(late.ticket).uid,'late');
  const next=setup(9);
  next.pass(TICKET_MS-1);
  next.dir.load(structuredClone([...d.dir.dirty].filter(([,v])=>v!==undefined)));
  next.pass(20_000);
  assert.equal(next.dir.reserve('p7',code).reason,'code');
  assert.equal(next.dir.reserve('friend',code).reason,'online-full','the claimed seat is still held');
  assert.equal(next.dir.abandon('p0',code),false,'a room that was awake is waited for');
  assert.equal(next.dir.abandon('q',other),true);
  assert(next.dir.reserve('q',code).ok===false && next.dir.size===8);
});
test('the counts: today, the peak, refusals, errors, and not one account in them',()=>{
  const d=setup(16), code=fill(d,8);
  d.say(code,['p0','p1'],{used:{requests:0,messages:1200,awakeS:60},errors:2});
  d.dir.failed();
  const c=d.dir.counts();
  assert.deepEqual([c.cap,c.players,c.seats,c.rooms],[16,2,2,1]);
  assert.deepEqual(c.today,{peak:8,rooms:1,joins:8,full:0,refused:0,errors:3});
  assert.equal(c.days[0].messages,1200);
  assert(!/p\d|x-|uid|[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}/.test(JSON.stringify(c).replaceAll(/"\w+":/g,'')));
  // Midnight is Anaheim's, and yesterday stays readable.
  assert.equal(pacificDay(Date.UTC(2026,11,22,7,59)),'2026-12-21');
  d.set(Date.UTC(2026,11,22,8));
  d.dir.failed();
  assert.deepEqual(d.dir.counts().days.map(x=>[x.day,x.errors]),[['2026-12-22',1],['2026-12-21',3]]);
});
test('the counts say when to go bigger: three days over 70%, or refusals two days running',()=>{
  const day=(n,peak,full=0)=>({day:'2026-12-'+String(n).padStart(2,'0'),cap:128,peak,full});
  assert.equal(goBigger([day(1,90),day(3,90)]),false);
  assert.equal(goBigger([day(1,90),day(3,90),day(6,90)]),true);
  assert.equal(goBigger([day(1,89),day(3,89),day(6,89)]),false);
  assert.equal(goBigger([day(1,10,3),day(3,10,1)]),false);
  assert.equal(goBigger([day(1,10,1),day(2,10,1)]),true);
});
test('the bill adds up by hand, and the ceiling bounds the worst month',()=>{
  assert.equal(monthCost({requests:0,messages:0,awakeS:0}),30);
  // 2M calls and 40M messages are 4M requests, 3M past the free one. A GB-second is eight awake seconds.
  assert.equal(monthCost({requests:2e6,messages:40e6,awakeS:0}),30+3*PRICE.perMillionRequests);
  assert.equal(monthCost({requests:0,messages:0,awakeS:1.4e6/OBJECT_GB}),30+PRICE.perMillionGBs);
  const use=planned(128,24);
  assert.equal(use.messages,128*10.2*86400*MONTH_DAYS);
  assert.equal(use.awakeS,17*86400*MONTH_DAYS);
  assert(monthCost(planned(128,3))<monthCost(use) && monthCost(use)<monthCost(planned(300,24)));
  for(const [n,h] of [[100,3],[100,6],[128,24],[300,3],[300,24],[1000,3],[1000,24]]) console.log(n,'players',h,'h a day: $'+monthCost(planned(n,h)).toFixed(2));
  console.log('128 at the 30-a-second flood limit all month: $'+monthCost(planned(128,24,8,30)).toFixed(2));
});
