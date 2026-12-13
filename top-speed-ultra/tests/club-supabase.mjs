// Synthetic Supabase-shaped access tokens. Web Crypto signs, Node's crypto
// verifies, and only the resulting Club grant goes to the loopback host.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, subtle } from 'node:crypto';
import { supabaseClubIssuer } from '../server/club/supabase.mjs';
import { fixture } from './club-authority.mjs';

const {issuer,now,advance,start,join,call,members} = fixture();
const authIssuer = 'https://project.example.invalid/auth/v1';
const {publicKey,privateKey} = generateKeyPairSync('ed25519');
async function keypair() {
  const pair = await subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const jwk = await subtle.exportKey('jwk',pair.publicKey);
  return {privateKey:pair.privateKey,key:{...jwk,kid:randomUUID(),alg:'ES256',use:'sig'}};
}
const old = await keypair(), current = await keypair();
const subject = members[0].subject, sessionId = randomUUID(), iat = now()/1000;
const approval = {subject,sessionId,active:true,allowed13Plus:true,lot57:true,suspended:false,until:now()+600000};
let calls = 0, record = approval;
const policy = (id,session)=>{
  calls++;
  return id === subject && session === sessionId ? record : null;
};
const options = {authIssuer,jwks:{keys:[old.key,current.key]},issuer,privateKey,now,policy};
const issue = supabaseClubIssuer(options);
const encode = value=>Buffer.from(JSON.stringify(value)).toString('base64url');
async function token(patch={},header={},pair=current) {
  const h = encode({typ:'JWT',alg:'ES256',kid:pair.key.kid,...header});
  const p = encode({iss:authIssuer,aud:'authenticated',role:'authenticated',is_anonymous:false,
    sub:subject,session_id:sessionId,iat,exp:iat+3600,user_metadata:{allowed13Plus:true,alias:7},...patch});
  const input = h+'.'+p;
  const sig = await subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,Buffer.from(input));
  return input+'.'+Buffer.from(sig).toString('base64url');
}
const read = grant=>JSON.parse(Buffer.from(grant.split('.')[1],'base64url'));

for (const authIssuer of ['http://project.example.invalid/auth/v1',options.authIssuer+'?redirect=1'])
  assert.throws(()=>supabaseClubIssuer({...options,authIssuer}));
for (const keys of [[],[old.key,old.key],...[{alg:'HS256'},{crv:'P-384'},{use:'enc'},{d:''},
  {key_ops:['sign']},{kid:''},{x:'x'}].map(change=>[{...current.key,...change}])])
  assert.throws(()=>supabaseClubIssuer({...options,jwks:{keys}}));
assert.throws(()=>supabaseClubIssuer({...options,policy:null}));
const valid = await token(), [head,body,sig] = valid.split('.');
const malformed = [valid+'=',valid+'.extra','x'.repeat(16385),head+'.'+body+'.'+sig.slice(1),
  head+'.'+encode({sub:subject})+'.'+sig,head+'.'+body+'=.'+sig,
  await token({},{kid:old.key.kid})];
const headers = [{alg:'none'},{alg:'HS256'},{typ:'at+jwt'},{kid:undefined},{kid:randomUUID()},
  {jwk:current.key},{jku:'https://untrusted.invalid/'},{crit:['b64'],b64:false}];
const claims = [{iss:issuer},{aud:['authenticated']},{aud:'other'},{role:'anon'},{role:'service_role'},
  {is_anonymous:true},{is_anonymous:undefined},{sub:'guest'},{session_id:undefined},{session_id:'bad'},
  {iat:iat+1},{iat:undefined},{exp:iat},{exp:undefined},{exp:String(iat+60)},{exp:Number.MAX_SAFE_INTEGER},
  {nbf:iat+1},{nbf:null}];
for (const value of malformed) assert.equal(await issue(value),null);
for (const patch of headers) assert.equal(await issue(await token({},patch)),null);
for (const patch of claims) assert.equal(await issue(await token(patch)),null);
assert.equal(calls,0);
console.log('PASS',malformed.length+headers.length+claims.length,'invalid tokens refused before policy lookup');
const previous = await token({},{},old);
assert(await issue(previous));
const rotated = supabaseClubIssuer({...options,jwks:{keys:[current.key]}});
assert.equal(await rotated(previous),null);
assert(await rotated(valid));
console.log('PASS overlapping pins accept both signing keys and withdrawing a key rejects its tokens');

for (const patch of [{sessionId:randomUUID()},{sessionId:undefined},{subject:randomUUID()},
  {active:false},{active:undefined},{allowed13Plus:false},{lot57:false},{suspended:true},
  {until:now()},{until:String(now()+5000)}]) {
  record = {...approval,...patch};
  assert.equal(await issue(valid),null);
}
assert.equal(await issue(await token({session_id:randomUUID()})),null);
assert.equal(await supabaseClubIssuer({...options,policy:()=>{throw Error();}})(valid),null);
const slow = supabaseClubIssuer({...options,policy:()=>{ advance(1000); return approval; }});
assert.equal(await slow(await token({exp:iat+1})),null);
console.log('PASS subject, live session, independent eligibility, policy outage and token expiry during lookup');

const club = await start({publicKey});
try {
  const poll = session=>call(session,'sync',{bay:0});
  const enter = async grant=>call((await join(grant)).ticket,'open');
  record = {...approval,until:now()+10000};
  assert.equal(read(await issue(valid)).exp,record.until);
  record = approval;
  assert.equal(read(await issue(valid)).exp,now()+300000);
  const short = await issue(await token({nbf:iat,exp:iat+4}));
  const grant = read(short);
  assert.equal(grant.exp,(iat+4)*1000);
  assert.deepEqual(Object.keys(grant).sort(),['allowed13Plus','aud','exp','iat','iss','jti','sub']);
  assert.equal(grant.sub,subject);
  const first = await enter(short);
  assert.equal(first.alias,0);
  assert.equal(await join(short),false);
  advance(2999);
  assert(await poll(first.session));
  advance(1);
  assert.equal(await poll(first.session),false);
  console.log('PASS one-use grant and active room expire at earliest of provider, policy or five-minute limit');

  const second = await enter(await issue(valid));
  const pending = await issue(valid);
  record = null; // trusted session registry marks the session closed before notifying the host
  assert(club.revoke(subject));
  advance(1);
  assert.equal(await poll(second.session),false);
  assert.equal(await join(pending),false);
  assert.equal(await issue(valid),null);
  const fresh = randomUUID();
  const renewed = supabaseClubIssuer({...options,policy:(id,sid)=>
    id===subject && sid===fresh ? {...approval,sessionId:fresh} : null});
  assert.equal(await renewed(valid),null);
  assert(await poll((await enter(await renewed(await token({session_id:fresh})))).session));
  console.log('PASS sign-out stops session, unused grant and reissue, fresh authorized login succeeds');
} finally { await club.close(); }
