import {IOS_APP} from '../platform';
import {attachCars,CLUB_LINKS,purchaseUltra,readPurchases,restoreUltra,syncCars,ultraPrice,type CarGrant,type Unnumbered} from '../store/iap';
import type {Owned} from '../store/entitlements';
import {authority,setAuthority,type Authority} from './authority';
import {accountId,assertAccount,cloudCall,cloudEnabled,connect,disconnect,readOwn,recordMetric,resumeAccount,requestDeletion,sayAge,storeCall} from './cloudAuth';
import {attachShowcase} from './channel';
import {checked,localSnapshot,restoreOnBoot,type Snapshot} from './cloudSave';
import {fresh,transact,type Ledger,type Action} from './rules';
import {current} from '../store/account';
import {LOCAL_ULTRA} from './bridge';

type Reply={ledger:Ledger;policy:ReturnType<Authority['policy']>};
type Verification=Parameters<typeof purchaseUltra>[3];
const walletCall=<T=Reply>(body:Record<string,unknown>)=>cloudCall<T>('ultra-wallet',body);
const notify=()=>window.dispatchEvent(new Event('ocu:cloud'));
const optKey=()=>'ocu.metrics.opt.'+accountId();
export function optedIn(){try{return !!accountId()&&localStorage.getItem(optKey())==='yes';}catch{return false;}}
function metric(stage:string,product=''){
  if(optedIn())void recordMetric(stage,product).catch(()=>{ /* Analytics never holds up an account. */ });
}
export function consent(value:boolean){
  assertAccount(accountId());
  localStorage.setItem(optKey(),value?'yes':'no');
  metric('active');notify();
}
export async function readSave(){return walletCall<Snapshot>({op:'load'});}
export async function writeSave(snapshot:Snapshot){
  const data=checked(localSnapshot(localStorage));
  return walletCall<Snapshot>({op:'save',revision:snapshot.revision,data});
}
// Keep the same device wallet earning even while viewing a cloud purchase.
// Client events cannot enter the server wallet without a trusted run reporter.
async function localGoal(action:Action){
  const key=LOCAL_ULTRA+(current()?.userId?'.'+current()!.userId:'');
  const write=()=>{
    const raw=localStorage.getItem(key);
    const s:Ledger=raw===null?fresh(Date.now()):JSON.parse(raw);
    // Never before the ledger's own clock (as wallet.ts does): a device clock set back must not drop credits.
    const next=transact(s,{...action,revision:s.revision},{now:Math.max(Date.now(),s.clock),age:0,country:'',garage:false,wardrobe:false});
    if(next!==s)localStorage.setItem(key,JSON.stringify(next));
  };
  if(navigator.locks)await navigator.locks.request(key,write);
  else write();
}

const pendingKey=(id:string)=>'ocu.store.deferred.'+id;
async function extendApproval(id:string,approval:string){
  assertAccount(id);
  const key=pendingKey(id);
  // The approval UUID alone cannot grant anything. Retain it for retry if the
  // connection drops between Ask to Buy and the pending acknowledgment.
  try{localStorage.setItem(key,approval);}catch{ /* still send the request */ }
  await walletCall({op:'pending',approval});
  try{if(localStorage.getItem(key)===approval)localStorage.removeItem(key);}catch{ /* safe replay */ }
}

