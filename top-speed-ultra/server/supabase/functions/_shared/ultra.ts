// This module owns the service-key boundary. It never accepts client balances,
// attestation, dates, provider outcomes or account IDs. Use the same pure rules
// as the offline sandbox, with all test randomness and unsigned payments off.
import { cors, env, json, rest, userFrom } from './store.ts';
import { isAppleCar, settleApple, type CarAnswer } from './cars.ts';
import { deleteAccount } from './deletion.ts';
import { SETTINGS_V } from './settings-version.ts';
import {
  fresh, PRODUCTS, reconcile, reconcileRefund, TEMPESTA, transact,
  type Action, type Context, type Ledger,
} from './rules.ts';

type Policy = {age_band:number;country:string;disabled:NonNullable<Context['off']>};
type Verified = {review?:'price';id:string;originalId:string;product:string;purchaseAt:number;expiresAt?:number;revoked:boolean;
  car?:{cents:number;currency:string;test:boolean}};
type HoldReason='price'|'subscription'|'approval'|'delivery';
type WithHolds=Ledger & {held?:{id:string;product:string;at:number;status:'review';reason:HoldReason}[]};
type Verify = (signed:string,user:string)=>Promise<Verified>;
type Account = {user:string;ledger:Ledger;ctx:Context;policy?:Policy};
type Body = {op?:string;action?:Action;parentApproved?:boolean;agreed?:boolean;approval?:string;
  data?:unknown;revision?:number;signedTransactionInfo?:string};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAVE_LIMIT=192*1024;
