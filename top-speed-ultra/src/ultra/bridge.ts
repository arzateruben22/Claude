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
export function ultraSnapshot():Snapshot {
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
