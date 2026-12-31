import { GEMS_ON } from '../platform';
// A small read-only boundary between the independently shipped feature modules.
// An authenticated account always replaces the guest view. Never import guest
// balances into an account or infer ownership from a selected outfit.
type Snapshot = { account?: string; owned: string[]; equipped: Record<string,string>; clubUntil?: number; gems?: number };
export const LOCAL_ULTRA = 'oc.ultra.sandbox.v1';
const empty: Snapshot = { owned: [], equipped: {} };
let reader: (()=>Snapshot) | undefined;
const listeners = new Set<()=>void>();
const features = new Set<string>();
export function registerUltra(feature: 'wardrobe'|'garage'|'crew'|'showcase') { features.add(feature); }
export const hasUltra = (feature:string) => features.has(feature);
export function onUltra(fn:()=>void) { listeners.add(fn); return ()=>{ listeners.delete(fn); }; }
export function refreshUltra() { for (const fn of listeners) fn(); }
export function installUltra(read:()=>Snapshot) { reader=read; refreshUltra(); }
// The owner's own copy (owner, 2026-12-28: "just for me, allow me to drive and use any car and color and Luna"): with owner mode on
// in the owner's test build (Game.lend), every body, every wrap, every Founders finish and Luna can be used. They are lent, never
// owned: the wallet, its receipts, the shop and the case odds stay as they are, and what is worn is kept beside them (WEARS).
// Nothing is ever lent in a public, live or iPhone build.
const WEARS='oc.owner.wears';
let lent:ReadonlySet<string>|null=null, wears:Record<string,string>={};
export const lending=()=>!!lent;
export const lentUltra=(id:string)=>!!lent?.has(id);
export function lendUltra(ids:readonly string[]|null){
  if(!ids===!lent)return;
  lent=ids?new Set(ids):null; wears={};
  if(ids)try{const v=JSON.parse(localStorage.getItem(WEARS)??'{}');if(v&&typeof v==='object'&&!Array.isArray(v))wears=v;}catch{/* nothing worn */}
  refreshUltra();
}
/** a lent (or an owned) item put on, '' to take the slot's off: only while lending */
export function wearLent(slot:string,id:string){
  if(!lent||(id&&!ownsUltra(id)))return false;
  wears={...wears,[slot]:id};
  try{localStorage.setItem(WEARS,JSON.stringify(wears));}catch{/* for this visit */}
  refreshUltra();
  return true;
}
export function ultraSnapshot():Snapshot {
  const s=held(); if(!lent)return s;
  const equipped={...s.equipped};
  for(const k in wears)if(wears[k])equipped[k]=wears[k];else delete equipped[k];
  return {...s,owned:[...new Set([...s.owned,...lent])],equipped};
}
function held():Snapshot {
  if(reader) return reader();
  try {
    const v=JSON.parse(localStorage.getItem(LOCAL_ULTRA) ?? 'null');
    if(Array.isArray(v?.owned)) return {...empty,...v};
  } catch { /* private mode or damaged sandbox */ }
  return empty;
}
export function ownsUltra(id:string) { return ultraSnapshot().owned.includes(id); }
export function ultraSlot(slot:string) {
  const s=ultraSnapshot(), id=s.equipped[slot];
  return id && s.owned.includes(id) ? id : '';
}
const previews=new Set<(id:string)=>void>();
export function watchUltraPreview(fn:(id:string)=>void) { previews.add(fn); return ()=>{ previews.delete(fn); }; }
export function previewUltra(id:string) { for(const fn of previews) fn(id); }
// What driving can still find today (rules.ts FOUND: gems on the road, and on a ride of the loop track) and the wallet it goes
// into, so a claim made in one wallet is never written into another. Read when a line of gems is laid, never per frame.
// Nothing with no wallet to write to: the game then lays silver ones, which pay cash.
export type FindsLeft={road:number;ride:number;wallet:string};
let finds:(()=>FindsLeft)|undefined;
export function installFinds(read:()=>FindsLeft){finds=read;}
// (gems rest until the server is live: every stone is a silver one, and pays cash)
export function findsLeft():FindsLeft{return (GEMS_ON?finds?.():undefined)??{road:0,ride:0,wallet:''};}