const flags=['cases','checkout','pass','rewards','projects','social'] as const;
const stores=['tsu.profile','tsu.progress','tsu.settings'];
export class Refused extends Error {
  status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
function check(ok:unknown,status=400,message='Invalid request.'):asserts ok{
  if(!ok)throw new Refused(status,message);
}
function validRevision(revision:unknown):revision is number{
  return typeof revision==='number' && Number.isSafeInteger(revision) && revision>=0;
}
function validateAction(a?:Action):asserts a is Action{
  check(a && typeof a.id==='string' && /^[a-zA-Z0-9.:_-]{1,160}$/.test(a.id) && validRevision(a.revision));
  // Server-controlled prefixes like apple/ and refund/ cannot collide with caller keys.
  check(['event','found','payment','cases','open','dismiss','signIn','pin','buy','redeem','bundle','cash','equip'].includes(a.type));
  for(const [key,value] of Object.entries(a)){
    check(['type','id','revision',...(a.type==='found'?['from','gems']:['product','count','item','slot','event'])].includes(key));
    if(key!=='revision' && key!=='count' && key!=='gems')check(typeof value==='string' && value.length<=160);
  }
  if(['pin','buy','redeem','bundle','cash','equip'].includes(a.type))check('item' in a && typeof a.item==='string');
  if(a.type==='event')check(typeof a.event==='string');
  if(a.type==='found')check(typeof a.from==='string' && Number.isSafeInteger(a.gems) && a.gems>0);
}
function validSave(data:unknown){
  if(!data || typeof data!=='object' || Array.isArray(data))return false;
  const entries=Object.entries(data);
  if(!entries.length || !entries.every(([k,v])=>stores.includes(k) && v && typeof v==='object' && !Array.isArray(v)))return false;
  const saves=data as Record<string,Record<string,unknown>>;
  const profile=saves['tsu.profile'],progress=saves['tsu.progress'],settings=saves['tsu.settings'];
  if(profile?.v!==1 || !Array.isArray(profile.vehicles) || !Number.isFinite(profile.xp) ||
    !Number.isFinite(profile.credits) || progress && (progress.v!==1 || !Number.isFinite(progress.miles)) ||
    settings && (!Number.isInteger(settings.v) || Number(settings.v)<1 || Number(settings.v)>SETTINGS_V))return false;
  // Reject accidental credential uploads and keys unsafe in downstream merges.
  const pending:[unknown,number][]=[[data,0]];
  while(pending.length){
    const [value,depth]=pending.pop()!;
    if(depth>24)return false;
    if(!value || typeof value!=='object')continue;
    for(const [key,child] of Object.entries(value)){
      if(/^(?:__proto__|prototype|constructor|authorization|password|(?:access|refresh|id)[_-]?token|token|wallet|entitlements|purchases|receipts|gems|styleCredits)$/i.test(key))return false;
      pending.push([child,depth+1]);
    }
  }
  return new TextEncoder().encode(JSON.stringify(data)).length<=SAVE_LIMIT;
}
async function first<T>(table:string,user:string,fields:string):Promise<T|undefined>{
  const r=await rest<T[]>('GET',table+'?user_id=eq.'+user+'&select='+fields+'&limit=1');
  check(r.ok && Array.isArray(r.data),503,'Account data unavailable.');
  return r.data[0];
}
async function load(user:string):Promise<Account>{
  check(UUID.test(user));
  const [saved,policy,legacy]=await Promise.all([
    first<{state:Ledger}>('ultra_wallets',user,'state'),
    first<Policy>('ultra_policy',user,'age_band,country,disabled'),
    first<{user_id:string}>('ultra_tempesta_legacy',user,'user_id'),
  ]);
  const now=Date.now();
  const off=new Set(policy?.disabled||[]);
  const emergency=env('ULTRA_OFF').split(',').map(s=>s.trim());
  for(const flag of flags)if(emergency.includes(flag))off.add(flag);
  if(env('ULTRA_CHECKOUT')!=='sandbox')off.add('checkout');
  const ctx:Context={now,signedIn:true,age:policy?.age_band??0,country:policy?.country??'',off:[...off],
    crew:env('ULTRA_CREW')==='1',garage:env('ULTRA_GARAGE')==='1',wardrobe:env('ULTRA_WARDROBE')==='1'};
  const account={user,ledger:saved?.state??fresh(now),ctx,policy};
  return legacy?await keepTempesta(account):account;
}
// The Tempesta moved to After Hours Cases on 2026-12-21. An account the server already knew had it (its cloud save as
// stored when migration 0006 ran: ultra_tempesta_legacy; saves written later never add to that list) keeps it in the
// wallet, with its counter ended, before any case opens: a case never hands it over as the guaranteed item, and a
// later Epic converts like any owned item (review 2026-12-21, M1). Once written, the grant is in the ledger for good.
async function keepTempesta(a:Account):Promise<Account>{
  if(a.ledger.owned.includes(TEMPESTA.item))return a;
  const state=reconcile(a.ledger,a.ctx,[TEMPESTA.item]);
  if(state===a.ledger)return a;
  check(await write(a,state,{migration:'tempesta-legacy'}),409,'Wallet changed. Refresh before retrying.');
  return {...a,ledger:state};
}
function response(a:Account,ledger:Ledger){
  const {age,country,off}=a.ctx;
  return {ledger,policy:{age,country,off}};
}
function next(a:Account,action:Action,ctx=a.ctx){
  try{return transact(a.ledger,action,ctx);}
  catch(e){throw new Refused(409,e instanceof Error?e.message:'Unavailable.');}
}
class NeedsReview extends Error {
  reason:HoldReason;
  constructor(reason:HoldReason){super(reason);this.reason=reason;}
}
async function write(a:Account,state:Ledger,source:Record<string,unknown>){
  const result=await rest<boolean>('POST','rpc/ultra_apply',{
    p_user:a.user,p_expected:a.ledger.revision,p_state:state,p_source:{...source,policy:a.policy??{}},
  });
  if(!result.ok && source.apple){
    const code=(result.data as unknown as {code?:string}|null)?.code;
    if(code==='P4801')throw new NeedsReview('approval');
    if(code==='P4802')throw new NeedsReview('subscription');
    if(code==='P4803'||code==='P4804')throw new Refused(409,'Account or receipt no longer eligible.');
    throw new Refused(503,'Could not record this charge. Retry delivery.');
  }
  check(result.ok,409,'Could not confirm this transaction. Refresh your wallet before retrying.');
  return result.data===true;
}
async function submit(a:Account,b:Body){
  const action=b.action;
  validateAction(action);
  const {ctx,ledger}=a;
  if(['payment','cases','buy','bundle'].includes(action.type)){
    check(ctx.age>=13 && (ctx.age>=18 || b.parentApproved===true),403,'Guardian approval required.');
    check(!ctx.off?.includes('checkout'),403,'Test checkout is closed.');
  }
  if(b.op==='authorize'){
    check(action.type==='payment');
    check(action.product!=='club'||b.agreed===true,403,'Review and accept the monthly renewal terms.');
    check(action.revision===ledger.revision && !ledger.history.some(h=>h.id===action.id),409,'Refresh the checkout.');
    check(action.product!=='club'||ledger.clubUntil<=ctx.now,409,'Subscription already active.');
    // A dry run validates price list, availability, pass window, region, age,
    // Starter and consent. No payment grant is persisted by this operation.
    next(a,action,{...ctx,sandbox:true});
    const r=await rest('POST','rpc/ultra_authorize',{p_user:a.user,p_expected:ledger.revision,p_request:action.id,
      p_product:action.product,p_parent:b.parentApproved===true,p_agreed:b.agreed===true});
    check(r.ok,409,'Please review checkout again.');
    return r.data;
  }
  check(action.type!=='payment',403,'A verified Apple sandbox transaction is required.');
  const state=next(a,action);
  // Play is never taken on the client's word: an activity, or gems found on the road (their number included).
  const played=action.type==='event'||action.type==='found';
  if(state===ledger && (!played || ledger.history.some(e=>e.id===action.id)))return response(a,ledger);
  // SQL atomically requires the exact event key and type in a trusted queue.
  // An unmatched request cannot persist or reveal even a provisional result.
  const source=action.type==='event'?{activity:action.event,eventKey:action.id}:
    action.type==='found'?{activity:action.from,eventKey:action.id,units:action.gems}:{parentApproved:b.parentApproved===true};
  check(await write(a,state,source),409,'Wallet changed. Refresh before retrying.');
  return response(a,state);
}

// A signed charge that cannot safely deliver gets a durable zero-grant entry.
// The device can finish it. The support record preserves no JWS or key data.
function hold(a:Account,tx:Verified,reason:HoldReason):WithHolds{
  const s:WithHolds=a.ledger;
  const id='apple/'+tx.id, at=a.ctx.now;
  return {...s,clock:at,revision:s.revision+1,
    held:[...(s.held??[]),{id,at,product:tx.product,status:'review',reason}],
    history:[...s.history,{id:'held/'+id,at,label:'Apple purchase under review',fingerprint:'held',
      product:tx.product,gems:0,cents:0,credits:0,earned:0,purchased:0,grants:[]}]};
}

// Only callers with an Apple-verified, account-bound sandbox transaction may
// enter here. The provider ID is the durable idempotency key, never a JWS.
export async function grantApple(user:string,tx:Verified,approval?:string):Promise<ReturnType<typeof response>|{car:CarAnswer}>{
  check(UUID.test(user) && (approval===undefined || typeof approval==='string' && UUID.test(approval)));
  // The numbered OC Hypercar belongs to the store's ledger, not the wallet: its own number, holds and refunds.
  if(isAppleCar(tx.product)){
    check(typeof tx.id==='string' && /^\d{1,80}$/.test(tx.id) && typeof tx.revoked==='boolean' && tx.car);
    const car=await settleApple(user,{id:tx.id,product:tx.product,revoked:tx.revoked,...tx.car});
    check(car,409,'This purchase belongs to another account.');
    return {car};
  }
  check(typeof tx.id==='string' && /^\d{1,80}$/.test(tx.id) && typeof tx.originalId==='string' &&
    /^\d{1,80}$/.test(tx.originalId) && PRODUCTS.some(p=>p.id===tx.product) && typeof tx.revoked==='boolean');
  const id='apple/'+tx.id;
  for(let retry=0;retry<3;retry++){
    const a=await load(user);
    const {ledger,ctx}=a;
    const held=(ledger as WithHolds).held??[];
    const prior=ledger.history.find(h=>h.id===id);
    if(prior)check(prior.product===tx.product,409,'Receipt product mismatch.');
    if(ledger.refunds.some(r=>r.id===id) || (!tx.revoked && (prior || held.some(h=>h.id===id))))
      return response(a,ledger);
    const verified={...ctx,verified:true,purchaseAt:tx.purchaseAt,expiresAt:tx.expiresAt};
    if(tx.revoked){
      const state:WithHolds=reconcileRefund(ledger,verified,id);
      if(held.length)state.held=held.filter(h=>h.id!==id);
      if(await write(a,state,{apple:tx}))return response(a,state);
      continue;
    }
    try{
      if(tx.review)throw new NeedsReview(tx.review);
      let state:Ledger;
      try{state=next(a,{id,type:'payment',product:tx.product,revision:ledger.revision},verified);}
      catch(error){
        // Late post-season charges and conflicting one-time purchases must
        // never be credited twice or lost. Do not absorb database failures.
        if(error instanceof Refused)throw new NeedsReview('delivery');
        throw error;
      }
      if(await write(a,state,{apple:tx,approval}))return response(a,state);
    }catch(error){
      if(!(error instanceof NeedsReview))throw error;
      const state=hold(a,tx,error.reason);
      if(await write(a,state,{apple:tx,review:error.reason}))return response(a,state);
    }
  }
  throw new Refused(503,'Wallet changed. Restore this purchase again.');
}

export async function handleUltra(req:Request,verify:Verify):Promise<Response>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(req)});
  try{
    check(req.method==='POST',405,'POST only.');
    const u=await userFrom(req);
    check(u && UUID.test(u.id),401,'Sign in again.');
    const raw=await req.arrayBuffer();
    check(raw.byteLength<=SAVE_LIMIT+2048,413,'Cloud save too large.');
    let b:Body;
    try{b=JSON.parse(new TextDecoder().decode(raw));}catch{throw new Refused(400,'Invalid JSON.');}
    check(b && typeof b==='object');
    const user=u.id;
    switch(b.op){
      case 'delete':
        return json(req,200,await deleteAccount(user,b));
      case 'pending':{
        check(typeof b.approval==='string' && UUID.test(b.approval));
        const r=await rest('POST','rpc/ultra_pending',{p_user:user,p_approval:b.approval});
        check(r.ok,409,'No active purchase approval.');
        return json(req,200,r.data);
      }
      case 'load':{
        const row=await first('ultra_saves',user,'revision,data');
        return json(req,200,row??{revision:0,data:{}});
      }
      case 'save':{
        check(validRevision(b.revision) && validSave(b.data),400,'Use only supported game saves up to 192 KiB.');
        const r=await rest<number>('POST','rpc/ultra_save',{p_user:user,p_expected:b.revision,p_data:b.data});
        check(r.ok && r.data===b.revision+1,409,'Save changed on another device. Reload before saving.');
        return json(req,200,{revision:r.data,data:b.data});
      }
      case 'apple':{
        check(typeof b.signedTransactionInfo==='string' && b.signedTransactionInfo.length>0);
        let tx:Verified;
        try{tx=await verify(b.signedTransactionInfo,user);}
        catch{throw new Refused(403,'Could not verify this Apple sandbox receipt.');}
        return json(req,200,await grantApple(user,tx,b.approval));
      }
      case 'read':{
        const a=await load(user);
        return json(req,200,response(a,a.ledger));
      }
      case 'authorize':
      case 'submit':return json(req,200,await submit(await load(user),b));
      default:throw new Refused(400,'Unknown operation.');
    }
  }catch(error){
    return error instanceof Refused?json(req,error.status,{error:error.message}):
      json(req,503,{error:'Service unavailable. Retry later.'});
  }
}