function client(id:string):Authority{
  let snapshot:Ledger;
  let policy:Reply['policy']={age:0,country:'',off:['checkout']};
  function update(r:Reply){
    assertAccount(id);
    policy=r.policy;
    snapshot=r.ledger;
    return snapshot;
  }
  return {
    account:id,
    policy:()=>policy,
    read:async()=>update(await walletCall({op:'read'})),
    price:async product=>IOS_APP?ultraPrice(product):null,
    club:CLUB_LINKS,
    async submit(action,consent){
      assertAccount(id);
      if(action.type==='event'||action.type==='found'){
        await localGoal(action);assertAccount(id);
        return snapshot;
      }
      if(action.type!=='payment')return update(await walletCall({op:'submit',action,...consent}));
      if(!IOS_APP)throw new Error('This cloud sandbox accepts verified Apple sandbox purchases only.');
      const {approval}=await walletCall<{approval:string}>({op:'authorize',action,...consent});
      assertAccount(id);
      let receipt:Reply|undefined;
      await purchaseUltra(id,action.product,approval,async body=>{
        assertAccount(id);receipt=await walletCall(body);return receipt;
      },pending=>extendApproval(id,pending));
      if(!receipt)throw new Error('Pending Apple approval. Restore once approved.');
      return update(receipt);
    }
  };
}
export let cloudProblem='';
let restoring=false;
export async function restorePurchases(sync=true){
  const id=accountId();assertAccount(id);
  if(restoring)throw new Error('Restore already in progress.');
  restoring=true;
  const verify:Verification=body=>{assertAccount(id);return walletCall(body);};
  try{
    const approval=localStorage.getItem(pendingKey(id));
    if(approval)await extendApproval(id,approval).catch(()=>{}); // Do not block other receipts.
    return await restoreUltra(id,verify,sync);
  }
  finally{
    restoring=false;
    if(id===accountId()&&authority())window.dispatchEvent(new Event('ocu:authority'));
  }
}
function drain(){
  if(!IOS_APP||restoring)return;
  // (what Apple says is owned is read with or without an account: a refund, or an Ask to Buy approved while the app was closed)
  const receipts=accountId()?restorePurchases(false).catch(()=>{cloudProblem='A receipt is pending. Retry Restore.';notify();}):Promise.resolve();
  void receipts.then(()=>readPurchases()).catch(()=>{ /* offline: what this phone knew stays */ });
}
// The numbered OC Hypercar in the app (src/store/iap.ts buyNumbered): a number held
// for this account before Apple's sheet, the signed receipt delivered to the same
// endpoint as the wallet's, and the account's own rows read back with the number.
type Held={held?:boolean;until?:string;error?:string;code?:string};
const carServer={
  account:accountId,
  signIn:()=>signIn('apple'),
  async hold(sku:string){
    const silent={ok:false as const,code:'network' as const,message:'Our server could not be reached, so no number could be held. Nothing was charged.'};
    try{await sayAge();}catch{return silent;}
    const r=await storeCall<Held>({sku,adult_or_guardian:true,pay:'apple'});
    if(!r)return silent;
    if(r.ok&&r.data.held&&r.data.until)return {ok:true as const,until:r.data.until};
    return {ok:false as const,code:r.data.code==='sold_out'||r.data.code==='all_held'?r.data.code as 'sold_out'|'all_held':r.status===401?'auth' as const:'refused' as const,
      message:r.data.error||'The purchase could not start. Nothing was charged.'};
  },
  async release(sku:string){await storeCall({sku,release:true,pay:'apple'});},
  async deliver(signedTransactionInfo:string){
    return (await walletCall<{car:CarGrant}>({op:'apple',signedTransactionInfo})).car;
  },
  async redeem(){await restorePurchases(true);},
  async items(){
    const [owned,paid]=await Promise.all([
      readOwn<Owned[]>('entitlements?select=entitlement,sku,granted_at,serial,test&revoked_at=is.null&order=granted_at.asc'),
      readOwn<{apple_transaction_id:string;asked_sku:string|null;status:string;refused_why:string|null}[]>(
        'purchases?select=apple_transaction_id,asked_sku,status,refused_why&apple_transaction_id=not.is.null&status=in.(paid,refused)'),
    ]);
    const unnumbered:Unnumbered[]=paid.filter(p=>p.asked_sku||p.refused_why==='duplicate')
      .map(p=>({id:p.apple_transaction_id,why:p.asked_sku?'none_left':'duplicate'}));
    return {owned,unnumbered};
  },
};
export function selectCloudWallet(active:boolean){
  const id=accountId();assertAccount(id);
  setAuthority(active?client(id):null);
  notify();
}
export async function removeAccount(){
  const deleted=await requestDeletion();
  if(deleted)leave();
  return deleted;
}
function activate(read=true){
  const id=accountId();
  setAuthority(null);
  cloudProblem='';notify();
  if(id)metric('active');
  if(read)drain();
}
export async function signIn(provider:'apple'|'email',email=''){
  const done=await connect(provider,email);
  if(done)activate();
  return done;
}
// Signed out (or deleted): the account's Founder Edition and its number leave this phone with it.
function leave(){activate(false);if(IOS_APP)void syncCars().catch(()=>{ /* read again at the next sign-in */ });}
export function signOut(){disconnect();leave();}
export function startCloud(){
  try{restoreOnBoot(localStorage,sessionStorage);}
  catch{cloudProblem='Save restore paused. Check available storage and retry.';}
  if(IOS_APP){
    window.addEventListener('ocu:storekit',drain);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)drain();});
  }
  if(!cloudEnabled){drain();return;}
  attachShowcase({invoke:body=>cloudCall('ultra-showcase',body),connected:()=>!!accountId()});
  if(IOS_APP)attachCars(carServer);
  window.addEventListener('ocu:funnel',e=>{
    const {stage,product}=(e as CustomEvent).detail;
    const sku=/^(rewards|cases|open|starter|club|ultra_pass_california_nights|gem_pack_[0-9]+|top_up_[0-9]+)$/.test(product)?product:
      ['pacific','after_dark'].includes(product)?'bundle':'direct';
    metric(stage,sku);
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)metric('active');
  });
  void resumeAccount().then(deleted=>{
    if(deleted)leave();else activate();
    if(deleted){cloudProblem='Account deleted. Your offline progress stays on this device.';notify();}
  }).catch(e=>{activate();cloudProblem=String(e);notify();});
}
