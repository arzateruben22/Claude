// No external identity, credentials, web origin or network service.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import { startVerifiedClub } from '../server/club/local.mjs';

export function fixture(size=4) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const issuer = 'https://accounts.example.invalid', code = 'LOT-57', venue = 'lot57';
  const members = Array.from({length:size},(_,alias)=>({subject:randomUUID(),alias,code,allowed13Plus:true}));
  let club, time = Date.UTC(2026,11,13);
  const now = () => time;
  async function start(options={},html='') {
    club = await startVerifiedClub(html,{issuer,publicKey,members,now,...options});
    return club;
  }
  function grant(i, patch={}, signingKey=privateKey) {
    const claims = {iss:issuer, sub:members[i].subject, aud:'oc-ultra/lot57', iat:time, exp:time+300000,
      jti:randomUUID(), allowed13Plus:true, ...patch};
    const input = 'oc57v1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
    return input+'.'+sign(null,Buffer.from(input),signingKey).toString('base64url');
  }
  async function call(key,action,body={}) {
    const r = await fetch(club.origin+'/__club/'+action, {
      method:'POST', headers:{Origin:club.origin,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(body),
    });
    if (r.status === 403) return false;
    assert.equal(r.status,200);
    return r.json();
  }
  const join = (token, extra={})=>call(token,'join',{code,venue,...extra});
  const enter = async i=> {
    const {ticket} = await join(grant(i));
    const opened = await call(ticket,'open');
    assert.equal(opened.alias,i);
    return opened.session;
  };
  return {start,grant,join,call,enter,now,advance:ms=>time+=ms,members,issuer};
}

if (import.meta.main) {
  const {start,grant,join,call,enter,now,advance,members} = fixture();
  await assert.rejects(start({publicKey:null}),/public key/);
  await assert.rejects(start({members:[members[0],members[0]]}),/Duplicate/);
  const deniedRoster = await start({members:[{...members[0],allowed13Plus:false}]});
  try { assert.equal(await join(grant(0)),false); } finally { await deniedRoster.close(); }
  const club = await start();
  try {
    assert.equal('provision' in club,false);
    const unsigned = randomUUID();
    const foreign = generateKeyPairSync('ed25519').privateKey;
    const expired = now()-1000;
    const denied = [unsigned, grant(0,{},foreign), grant(0,{sub:randomUUID()}), grant(0,{aud:'store'}),
      grant(0,{iss:'untrusted'}), grant(0,{iat:expired,exp:now()}), grant(0,{iat:now()+1}),
      grant(0,{exp:now()+300001}), grant(0,{allowed13Plus:'true'}), grant(0,{allowed13Plus:false}),
      grant(0,{allowed13Plus:undefined}), grant(0,{jti:undefined}), grant(0,{sub:members[0].subject+'x'})];
    for (const token of denied) assert.equal(await join(token,{allowed13Plus:true}),false);
    const one = grant(0,{alias:7,verifiedMileMs:15000});
    assert.equal(await join(one,{code:'ELSEWHERE'}),false);
    const pair = await Promise.all([join(one),join(one)]);
    assert.equal(pair.filter(Boolean).length,1);
    const {ticket} = pair.find(Boolean);
    const {session,alias} = await call(ticket,'open');
    assert.equal(alias,0);
    assert.equal(await call(ticket,'open'),false);
    const other = await enter(1);
    const view = await call(other,'sync',{bay:0});
    assert.equal(view.rows.length,1);
    assert.equal(view.rows[0].mileMs,undefined);
    for (const secret of [one,session,ticket,...members.map(m=>m.subject)]) assert(!JSON.stringify(view).includes(secret));
    console.log('PASS pinned issuer, 13 invalid grants denied, server membership, one-use admission and room ticket, private identity');
    const short = await join(grant(2,{exp:now()+5000}));
    const shortSession = await call((await join(grant(3,{exp:now()+5000}))).ticket,'open');
    advance(4000);
    assert.ok(await call(shortSession.session,'sync',{bay:0}));
    advance(1000);
    assert.equal(await call(shortSession.session,'sync',{bay:0}),false);
    assert.equal(await call(short.ticket,'open'),false);
    console.log('PASS credentials expire outstanding tickets and active sessions even with fresh activity');
  } finally { await club.close(); }
}
