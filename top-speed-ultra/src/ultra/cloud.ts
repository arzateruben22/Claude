import {IOS_APP} from '../platform';
import {CLUB_LINKS,purchaseUltra,restoreUltra,ultraPrice} from '../store/iap';
import {setAuthority,type Authority} from './authority';
import {accountId,assertAccount,cloudCall,cloudEnabled,connect,disconnect,recordMetric,resumeAccount} from './cloudAuth';
import {attachShowcase} from './channel';
import {checked,localSnapshot,restoreOnBoot,type Snapshot} from './cloudSave';
import type {Ledger} from './rules';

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
function client(id:string):Authority{
  let policy:Reply['policy']={age:0,country:'',off:['checkout']};
  function update(r:Reply){
    assertAccount(id);
    policy=r.policy;
    return r.ledger;
  }
  return {
    account:id,
    policy:()=>policy,
    read:async()=>update(await walletCall({op:'read'})),
    price:async product=>IOS_APP?ultraPrice(product):null,
    club:CLUB_LINKS,
    async submit(action,consent){
      assertAccount(id);
      if(action.type!=='payment')return update(await walletCall({op:'submit',action,...consent}));
      if(!IOS_APP)throw new Error('This cloud sandbox accepts verified Apple sandbox purchases only.');
      const {approval}=await walletCall<{approval:string}>({op:'authorize',action,...consent});
      assertAccount(id);
      let receipt:Reply|undefined;
      await purchaseUltra(id,action.product,approval,async body=>{
        assertAccount(id);receipt=await walletCall(body);return receipt;
      });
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
  try{return await restoreUltra(id,verify,sync);}
  finally{
    restoring=false;
    if(id===accountId())window.dispatchEvent(new Event('ocu:authority'));
  }
}
function drain(){
  if(IOS_APP&&accountId()&&!restoring)void restorePurchases(false).catch(()=>{cloudProblem='A receipt is pending. Retry Restore.';notify();});
}
function activate(){
  const id=accountId();
  setAuthority(id?client(id):null);
  cloudProblem='';notify();
  if(id){metric('active');drain();}
}
export async function signIn(provider:'apple'|'email',email=''){
  const done=await connect(provider,email);
  if(done)activate();
  return done;
}
export function signOut(){disconnect();activate();}
export function startCloud(){
  try{restoreOnBoot(localStorage,sessionStorage);}
  catch{cloudProblem='Save restore paused. Check available storage and retry.';}
  if(!cloudEnabled)return;
  attachShowcase({invoke:body=>cloudCall('ultra-showcase',body),connected:()=>!!accountId()});
  window.addEventListener('ocu:storekit',drain);
  window.addEventListener('ocu:funnel',e=>{
    const {stage,product}=(e as CustomEvent).detail;
    const sku=/^(rewards|cases|open|starter|club|ultra_pass_california_nights|gem_pack_[0-9]+|top_up_[0-9]+)$/.test(product)?product:
      ['pacific','after_dark'].includes(product)?'bundle':'direct';
    metric(stage,sku);
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){drain();metric('active');}
  });
  void resumeAccount().then(activate).catch(e=>{cloudProblem=String(e);notify();});
}
