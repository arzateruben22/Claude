// Only gameplay progress crosses this boundary. Store receipts, auth, consent,
// wallets and proofs of ownership are never accepted from a gameplay save.
import {SETTINGS_V} from '../game/settings';
const keys=['tsu.profile','tsu.progress','tsu.settings'] as const;
type Key=typeof keys[number];
export type SaveData=Partial<Record<Key,Record<string,unknown>>>;
export type Snapshot={revision:number;data:SaveData};
const journal='ocu.save.restore.v1', backup='ocu.save.before.v1';
export function checked(data:SaveData):SaveData {
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!keys.includes(k as Key)))throw new Error('Unknown save format.');
  if(new TextEncoder().encode(JSON.stringify(data)).length>192*1024)throw new Error('Save exceeds 192 KiB.');
  const p=data['tsu.profile'],pr=data['tsu.progress'],settings=data['tsu.settings'];
  if(!p||p.v!==1||!Array.isArray(p.vehicles)||!Number.isFinite(p.xp)||!Number.isFinite(p.credits)||
    (pr&&(pr.v!==1||!Number.isFinite(pr.miles)))||(settings&&(typeof settings.v!=='number'||!Number.isInteger(settings.v)||settings.v<1||settings.v>SETTINGS_V)))throw new Error('No compatible driving profile. Your current save is unchanged.');
  return data;
}
export function localSnapshot(store:Storage):SaveData{
  const data:SaveData={};
  for(const k of keys){const raw=store.getItem(k);if(raw!==null)data[k]=JSON.parse(raw);}
  return checked(data);
}
export function queueRestore(s:Snapshot){
  sessionStorage.setItem(journal,JSON.stringify(checked(s.data)));
  location.reload();
}
export function previousSave():Snapshot|null{
  try{
    const raw=localStorage.getItem(backup);
    return raw?{revision:0,data:checked(JSON.parse(raw))}:null;
  }catch{return null;}
}
// Apply on boot, before App constructs the profile. A closing game can
// still save its current run during pagehide. Journal survives that write.
export function restoreOnBoot(store:Storage,tab:Storage){
  const raw=tab.getItem(journal);
  if(!raw)return;
  const incoming=checked(JSON.parse(raw));
  const prior:SaveData={};
  for(const key of keys){
    const v=store.getItem(key);
    if(v!==null)prior[key]=JSON.parse(v);
  }
  store.setItem(backup,JSON.stringify(prior));
  const replace=(data:SaveData)=>{
    for(const k of keys){
      if(k in data)store.setItem(k,JSON.stringify(data[k]));
      else store.removeItem(k);
    }
  };
  try{replace(incoming);tab.removeItem(journal);}
  catch(error){replace(prior);throw error;}
}
