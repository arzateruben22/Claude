// What you've put on: the store paint each car wears (or its factory paint), checked against what you own every
// time it is read, so a refund or a sign-out puts the factory paint back. Kept on this device.
//
// What the game can show today (inGame): paints, through PlayerCar.setPaint(hex, finish) with the finish numbers
// from cosmetics.json, the OC Hypercar and its Founder Edition's plaques (src/game/founder.ts), and the Founder '26 badge
// and the Founders frame on the run card (src/ui/runCard.ts). Wheels,
// driver styles, liveries, kits, outfits and the club items are data only until their hooks exist in the car and
// cockpit code; buying them in test mode records them on the account and nothing more.
import { load, save, emit } from './bus';
import { has as bought } from './entitlements';
import { lending } from '../ultra/bridge';
import { entById, COSMETICS, Entitlement, FinishName } from './catalog';

// (the owner's own copy in owner mode lends every store paint: ultra/bridge.ts)
export const has = (id: string) => bought(id) || (lending() && entById(id)?.type === 'paint');
const KEY = 'ocu.store.equipped';
// (while they are lent, what is put on or taken off is kept beside the saved choice, never over it, as the wraps and bodies are in
// ultra/bridge.ts: '' is the factory paint)
const LENT = 'oc.owner.wears.paint';
const read = (key: string) => load<Locker | null>(key, null)?.paint ?? {};
interface Locker { paint: Record<string, string> }       // car id -> paint entitlement id

export interface EquippedPaint { id: string; name: string; hex: number; finish: { metalness: number; roughness: number; clearcoat: number; clearcoatRoughness: number; flake: boolean }; caliper?: { hex: number; metal: boolean } }

// gloss and satin are solid colours (no metallic flake); metallic and pearl keep the car's flake
const FLAKE: Record<FinishName, boolean> = { gloss: false, satin: false, metallic: true, pearl: true };
export function finishOf(name: FinishName) {
  const f = COSMETICS.paint_finishes[name];
  return { metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: f.clearcoatRoughness, flake: FLAKE[name] };
}

const fits = (e: Entitlement | null, car: string) => !!e && e.type === 'paint' && (e.cars === 'all' || e.cars === car);

export function equippedPaint(car: string): EquippedPaint | null {
  const id = (lending() ? read(LENT)[car] : undefined) ?? read(KEY)[car];
  const e = id ? entById(id) : null;
  if (!e || !fits(e, car) || !has(e.id) || !e.hex || !e.finish) return null;
  return paintOf(e);
}
const hexOf = (h: string) => parseInt(h.slice(1), 16);
/** a store paint as the car wears it: its colour, its finish (its own numbers when it has them) and, for a finish
 *  that comes with matching brake calipers (the Founders Collection), their colour */
export function paintOf(e: Entitlement): EquippedPaint {
  return { id: e.id, name: e.name, hex: hexOf(e.hex!), finish: e.tune ? { ...e.tune } : finishOf(e.finish!), ...(e.caliper ? { caliper: { hex: hexOf(e.caliper.hex), metal: !!e.caliper.metal } } : {}) };
}
/** the Founders Collection's five finishes, in the owner's order (owned or not: the garage shows them locked) */
export const FOUNDERS_COLLECTION = COSMETICS.entitlements.filter((e) => e.type === 'paint' && e.series === 'founders-collection');
export const equippedPaintId = (car: string) => equippedPaint(car)?.id ?? null;

// null puts the factory paint back
export function equipPaint(car: string, id: string | null): boolean {
  if (id && (!fits(entById(id), car) || !has(id))) return false;
  if (lending()) { save(LENT, { paint: { ...read(LENT), [car]: id ?? '' } }); emit(); return true; }
  const l = load<Locker>(KEY, { paint: {} });
  const paint = { ...(l.paint ?? {}) };
  if (id) paint[car] = id; else delete paint[car];
  save(KEY, { ...l, paint });
  emit();
  return true;
}

// the paints you own, for the picker
export const ownedPaints = (car: string) => COSMETICS.entitlements.filter((e) => fits(e, car) && has(e.id));

// does this grant show up in the game yet? (a paint whose status is still build does not)
const SHOWN = new Set(['badge-founder-26', 'frame-founder-runcard', 'car-oc-hyper', 'plaque-founder-edition', 'graphics-ultra', 'cast-pack-duo-characters', 'cast-pack-duo-scarlatta']);
export const inGame = (id: string) => { const e = entById(id); return (e?.type === 'paint' && e.status !== 'build') || SHOWN.has(id); };
