// In-process provider stand-in. No project URL, service key or remote call.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { clubIssuer } from '../server/club/issuer.mjs';
import { fixture } from './club-authority.mjs';

const {start,now,advance,join,call,members,issuer} = fixture();
const {publicKey,privateKey} = generateKeyPairSync('ed25519');
const token = randomUUID(), id = members[0].subject;
const record = {subject:id,allowed13Plus:true,lot57:true,suspended:false,until:now()+9000};
let calls = 0;
const auth = {getUser: async value=>{
  if (value === 'outage') throw Error('No provider');
  return {
    error:value === 'expired' ? {status:403} : null,
    data:{user:{
      id:value === token || value === 'expired' || value === 'guest' ? id : 'unknown',
      is_anonymous:value === 'guest',user_metadata:{is_13_plus:true,lot57:true,alias:7},
    }},
  };
}};
const policy = async subject=>{calls++;assert.equal(subject,id);return record;};
const options = {issuer,privateKey,auth,policy,now};
const issue = clubIssuer(options);
const club = await start({publicKey});
try {
  for (const value of [null,'','unknown','expired','guest','outage']) assert.equal(await issue(value),null);
  assert.equal(calls,0);
  for (const patch of [{allowed13Plus:false},{allowed13Plus:undefined},{subject:randomUUID()},
    {lot57:false},{suspended:true},{suspended:undefined},{until:now()}]) {
    assert.equal(await clubIssuer({...options,policy:async()=>({...record,...patch})})(token),null);
  }
  assert.equal(await clubIssuer({...options,policy:async()=>{throw Error('No policy');}})(token),null);
  console.log('PASS unavailable, anonymous or expired sign-in and absent, expired or mismatched eligibility denied');
  assert.equal(await join(token),false);
  const grant = await issue(token);
  const claims = JSON.parse(Buffer.from(grant.split('.')[1],'base64url'));
  assert.equal(claims.exp,record.until);
  assert.equal(claims.sub,id);
  assert(!JSON.stringify(claims).includes(token));
  assert(!('user_metadata' in claims));
  const {ticket} = await join(grant);
  const {session,alias} = await call(ticket,'open');
  assert.equal(alias,0);
  assert(await call(session,'sync',{bay:0}));
  advance(9000);
  assert.equal(await call(session,'sync',{bay:0}),false);
  assert.equal(await issue(token),null);
  console.log('PASS server-fetched identity, independent eligibility, minimal subject grant and policy expiry enforced by the room');

  // A positive decision read before sign-out may reach the issuer afterward.
  const started = Promise.withResolvers(), pending = Promise.withResolvers();
  const waiting = clubIssuer({...options,policy:()=>{
    started.resolve();
    return pending.promise;
  }})(token);
  await started.promise;
  advance(100);
  assert(club.revoke(id));
  advance(100);
  pending.resolve({...record,until:now()+9000});
  const stale = await waiting;
  assert(stale && !await join(stale));
  const delayed = ms=>clubIssuer({...options,policy:()=>{
    advance(ms);
    return {...record,until:now()+9000};
  }})(token);
  assert(await join(await delayed(20)));
  assert.equal(await delayed(300000),null);
  console.log('PASS sign-out also rejects in-flight admissions and slow checks cannot extend a grant');
} finally { await club.close(); }
