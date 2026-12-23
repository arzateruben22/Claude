import {ageState} from '../store/account';
import {IOS_APP} from '../platform';
import {CONFIG} from '../store/config';

type Session={id:string;token:string;refresh:string;until:number};
type Pair={access_token:string;refresh_token:string;expires_in:number};
const env=import.meta.env||{};
const endpoint=String(env.VITE_SUPABASE_URL||'').replace(/\/+$/,'');
const apiKey=String(env.VITE_SUPABASE_ANON_KEY||'');
// Authentication and checkout have independent switches. A test account
// from the existing offline Store is never treated as a Supabase identity.
export const cloudEnabled=!CONFIG.live && env.VITE_OC_CLOUD_SANDBOX==='true' &&
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(endpoint) && !!apiKey;
const KEY='ocu.connected.session.'+endpoint;
const verifierKey=KEY+'.challenge', deletionKey=KEY+'.deletion';
let session:Session|null=null,epoch=0;
let refreshing:Promise<Session>|undefined;
const canUse=()=>cloudEnabled&&ageState()==='ok';
export const accountId=()=>canUse()?session?.id||'':'';
export function assertAccount(id:string){
  if(!id||id!==accountId())throw new Error('Account changed. Sign in and try again.');
}
function nonce(){
  const b=crypto.getRandomValues(new Uint8Array(32));
  return base64(b);
}
function base64(bytes:Uint8Array){
  return btoa(String.fromCharCode(...bytes)).split('+').join('-').split('/').join('_').replace(/=+$/,'');
}
async function request<T>(path:string,body?:object,token='',publicRead=false,prefer=''):Promise<T>{
  if(!(publicRead?cloudEnabled:canUse()))throw new Error('Cloud is unavailable for this account.');
  const control=new AbortController(), timer=setTimeout(()=>control.abort(),(body as {op?:string})?.op==='delete'?30000:18000);
  try{
    const r=await fetch(endpoint+path,{method:body?'POST':'GET',headers:{
      apikey:apiKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(prefer?{Prefer:prefer}:{})
    },body:body?JSON.stringify(body):undefined,signal:control.signal,credentials:'omit',redirect:'error'});
    const payload=await r.json().catch(()=>null);
    if(!r.ok){
      if(r.status===401)throw new Error('Please sign in again.');
      if(r.status===409)throw new Error('Newer data exists. Review the latest version and retry.');
      throw new Error(typeof payload?.error==='string'?payload.error.slice(0,140):'Request declined. Check your account and try again.');
    }
    return payload as T;
  }finally{clearTimeout(timer);}
}
async function accept(t:Pair,attempt:number,expected=''){
  if(!t?.access_token || !t.refresh_token || !Number.isFinite(t.expires_in))throw new Error('Sign-in was incomplete.');
  const user=await request<{id:string}>('/auth/v1/user',undefined,t.access_token);
  if(!user.id||attempt!==epoch||(expected&&user.id!==expected))throw new Error('Account changed. Try again.');
  const s={id:user.id,token:t.access_token,refresh:t.refresh_token,until:Date.now()+t.expires_in*1000};
  sessionStorage.setItem(KEY,JSON.stringify(s));
  session=s;
  return s;
}
async function token(){
  const id=accountId();assertAccount(id);
  const s=session!;
  if(s.until-Date.now()>60000)return s.token;
  if(!refreshing){
    const attempt=epoch;
    refreshing=request<Pair>('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh})
      .then(t=>accept(t,attempt,id)).finally(()=>{refreshing=undefined;});
  }
  const pair=await refreshing;
  assertAccount(id);return pair.token;
}
export async function cloudCall<T>(service:'ultra-wallet'|'ultra-showcase',body:Record<string,unknown>):Promise<T>{
  if(service==='ultra-showcase'&&body.op==='public'){
    return request<T>('/functions/v1/ultra-showcase',{op:'public',token:body.token},'',true);
  }
  const id=accountId(), t=await token();
  assertAccount(id);
  const out=await request<T>('/functions/v1/'+service,body,t);
  assertAccount(id);return out;
}
// The store's own function (create-checkout) says no in words, with a code: its
// reply as it came. Null: it did not answer.
export async function storeCall<T>(body:Record<string,unknown>):Promise<{ok:boolean;status:number;data:T}|null>{
  const id=accountId(), t=await token();
  assertAccount(id);
  try{
    const r=await fetch(endpoint+'/functions/v1/create-checkout',{method:'POST',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000),
      headers:{apikey:apiKey,'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify(body)});
    return {ok:r.ok,status:r.status,data:await r.json() as T};
  }catch{return null;}
}
// The checkout asks the account's profile whether the player is 13 or over. The
// answer to the age question, never the date.
export async function sayAge(){
  const id=accountId(), t=await token();
  assertAccount(id);
  await request('/rest/v1/profiles?on_conflict=id',{id,is_13_plus:true},t,false,'resolution=merge-duplicates,return=minimal');
}
// This account's own rows (row-level security), read only.
export async function readOwn<T>(path:string):Promise<T>{
  const id=accountId(), t=await token();
  assertAccount(id);
  const rows=await request<T>('/rest/v1/'+path,undefined,t);
  assertAccount(id);return rows;
}
export async function recordMetric(stage:string,product:string){
  const t=await token();
  await request('/rest/v1/rpc/ultra_metric',{p_stage:stage,p_product:product},t);
}
export async function connect(provider:'apple'|'email',email=''){
  if(!canUse())throw new Error('Complete the age check before sign-in.');
  const attempt=++epoch;
  const verifier=nonce();
  if(IOS_APP&&provider==='apple'){
    type Native={webkit?:{messageHandlers?:{ocAppleSignIn?:{postMessage(arg:{nonce:string}):Promise<{idToken:string}>}}}};
    const native=(window as Native).webkit?.messageHandlers?.ocAppleSignIn;
    if(!native)throw new Error('Sign in with Apple requires the native app.');
    const {idToken}=await native.postMessage({nonce:verifier});
    const pair=await request<Pair>('/auth/v1/token?grant_type=id_token',{provider:'apple',id_token:idToken,nonce:verifier});
    await accept(pair,attempt);
    return true;
  }
  if(location.protocol!=='https:')throw new Error('Open the HTTPS game site to sign in.');
  const challenge=base64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const back=location.origin+location.pathname+'?ocu_auth=return';
  sessionStorage.setItem(verifierKey,JSON.stringify({verifier,until:Date.now()+3600000}));
  const params=new URLSearchParams({redirect_to:back,code_challenge:challenge,code_challenge_method:'s256'});
  if(provider==='apple'){
    params.set('provider','apple');
    location.assign(endpoint+'/auth/v1/authorize?'+params);
  }else{
    await request('/auth/v1/otp?redirect_to='+encodeURIComponent(back),{email:email.trim(),create_user:true,code_challenge:challenge,code_challenge_method:'s256'});
  }
  return false;
}

async function finishDeletion(id:string,proof:Record<string,string>){
  assertAccount(id);
  const response=await cloudCall<{deleted:boolean}>('ultra-wallet',{op:'delete',confirm:'DELETE',...proof});
  if(!response?.deleted)throw new Error('Account deletion was not confirmed. Try again.');
  try{localStorage.removeItem('ocu.metrics.opt.'+id);localStorage.removeItem('ocu.store.deferred.'+id);}catch{ /* No session survives a completed deletion. */ }
  disconnect();
  return true;
}

// Called only after the second, explicit in-app confirmation. An Apple user
// grants a new, single-use code for revocation. It never enters storage.
export async function requestDeletion(){
  const id=accountId();
  const u=await request<{id:string;identities?:{provider:string}[];app_metadata?:{providers?:string[]}}>('/auth/v1/user',undefined,await token());
  assertAccount(id);
  if(id!==u.id)throw new Error('Account changed. Sign in again.');
  if(!u.identities?.some(i=>i.provider==='apple')&&!u.app_metadata?.providers?.includes('apple'))return finishDeletion(id,{});
  const raw=nonce();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  const appleNonce=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(IOS_APP){
    type Native={webkit?:{messageHandlers?:{ocAppleSignIn?:{postMessage(arg:{nonce:string;purpose:string}):Promise<{code?:string}>}}}};
    const bridge=(window as Native).webkit?.messageHandlers?.ocAppleSignIn;
    const code=(await bridge?.postMessage({nonce:raw,purpose:'delete'}))?.code;
    if(!code)throw new Error('Confirm your Apple ID to delete the account.');
    return finishDeletion(id,{applePlatform:'ios',appleCode:code,appleNonce});
  }
  const service=env.VITE_OC_APPLE_WEB_ID;
  if(!service||location.protocol!=='https:')throw new Error('To confirm Apple account deletion, use the connected iPhone app.');
  const state='ocu-delete-'+nonce();
  sessionStorage.setItem(deletionKey,JSON.stringify({id,state,appleNonce,until:Date.now()+300000}));
  const query=new URLSearchParams({client_id:service,redirect_uri:location.origin+location.pathname,response_type:'code',
    response_mode:'query',state,nonce:appleNonce});
  location.assign('https://appleid.apple.com/auth/authorize?'+query);
  return false;
}

export async function resumeAccount(){
  if(!canUse())return;
  const q=new URLSearchParams(location.search),code=q.get('code');
  const deleting=q.get('state')?.startsWith('ocu-delete-');
  if(deleting)history.replaceState(null,'',location.pathname);
  if(!deleting&&q.get('ocu_auth')==='return'){
    history.replaceState(null,'',location.pathname);
    const saved=JSON.parse(sessionStorage.getItem(verifierKey)||'null');
    sessionStorage.removeItem(verifierKey);
    if(!code||!saved?.verifier||saved.until<Date.now())throw new Error('Return in the same tab, or request a fresh sign-in link.');
    const attempt=++epoch;
    const pair=await request<Pair>('/auth/v1/token?grant_type=pkce',{auth_code:code,code_verifier:saved.verifier});
    await accept(pair,attempt);
  }else{
    const prev=JSON.parse(sessionStorage.getItem(KEY)||'null');
    if(prev?.id && prev.token && prev.refresh){
      session=prev;
      try{await token();}catch{session=null;throw new Error('Cloud unavailable. Your offline save is intact.');}
    }
    if(deleting){
      const pending=JSON.parse(sessionStorage.getItem(deletionKey)||'null');
      sessionStorage.removeItem(deletionKey);
      if(!pending||!code||pending.id!==accountId()||pending.state!==q.get('state')||pending.until<Date.now())
        throw new Error('Account deletion cancelled. Confirm again to continue.');
      return finishDeletion(pending.id,{applePlatform:'web',appleCode:code,appleNonce:pending.appleNonce});
    }
  }
}
export function disconnect(){
  const old=session;
  epoch++;session=null;
  sessionStorage.removeItem(KEY);sessionStorage.removeItem(verifierKey);sessionStorage.removeItem(deletionKey);
  if(old)void request('/auth/v1/logout?scope=local',{},old.token).catch(()=>{});
}
