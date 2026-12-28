// No writes to legacy balances or receipts. A signed-in sandbox account gets
// its own partition. The guest save stays intact when switching accounts.
import {current,ageState,answerAge} from '../store/account';
import {onStoreChange,shortId,load} from '../store/bus';
import {CONFIG} from '../store/config';
import {IOS_APP} from '../platform';
import {LOCAL_ULTRA,installFinds,installUltra,refreshUltra,hasUltra,lending,ultraSnapshot,wearLent} from './bridge';
import {ITEMS,TEMPESTA,fresh,reconcile,transact,calendar,clubActive,foundLeft,type Activity,type Context,type Intent,type Ledger} from './rules';
import type {FindClaim} from './events';
import {legacyTempesta,PROGRESS_KEY} from '../game/progress';
import {authority} from './authority';
import {granted} from '../game/owed';

const AGE=LOCAL_ULTRA+'.eligibility';
type Eligibility={age:number;country:string};
export function eligibility():Eligibility {
  const recorded=load(AGE,{age:0,country:''});
  return ageState()==='ok'?recorded:{age:ageState()==='under13'?1:0,country:''};
}
export function recordAge(year:number,month:number,country:string){
  const now=new Date();
  if(eligibility().age || !['US','BE','other'].includes(country))return;
  const result=answerAge(year,month,now);
  if(result==='unknown')throw new Error('Check the month and year.');
  const age=(now.getFullYear()-year)*12+now.getMonth()+1-month>216?18:13;
  // Like the Store, retain only a band and count the birthday month conservatively.
  localStorage.setItem(AGE,JSON.stringify({age:result==='ok'?age:1,country}));
  refreshUltra();
}
const identity=()=>authority()?.account || current()?.userId || '';
function key(){return LOCAL_ULTRA+(identity()?'.'+identity():'');}
export function context():Context {
  const client=authority();
  return {now:Date.now(),...eligibility(),wardrobe:hasUltra('wardrobe'),garage:hasUltra('garage'),crew:hasUltra('crew'),
    signedIn:!!identity(),sandbox:!CONFIG.live&&!client,preview:!client&&(CONFIG.preview||IOS_APP),...client?.policy()};
}
let value=fresh(Date.now()), generation=0, partition='', pending=false, fault='';
// Settles when the current load does (either way). A drive event that lands while a wallet is still loading (a cloud
// read can take seconds) waits for it instead of being dropped (review 2026-12-16).
let loaded=Promise.resolve(), settle=()=>{};
export const wallet=()=>value;
export const walletStatus=()=>pending?'Checking your account…':fault;
export const adFree=()=>clubActive(value,Date.now());
// A live build keeps the wallet, earned cases included, on the account (no local test wallet). A guest there earns no
// cases until they sign in (free); every screen that shows the Tempesta's odds says so (review 2026-12-21, M2).
export const casesNeedAccount=()=>CONFIG.live&&!authority();
function readLocal(k:string){
  const raw=localStorage.getItem(k);
  if(raw===null)return fresh(Date.now());
  const s=JSON.parse(raw) as Ledger;
  if(s?.version!==1 || !Array.isArray(s.owned) || !Array.isArray(s.history) || !s.goals)throw new Error('Cannot read this wallet. Your save is unchanged.');
  return s;
}
function publish(next:Ledger){value=next;granted(next.history);refreshUltra();}
function errorText(e:unknown){return e instanceof Error?e.message.replace('Stale quote. Refresh and confirm again.','Your wallet changed. Check the price and confirm again.'):'Wallet unavailable. Try again.';}
// What driving earns. It may land while a wallet still loads, and a clock set back never opens a day that is already past.
const played=(i:Intent)=>i.type==='event'||i.type==='found';
// The wallet that driving earns into: the one on screen or, with a cloud wallet selected, the device's own (cloud.ts
// localGoal: play can't enter a server wallet without a trusted run reporter). Null where a find could not be written.
const deviceKey=()=>LOCAL_ULTRA+(current()?.userId?'.'+current()!.userId:'');
function earning():Ledger|null{
  if(CONFIG.live||pending||fault)return null;
  try{return authority()?readLocal(deviceKey()):value;}catch{return null;}
}
let tail=Promise.resolve();
export function submit(intent:Intent,confirmedRevision?:number,id=shortId(20),consent?:{parentApproved:boolean;agreed:boolean}):Promise<void>{
  const epoch=generation;
  const task=tail.then(async()=>{
    if(pending&&played(intent))await loaded;
    if(epoch!==generation||partition!==key())throw new Error('Account changed. Review again.');
    if(pending||fault)throw new Error(walletStatus());
    const remote=authority();
    const write=async()=>{
      if(epoch!==generation)throw new Error('Account changed.');
      const latest=remote?value:readLocal(partition);
      if(confirmedRevision!==undefined && confirmedRevision!==latest.revision){
        publish(latest);
        throw new Error('Wallet changed. Check the updated price and odds, then confirm again.');
      }
      const action={...intent,id,revision:latest.revision};
      if(!remote && CONFIG.live)throw new Error('This wallet isn’t available right now.');
      const ctx=context();
      if(!remote&&played(action))ctx.now=Math.max(ctx.now,latest.clock);
      const next=remote?await remote.submit(action,consent):transact(latest,action,ctx);
      if(epoch!==generation)return;
      if(!remote && next!==latest)localStorage.setItem(partition,JSON.stringify(next));
      publish(next);
    };
    // Check the revision again under a cross-tab lock, even for a free open.
    if(!remote && navigator.locks)await navigator.locks.request(partition,write);
    else await write();
  });
  tail=task.catch(()=>{});
  return task;
}
let lastClaim='';
export function checkClub(){
  if(!identity()||pending||fault||!adFree())return;
  const id='signin-'+calendar(Date.now()).day;
  if(lastClaim===id||value.history.some(e=>e.id===id))return;
  lastClaim=id;
  void submit({type:'signIn'},undefined,id).catch(()=>{lastClaim='';});
}
export async function reloadWallet(){
  const epoch=++generation, remote=authority();
  partition=key(); lastClaim=''; pending=true; fault='';
  settle();
  loaded=new Promise<void>(done=>{settle=done;});
  if(remote)publish(fresh(Date.now()));
  try {
    const s=remote?await remote.read():readLocal(partition);
    if(epoch!==generation)return;
    pending=false;settle();
    publish(remote?s:keepTempesta(s));
    // The saved odometer is a local fact only. Never present it as server evidence.
    if(!remote){
      const miles=load('tsu.progress',{miles:0})?.miles;
      if(Number.isFinite(miles))for(const [at,event,key] of [
        [1,'tutorial','first-mile'],[50,'career','brio'],[100,'achievement','commuter'],
      ] as const){
        const id=event+'.'+key;
        if(miles>=at&&!s.history.some(h=>h.id===id))void submit({type:'event',event},undefined,id).catch(()=>{});
      }
    }
    checkClub();
  }catch(e){
    if(epoch!==generation)return;
    pending=false;fault=errorText(e);settle();publish(fresh(Date.now()));
  }
}
// A device save that owned the Tempesta before it moved to cases (2026-12-21) keeps it in the test wallet too, so it is
// never drawn again (a later Epic converts like any owned item). Local sandbox only: a connected
// account's ledger is the server's, which grants it from its own evidence (migration 0006, ultra.ts keepTempesta).
function keepTempesta(s:Ledger):Ledger{
  try{
    const vehicles=load<{vehicles?:unknown}>('tsu.profile',{}).vehicles;
    const owned=Array.isArray(vehicles)?vehicles.filter((v):v is string=>typeof v==='string'):[];
    if(s.owned.includes(TEMPESTA.item)||!legacyTempesta(load<unknown>(PROGRESS_KEY,null),owned))return s;
    const next=reconcile(s,{...context(),now:Math.max(Date.now(),s.clock)},[TEMPESTA.item]);
    if(next!==s)localStorage.setItem(partition,JSON.stringify(next));
    return next;
  }catch{return s;}
}
export function startWallet(){
  installUltra(()=>({...value,account:identity()}));
  installFinds(()=>{
    const s=earning();
    const left=s?foundLeft(s,{now:Math.max(Date.now(),s.clock),off:context().off}):{road:0,ride:0};
    return {...left,wallet:deviceKey()};
  });
  void reloadWallet();
  onStoreChange(()=>{if(key()!==partition)void reloadWallet();});
  window.addEventListener('ocu:authority',reloadWallet);
  window.addEventListener('storage',e=>{if(e.key===partition&&!authority())void reloadWallet();});
  window.addEventListener('focus',checkClub);
  window.addEventListener('ocu:outfit-source',e=>{
    const d=(e as CustomEvent).detail;
    const def=ITEMS.find(i=>i.slot==='outfit'&&i.id===d?.id);
    if(def)d.source=def.kind==='project'?'Style project · '+def.gems+' gems':
      def.gems+' gems · '+def.credits+' Style Credits';
  });
  window.addEventListener('ocu:equip',e=>{
    const {item,slot,expected,complete}=(e as CustomEvent).detail??{};
    // (owner mode: what is lent is put on beside the wallet, never in it)
    if(lending()&&(slot==='body'||slot==='paint')&&typeof item==='string')
      return complete?.((ultraSnapshot().equipped[slot]||'')===expected&&wearLent(slot,item));
    if(!['body','paint','arrival','outfit'].includes(slot)||typeof item!=='string'||
      (value.equipped[slot]||'')!==expected || (item&&!value.owned.includes(item)))return complete?.(false);
    void submit({type:'equip',item,slot},value.revision).then(()=>complete?.(true),()=>{refreshUltra();complete?.(false);});
  });
  window.addEventListener('ocu:activity',e=>{
    const {event,key}= (e as CustomEvent<{event:Activity;key:string}>).detail;
    void submit({type:'event',event},undefined,key).catch(()=>{ /* Never interrupt a drive. */ });
  });
  window.addEventListener('ocu:found',e=>{
    const {claim:{id,from,gems,wallet:to},done}=(e as CustomEvent<{claim:FindClaim;done:(paid:number|null)=>void}>).detail;
    // The receipt says what was taken: all of it, what the day had room for, or (no receipt) nothing. A claim from another
    // wallet waits for that one, before the write and after it: it can never be paid in two.
    // Another tab writing at the same moment reloads this one's wallet and turns the write away: ask again, under the same id.
    const ask=(again:number):Promise<void>|void=>{
      if(to!==deviceKey())return done(null);
      return submit({type:'found',from,gems},undefined,id).then(()=>{
        const s=to===deviceKey()?earning():null;
        done(s?s.history.find(h=>h.id===id)?.gems??0:null);
      },()=>again?loaded.then(()=>ask(again-1)):done(null));
    };
    void ask(3);
  });
}
