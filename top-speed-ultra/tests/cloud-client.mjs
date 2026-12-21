// No credentials or network. Exercise the same PKCE, Apple nonce and refresh
// paths used by the configured client, with disposable in-memory responses.
import {build} from 'esbuild';
import {webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
class Store extends Map {
  getItem(k){return this.get(k)||null}
  setItem(k,v){this.set(k,v)}
  removeItem(k){this.delete(k)}
}
for(const ios of [false,true]){
  const {outputFiles}=await build({entryPoints:['src/ultra/cloudAuth.ts'],define:{__IOS_APP__:String(ios),'import.meta.env':JSON.stringify({
    VITE_OC_CLOUD_SANDBOX:'true',VITE_SUPABASE_URL:'https://test.supabase.co',VITE_SUPABASE_ANON_KEY:'fixture'})},bundle:true,write:false,format:'iife',globalName:'auth'});
  const calls=[],localStorage=new Store(),sessionStorage=new Store();
  let assigned,challenge,nonce,refresh=0;
  const location={origin:'https://game.invalid',pathname:'/play',protocol:'https:',search:'',assign:url=>{assigned=new URL(url)}};
  const ctx={Event,EventTarget,location,history:{replaceState(){location.search=''}},window:{webkit:{messageHandlers:{
    ocAppleSignIn:{postMessage:async body=>{nonce=body.nonce;return {idToken:'synthetic'}}}
  }}},crypto:webcrypto,localStorage,sessionStorage,URL,URLSearchParams,btoa,TextEncoder,AbortController,setTimeout,clearTimeout,
    fetch:async(url,opt)=>{
      const body=opt.body?JSON.parse(opt.body):null;
      calls.push(url);
      let r={};
      if(url.includes('/otp'))challenge=body.code_challenge;
      if(url.includes('/token?')){
        if(url.includes('pkce')){
          assert.equal(body.auth_code,'test-code');
          const digest=await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(body.code_verifier));
          assert.equal(Buffer.from(digest).toString('base64url'),challenge);
        }
        if(url.includes('id_token')){assert.ok(nonce.length>32);assert.equal(body.nonce,nonce);assert.equal(body.provider,'apple');}
        if(url.includes('grant_type=refresh'))refresh++;
        r={access_token:'test',refresh_token:'fixture',expires_in:refresh?3600:10};
      }
      if(url.endsWith('/user'))r={id:'id-1'};
      if(url.includes('/functions/'))assert.equal(opt.headers.Authorization,'Bearer test');
      return {ok:true,json:async()=>r};
    }};
  runInNewContext(outputFiles[0].text,ctx);
  const auth=ctx.auth;
  await assert.rejects(auth.connect('apple'));
  assert.equal(calls.length,0);
  localStorage.setItem('ocu.store.age',JSON.stringify({ok13:true}));
  if(ios){assert.equal(await auth.connect('apple'),true);}
  else{
    await auth.connect('apple');
    assert.equal(assigned.searchParams.get('provider'),'apple');
    assert.equal(assigned.searchParams.get('code_challenge_method'),'s256');
    await auth.connect('email','test@example.invalid');
    location.search='?ocu_auth=return&code=test-code';
    await auth.resumeAccount();
    assert.equal(location.search,'');
  }
  assert.equal(auth.accountId(),'id-1');
  await Promise.all([auth.cloudCall('ultra-wallet',{op:'read'}),auth.cloudCall('ultra-wallet',{op:'load'})]);
  assert.equal(refresh,1);
  assert.ok(![...localStorage.keys()].some(k=>k.includes('session')));
  auth.disconnect();
  assert.equal(auth.accountId(),'');
  await assert.rejects(auth.cloudCall('ultra-wallet',{op:'read'}));
}
console.log('PASS age and session gates, email PKCE, Apple web and native nonce, single refresh and sign-out');
