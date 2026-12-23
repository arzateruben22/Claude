// The saved ids belong to the ledger. Only the presentation is local.
// No wallet writes, character grants or changes to the store's Chad entitlement.
import type { FaceId } from '../../onfoot/blocky/faces';
import { onUltra, ownsUltra, refreshUltra, registerUltra, ultraSlot, ultraSnapshot } from '../bridge';

registerUltra('wardrobe');
export const SLOTS = ['top', 'bottom', 'shoes', 'gloves'] as const;
export type Slot = typeof SLOTS[number];
export type Fit = 'classic' | 'muse';
export const CROWN = 'aurora_shift_set';
export const LOOKS = {
  coastline_tee: { name:'Coastline', color:'#f7ebd8', panels:{top:'ivory_tee_steel_wave'} },
  orange_grove_tee: { name:'Orange Grove', color:'#ee7f1d', panels:{top:'orange_grove_tee'} },
  nightwave_bomber: { name:'Nightwave', color:'#2860ff', panels:{top:'navy_bomber_cobalt_wave'} },
  pier_club_jacket: { name:'Pier Club', color:'#2f7d62', panels:{top:'pier_club_jacket'} },
  prism_street_set: { name:'Prism Street', color:'#c374ff', panels:{top:'prism_moto', bottom:'prism_cargo', shoes:'prism_high_tops'} },
  santa_ana_set: { name:'Santa Ana', color:'#d23a22', panels:{top:'santa_ana_coat', bottom:'santa_ana_trousers', shoes:'santa_ana_boots', gloves:'santa_ana_gloves'} },
  aurora_shift_set: { name:'Black Crown', color:'#f5c070', panels:{top:'black_crown_bomber', bottom:'onyx_trousers', shoes:'black_ivory_low_tops'} },
  high_tide_set: { name:'High Tide', color:'#59d8cf', panels:{top:'high_tide_coat', bottom:'high_tide_trousers', shoes:'high_tide_shoes'} },
  nightfall_tailoring: { name:'Nightfall', color:'#bc7c99', panels:{top:'plum_double_breasted', bottom:'plum_dress_trousers', shoes:'onyx_dress_shoes'} },
  silverline_racing: { name:'Silverline', color:'#c7d3db', panels:{top:'silver_race_jacket', bottom:'graphite_track_pants', shoes:'pearl_low_tops', gloves:'matte_black_gloves'} },
} as const;
export type Outfit = keyof typeof LOOKS;
/** the outfits that also come in the Muse fit: one unlock, both fits. A piece not named here (Santa Ana's gloves) is the same in both */
export const MUSE:Partial<Record<Outfit,Partial<Record<Slot,string>>>> = {
  aurora_shift_set: { top:'muse_ivory_jacket', bottom:'muse_wrap_skirt_tights', shoes:'muse_ruby_knee_boots' },
  orange_grove_tee: { top:'muse_orange_grove_tee' },
  pier_club_jacket: { top:'muse_pier_club_jacket' },
  santa_ana_set: { top:'muse_santa_ana_coat', bottom:'muse_santa_ana_wrap', shoes:'muse_santa_ana_boots' },
  high_tide_set: { top:'muse_high_tide_jacket', bottom:'muse_high_tide_skirt', shoes:'muse_high_tide_shoes' },
};
export const IDS = Object.keys(LOOKS) as Outfit[];
export const isOutfit = (v:unknown): v is Outfit => typeof v === 'string' && IDS.includes(v as Outfit);
export const RIGS = {
  'mateo-reyes':'mateo', 'jas-cruz':'jas', 'danny-tran':'danny', 'marcus-bell':'marcus',
  'kate-morgan':'kate', 'leila-farahani':'leila', chad:'chad', chadaline:'chadaline', luna:'luna',
} as const satisfies Record<FaceId|'luna',string>;
type RigId = keyof typeof RIGS;
export interface Selection { slots:Partial<Record<Slot,Outfit>>; fits:Partial<Record<Slot,Fit>> }
export const defaults = (): Selection => ({slots:{}, fits:{}});
// Rewards supplies current terms synchronously if installed. An isolated
// wardrobe never advertises a currency or project that isn't available.
export function outfitSource(id:Outfit) {
  const detail = { id, source:'' };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('ocu:outfit-source',{detail}));
  return detail.source || 'Not owned yet';
}
// The backdrop and light an outfit is shown on (ui/castStage.ts, ui/wardrobe.css): its case rarity, or its project's own.
// tests/wardrobe.mjs checks the four rarities against the catalog's.
export const TIERS = { coastline_tee:'common', nightwave_bomber:'rare', prism_street_set:'epic', nightfall_tailoring:'nightfall', silverline_racing:'silverline', aurora_shift_set:'ultra',
  orange_grove_tee:'common', pier_club_jacket:'rare', santa_ana_set:'epic', high_tide_set:'ultra' } as const satisfies Record<Outfit,string>;
