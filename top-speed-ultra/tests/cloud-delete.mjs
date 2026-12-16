// No credentials, server or Apple account. Exercise the bearer-protected
// handler, real client request flow and deletion order with in-memory services.
import assert from 'node:assert/strict';
import {webcrypto,randomUUID,createHash} from 'node:crypto';
import {build} from 'esbuild';
import {runInNewContext} from 'node:vm';
import {handleUltra} from '../server/supabase/functions/_shared/ultra.ts';
const id=randomUUID(),other=randomUUID(),url='https://example.supabase.co',secret=randomUUID(),bearer=randomUUID();
const env={SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:secret,SUPABASE_ANON_KEY:'fixture',
  OC_APPLE_IOS_SECRET:randomUUID(),OC_APPLE_WEB_ID:'test-web',OC_APPLE_WEB_SECRET:randomUUID(),
  OC_APPLE_WEB_REDIRECT:'https://example.invalid/play'};
globalThis.Deno={env:{get:k=>env[k]}};
const events=[];
let apple=true,revoked=true,subject='test-subject',nonce='a'.repeat(64),customer='test-subject';
const json=payload=>Response.json(payload);
function user(){
  return {id,identities:apple?[{provider:'apple',identity_data:{sub:customer}}]:[{provider:'email'}]};
}
const run=(body,authenticated=true)=>handleUltra(new Request(url+'/functions/v1/ultra-wallet',{
  method:'POST',headers:authenticated?{Authorization:'Bearer '+bearer}:{},body:JSON.stringify(body)
}),()=>{throw Error('Unrelated payment operation')});
globalThis.fetch=async(path,options)=>{
  if(path===url+'/auth/v1/user'){
    assert.equal(options.headers.Authorization,'Bearer '+bearer);
    return json(user());
  }
  if(path===url+'/auth/v1/admin/users/'+id){
    assert.equal(options.headers.apikey,secret);
    events.push(options.method);
    return json(user());
  }
  const form=options.body;
  const web=form.get('client_id')==='test-web';
  assert.equal(form.get('client_secret'),env[web?'OC_APPLE_WEB_SECRET':'OC_APPLE_IOS_SECRET']);
  if(path==='https://appleid.apple.com/auth/token'){
    events.push('exchange');
    assert.equal(form.get('grant_type'),'authorization_code');
    if(web)assert.equal(form.get('redirect_uri'),env.OC_APPLE_WEB_REDIRECT);
    const claims={iss:'https://appleid.apple.com',aud:form.get('client_id'),sub:subject,nonce,exp:Math.floor(Date.now()/1000)+900};
    return json({refresh_token:'ephemeral',id_token:'header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.fixture'});
  }
  assert.equal(path,'https://appleid.apple.com/auth/revoke');
  assert.equal(form.get('token'),'ephemeral');
  events.push('revoke');
  return new Response(null,{status:revoked?200:503});
};
const base={op:'delete',user_id:other,confirm:'DELETE'};
assert.equal((await run(base,false)).status,401);
assert.equal((await run({...base,confirm:'NO'})).ok,false);
assert.deepEqual(events,[]);
assert.equal((await run(base)).ok,false);
assert.deepEqual(events.splice(0),['GET']);
const signed={...base,appleCode:'temporary',applePlatform:'ios',appleNonce:nonce};
subject='other';
assert.equal((await run(signed)).ok,false);
assert.deepEqual(events.splice(0),['GET','exchange']);
subject=customer;
assert.equal((await run({...signed,appleNonce:'b'.repeat(64)})).ok,false);
assert.deepEqual(events.splice(0),['GET','exchange']);
revoked=false;
assert.equal((await run(signed)).ok,false);
assert.deepEqual(events.splice(0),['GET','exchange','revoke']);
revoked=true;
apple=false;
assert.deepEqual(await (await run(base)).json(),{deleted:true});
assert.deepEqual(events.splice(0),['GET','DELETE']);
apple=true;
console.log('PASS bearer gate, authenticated user only, explicit confirmation, identity/nonce binding and abort on failed revocation');

