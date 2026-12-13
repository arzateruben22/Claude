// Run on Node 24. All runners use the same loopback routes as the opt-in Club client.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startClub } from '../server/club/local.mjs';

let clock = 0;
const club = await startClub('',()=>clock), { origin } = club;
const code = 'LOT-57', venue = 'lot57';
const account = (alias,opts={})=>club.provision({code,alias,allowed13Plus:true,...opts});
async function call(key,action,body={},source=origin) {
  const response = await fetch(origin+'/__club/'+action,{
    method:'POST', headers:{ Origin:source, Authorization:'Bearer '+key, 'Content-Type':'application/json' },
    body:JSON.stringify(body),
  });
  if (response.status === 403) return false;
  assert.equal(response.status,200);
  return response.json();
}
async function enter(key,room=code) {
  const { ticket } = await call(key,'join',{venue,code:room});
  return (await call(ticket,'open')).session;
}
const sync = (k,bay=0)=>call(k,'sync',{bay});
try {
  const a = account(0), b = account(1,{verifiedMileMs:45210});
  const child = account(2,{allowed13Plus:false}), other = account(3,{code:'OTHER'});
  const claims = {venue,code,allowed13Plus:true,alias:2,mileMs:16000};
  for (const key of [randomUUID(),child,other]) assert.equal(await call(key,'join',claims),false);
  assert.equal(await call(a,'join',claims,'https://example.invalid'),false);
  assert.equal(await call(a,'join',{...claims,venue:'outside'}),false);
  const expired = await call(a,'join',claims);
  clock += 60000;
  assert.equal(await call(expired.ticket,'open'),false);
  const fresh = await call(a,'join',claims);
  const A = await call(fresh.ticket,'open');
  assert.equal(A.alias,0);
  assert.equal(await call(fresh.ticket,'open'),false);
  assert.equal(await call(a,'sync',{bay:0}),false);
  const B = await enter(b), C = await enter(other,'OTHER');
  const listing = await sync(A.session), sid = listing.present[0].sid;
  assert.deepEqual(listing.rows.map(r=>[r.alias,r.mileMs]),[[1,45210]]);
  for (const secret of [a,b,B,C,code]) assert.ok(!JSON.stringify(listing).includes(secret));
  assert.equal(await call(A.session,'score',{mileMs:16000}),false);
  assert.equal(await call(A.session,'signal',{voice:true}),false);
  assert.equal(await sync(A.session,-1),false);
  console.log('PASS admission, age, origin, room boundary, ticket expiry and replay, server aliases and scores, no voice');

  const back = (await sync(B,1)).rows[0];
  assert.equal(back.mileMs,undefined);
  for (const text of ['Free text','555-123-4567','https://example.invalid','Hello!\n'])
    assert.equal(await call(A.session,'text',{text}),false);
  assert.ok(await call(A.session,'text',{text:'Hello!',from:B,handle:'forged'}));
  assert.equal(await call(A.session,'text',{text:'Nice car!'}),false);
  assert.deepEqual((await sync(B,1)).lines,[{sid:back.sid,text:'Hello!'}]);
  assert.deepEqual((await sync(C)).lines,[]);
  await sync(B,2);
  clock += 610;
  await call(A.session,'text',{text:'Good race!',bay:2});
  assert.deepEqual((await sync(B)).lines,[]);
  clock += 610;
  await call(A.session,'text',{text:'Good race!'});
  assert.deepEqual((await sync(B,2)).lines,[]);
  console.log('PASS phrase allowlist, sender identity, throttle, delivery at 20 m and suppression at 40 m on send and receive');

  assert.equal(await call(B,'request',{sid}),false);
  assert.ok(await call(A.session,'request',{sid}));
  const pending = (await sync(B)).rows[0];
  assert.equal(pending.incoming,true);
  assert.equal(pending.mutual,false);
  assert.ok(await call(B,'request',{sid:back.sid}));
  assert.equal((await sync(A.session)).rows[0].mutual,true);
  const again = await enter(a);
  assert.equal(await sync(A.session),false);
  const friend = (await sync(again)).rows[0];
  assert.notEqual(friend.sid,sid);
  assert.equal(friend.mutual,true);
  assert.ok(await call(again,'remove',{sid:friend.sid}));
  assert.equal((await sync(B)).rows[0].incoming,false);
  assert.equal(await call(B,'report',{sid:back.sid,why:'other'}),false);
  for (let i=0;i<2;i++) assert.ok(await call(again,'report',{sid:friend.sid,why:'safety'}));
  assert.equal(club.reports.size,1);
  clock+=2000;
  await call(B,'text',{text:'Hello!'});
  assert.ok(await call(again,'block',{sid:friend.sid}));
  assert.deepEqual(await sync(B),{rows:[],present:[],lines:[],hidden:[back.sid]});
  assert.deepEqual((await sync(again)).lines,[]);
  assert.equal(await call(B,'request',{sid:back.sid}),false);
  const rejoined = await enter(b);
  assert.deepEqual((await sync(rejoined)).rows,[]);
  assert.deepEqual((await sync(again)).present,[]);
  assert.deepEqual((await sync(again)).rows,[]);
  const {ticket:outstanding} = await call(b,'join',claims);
  const [caseId] = club.reports.keys();
  assert.equal(await call(rejoined,'review',{caseId,decision:'dismiss'}),false);
  assert.equal(club.review(randomUUID(),'suspend'),false);
  assert.ok(club.review(caseId,'suspend'));
  assert.equal(club.review(caseId,'dismiss'),false);
  assert.equal(club.reports.get(caseId).status,'suspended');
  assert.equal(await call(outstanding,'open'),false);
  assert.equal(await sync(rejoined),false);
  assert.equal(await call(b,'join',claims),false);
  console.log('PASS mutual approval, removal, account blocks across reconnect, queued messages, deduplicated reports, private case review and ticket revocation');

  const crowd = await Promise.all(Array.from({length:16},(_,i)=>enter(account(i%8))));
  assert.equal(crowd.filter(Boolean).length,15);
  assert.equal((await sync(again)).present.length,15);
  await call(again,'leave');
  assert.equal(await sync(again),false);
  assert.ok(await enter(account(0)));
  clock+=30000;
  assert.equal(await sync(crowd.find(Boolean)),false);
  console.log('PASS private 16-person cap, leave and idle expiry');
} finally {
  await club.close();
}