export type Tier = typeof TIERS[Outfit];
const TIER_ORDER:Tier[] = ['common','rare','epic','silverline','nightfall','ultra'];
/** the highest of the pieces worn; none: undefined */
export const tierOf = (s:Selection):Tier|undefined => Object.values(s.slots).map(k=>TIERS[k]).sort((a,b)=>TIER_ORDER.indexOf(b)-TIER_ORDER.indexOf(a))[0];
// Muse is for the women of the cast only (owner, 2026-12-22: "Make muse only selectable with girl characters").
// tests/wardrobe.mjs checks this list against cast.ts's own.
const WOMEN:readonly RigId[] = ['jas-cruz','kate-morgan','leila-farahani','chadaline','luna'];
export const fitsOf = (id:RigId):readonly Fit[] => WOMEN.includes(id) ? ['classic','muse'] : ['classic'];
export const firstFit = (id:RigId): Fit => id === 'jas-cruz' ? 'muse' : 'classic';
export const slotsOf = (item:Outfit) => SLOTS.filter(s => s in LOOKS[item].panels);
export function change(base:Selection, item:Outfit | null, fit:Fit, slot?:Slot): Selection {
  const slots = {...base.slots}, fits = {...base.fits};
  for (const s of slot ? [slot] : item ? slotsOf(item) : SLOTS) {
    delete slots[s]; delete fits[s];
    if (item && s in LOOKS[item].panels) {
      slots[s] = item;
      if (MUSE[item]?.[s]) fits[s] = fit;
    }
  }
  return {slots,fits};
}

type Pieces = Partial<Record<Slot,string>>;
const map = (x:unknown): x is Record<string,unknown> => !!x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
export function resolve(id:RigId, look:Selection, preview=false):Pieces | null {
  if (!Object.hasOwnProperty.call(RIGS,id) || !map(look?.slots) || !map(look?.fits)) return null;
  const { slots, fits } = look;
  if (Object.keys(fits).some(k => { const o = slots[k as Slot]; return !isOutfit(o) || !MUSE[o]?.[k as Slot]; })) return null;
  const pieces:Pieces = {};
  for (const [key,item] of Object.entries(slots)) {
    const slot = key as Slot;
    if (!SLOTS.includes(slot) || !isOutfit(item) || (!preview && !ownsUltra(item))) return null;
    const fit = fits[slot], muse = MUSE[item]?.[slot];
    if (muse && (!fit || !fitsOf(id).includes(fit))) return null;
    if (fit === 'muse' && muse) { pieces[slot] = muse; continue; }
    const panels:Pieces = LOOKS[item].panels;
    if (!panels[slot]) return null;
    pieces[slot] = panels[slot];
  }
  return pieces;
}