class Store extends Map {
  getItem(k){return this.get(k)||null}
  setItem(k,v){this.set(k,v)}
  removeItem(k){this.delete(k)}
}
for(const ios of [true,false]){
  const {outputFiles}=await build({
    stdin:{contents:"export * from './src/ultra/cloudAuth';export * from './src/ultra/cloud';export * from './src/ultra/authority';",resolveDir:process.cwd()},
    define:{__IOS_APP__:String(ios),'import.meta.env':JSON.stringify({VITE_OC_APPLE_WEB_ID:env.OC_APPLE_WEB_ID,
      VITE_OC_CLOUD_SANDBOX:'true',VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:'fixture'})},
    bundle:true,write:false,format:'iife',globalName:'auth',
  });
  const localStorage=new Store(),sessionStorage=new Store(),window=new EventTarget();
  localStorage.setItem('ocu.store.age',JSON.stringify({ok13:true}));
  let redirected;
  window.webkit={messageHandlers:{ocAppleSignIn:{postMessage:async b=>{
    if(!b.purpose)return {idToken:'temporary'};
    assert.equal(b.purpose,'delete');
    nonce=createHash('sha256').update(b.nonce).digest('hex');
    return {code:'single-use'};
  }}}};
  const location={origin:'https://example.invalid',pathname:'/play',protocol:'https:',search:'',assign:u=>{redirected=new URL(u)}};
  const requests=[];
  const ctx={structuredClone,Event,EventTarget,window,localStorage,sessionStorage,URL,URLSearchParams,location,crypto:webcrypto,
    history:{replaceState(){location.search=''}},navigator:{},btoa,TextEncoder,AbortController,setTimeout,clearTimeout,
    fetch:async(path,options)=>{
      if(path.includes('/token?'))return json({access_token:bearer,refresh_token:randomUUID(),expires_in:3600});
      if(path.endsWith('/user'))return json(user());
      if(path.endsWith('/ultra-wallet')){
        const body=JSON.parse(options.body);
        requests.push(body.op);
        assert.equal(options.headers.Authorization,'Bearer '+bearer);
        if(body.op==='read')return json({ledger:{revision:1,gems:99},policy:{}});
        return run(body);
      }
      return json({});
    }};
  runInNewContext(outputFiles[0].text,ctx);
  const auth=ctx.auth;
  if(ios)await auth.signIn('apple');
  else{
    await auth.connect('apple');
    location.search='?ocu_auth=return&code=pkce';
    await auth.resumeAccount();
  }
  assert.equal(auth.accountId(),id);
  assert.equal(auth.authority(),null);
  auth.selectCloudWallet(true);
  const remote=auth.authority();
  await remote.read();
  const event={type:'event',event:'daily',id:'daily.fixture',revision:1};
  for(let i=0;i<2;i++)assert.equal((await remote.submit(event)).gems,99);
  assert.equal(JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).gems,5);
  assert.deepEqual(requests,['read']);
  auth.selectCloudWallet(false);
  assert.equal(auth.authority(),null);
  if(ios)assert.equal(await auth.removeAccount(),true);
  else{
    assert.equal(await auth.removeAccount(),false);
    location.search='?state=ocu-delete-incorrect&code=fixture';
    await assert.rejects(auth.resumeAccount(),/cancelled/);
    assert.deepEqual(events,[]);
    await auth.removeAccount();
    assert.equal(redirected.origin,'https://appleid.apple.com');
    const q=redirected.searchParams;
    nonce=q.get('nonce');
    location.search='?state='+q.get('state')+'&code=fixture';
    assert.equal(await auth.resumeAccount(),true);
    assert.equal(location.search,'');
  }
  assert.deepEqual(events.splice(0),['GET','exchange','revoke','DELETE']);
  assert.equal(auth.accountId(),'');
  assert.equal(JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')).gems,5);
}
console.log('PASS native and web Apple revocation before deletion, state checks, signed-in offline daily rewards and no guest transfer');