// Empty identity is always the original guest partition. No guest outfit
// migrates to a signed-in owner, even if both own the same top.
export function wardrobeKey() {
  const id = ultraSnapshot().account;
  return 'oc.wardrobe.v1' + (id ? '.' + id : '');
}
function read() {
  const all:unknown = JSON.parse(localStorage.getItem(wardrobeKey()) ?? '{}');
  if (!map(all)) throw Error('Unreadable wardrobe');
  return all;
}
export function saved(id:RigId):Selection {
  try {
    const all = read(), raw = all[id];
    if (raw === undefined && !Object.keys(all).length && ultraSnapshot().account) {
      // First visit on another device: a cloud outfit is a set. Once the
      // player has fitted individual parts here, those per-rig choices win.
      const item = ultraSlot('outfit');
      // A ledger without fit metadata predates the split. Even on Jessica,
      // it represents Classic. Muse is only the default for a new selection.
      if (isOutfit(item)) return change(defaults(),item,'classic');
    }
    if (!map(raw) || !map(raw.slots) || (raw.fits !== undefined && !map(raw.fits))) return defaults();
    const look = {slots:{...raw.slots}, fits:{...(raw.fits || {})}} as Selection;
    // v0 only stored slots. An old Classic stays Classic, even on Jessica.
    // A Muse saved on a man before it was the women's only becomes Classic: he keeps the outfit.
    let migrated = false;
    for (const s of SLOTS) if (isOutfit(look.slots[s]) && MUSE[look.slots[s]!]?.[s] && (look.fits[s] === undefined || look.fits[s] === 'muse' && !fitsOf(id).includes('muse'))) {
      migrated = true; look.fits[s] = 'classic';
    }
    if (!resolve(id,look)) return defaults();
    if (migrated) {
      try { localStorage.setItem(wardrobeKey(),JSON.stringify({...all,[id]:{...raw,...look}})); } catch { /* read-only storage */ }
    }
    return look;
  } catch { return defaults(); }
}
export function sameOutfit(a?:Selection,b?:Selection) {
  return a===b || SLOTS.every(s=>a?.slots[s]===b?.slots[s] && a?.fits[s]===b?.fits[s]);
}

// A mile, wallet receipt or challenge progress publishes the same event as
// a wardrobe change. Keep the active driver's resolved selection until its
// ownership, account, equipped fallback or local fit can actually differ.
let generation=0;
export function driverWardrobe() {
  let active:RigId|undefined, appearance:Selection|undefined;
  let account:string|undefined, lead:string|undefined, owned=0, version=-1;
  const read = (id?:RigId) => {
    if (!id) { active=undefined; appearance=undefined; return; }
    const state=ultraSnapshot();
    let mask=0;
    for (let i=0; i<IDS.length; i++) if (state.owned.includes(IDS[i])) mask |= 1<<i;
    if (active!==id || version!==generation || account!==state.account || owned!==mask || lead!==state.equipped.outfit) {
      active=id; version=generation; account=state.account; owned=mask; lead=state.equipped.outfit;
      appearance=saved(id);
    }
    return appearance;
  };
  const watch = (refit:()=>void) => {
    const check=()=>{ const prior=appearance; if (!sameOutfit(prior,read(active))) refit(); };
    const storage=(e:StorageEvent)=>{ if (!e.key || e.key===wardrobeKey()) { version=-1; check(); } };
    const off=onUltra(check);
    window.addEventListener('storage',storage);
    return ()=>{ off(); window.removeEventListener('storage',storage); };
  };
  return {read,watch};
}

export async function equip(id:RigId, look:Selection):Promise<boolean> {
  // Read the current ledger again both before and after approval. The ledger
  // slot names the lead set, while the per-rig file holds the mix and fit.
  if (!resolve(id,look)) return false;
  const key = wardrobeKey(), expected = ultraSlot('outfit');
  const item = look.slots.top ?? look.slots.bottom ?? look.slots.shoes ?? look.slots.gloves ?? '';
  try {
    read(); // an unreadable partition must not be overwritten
    if (ultraSnapshot().account !== undefined && item !== expected) {
      const ok = await new Promise<boolean>(done => {
        const timeout = setTimeout(()=>done(false),15000);
        const complete = (accepted:boolean) => { clearTimeout(timeout); done(accepted); };
        window.dispatchEvent(new CustomEvent('ocu:equip',{detail:{slot:'outfit',item,expected,complete}}));
      });
      if (!ok || key !== wardrobeKey() || ultraSlot('outfit') !== item || !resolve(id,look)) return false;
    }
    const all = read();
    localStorage.setItem(key,JSON.stringify({...all,[id]:{slots:look.slots, fits:look.fits}}));
  } catch { return false; }
  generation++;
  refreshUltra();
  return true;
}
