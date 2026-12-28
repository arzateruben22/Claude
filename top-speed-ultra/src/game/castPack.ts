// The pack characters' lock (owner, 2026-11-11/12): "Chad" and "Chadaline" (src/onfoot/cast.ts CAST_PACK) are playable
// only with the pack. ONE rule, read by the picker, the cockpit's arms (Game.configureCar) and the on-foot avatar
// (src/onfoot/lot57/driver.ts):
//   - the store's entitlement 'cast-pack-duo-characters' (src/store/entitlements.ts has): what a purchase would grant.
//     The pack is not on sale (catalog.json: available false), so no one holds it today;
//   - or, in a TEST-MODE build only (src/store/config.ts CONFIG.live false: every build today), the TEST unlock: a
//     switch the picker shows, clearly labelled TEST, saved as Settings.packTest. It is not a purchase: it grants no
//     store entitlement, writes no receipt, and a live build ignores it.
// Without either, a saved pack character is not played: the game falls back to the look without a character, and the
// picker shows the two as locked ("coming soon, $12.99, 18+"), with their preview and turntable.
import { CONFIG } from '../store/config';
import { SAYS_TEST } from '../platform';
import { has } from '../store/entitlements';
import { skuById } from '../store/catalog';
import { CAST_PACK, playable, CastEntry } from '../onfoot/cast';
import { LUNA } from '../ultra/rules';
import { ownsUltra } from '../ultra/bridge';

/** the owner's copy (and our own tests' build): the switch that lends the pack is offered (never in a live or public build) */
export const packTestOffered = (): boolean => !CONFIG.live && !CONFIG.preview;   // test builds only, never the public build
/** that switch's words, in the character picker and on the pack car's garage card */
export const packSwitch = (on: boolean): string => (SAYS_TEST ? 'TEST: ' : '') + (on ? 'lock the pack again' : 'try the pack').replace(/^./, (c) => (SAYS_TEST ? c : c.toUpperCase()));
/** the store's entitlement for the pack's two characters (a purchase; none can be made today) */
export const packOwned = (): boolean => has(CAST_PACK.entitlement);
export function packUnlocked(s: { packTest?: boolean } | null | undefined): boolean {
  return packOwned() || (packTestOffered() && s?.packTest === true);
}
// The pack's car (owner, 2026-12-01): the Rossini Scarlatta (src/game/cars.ts, `pack`) is drivable only with the pack,
// by the same ONE rule: the store's entitlement 'cast-pack-duo-scarlatta' (cosmetics.json: a store car, outside the
// garage's slots, as the Founder Edition's grant is), or in a test-mode build the same TEST switch the characters use
// (Settings.packTest). Game.syncStoreCars puts it in the garage while either holds and takes it out when neither does.
export const PACK_CAR = { id: 'rossini-scarlatta', entitlement: 'cast-pack-duo-scarlatta' } as const;
export const packCarOwned = (): boolean => has(PACK_CAR.entitlement);
export function packCarUnlocked(s: { packTest?: boolean } | null | undefined): boolean {
  return packCarOwned() || (packTestOffered() && s?.packTest === true);
}
// The case characters (Luna, 2026-12-22): playable while the Ultra wallet owns her, from a case or bought directly, and
// only while her switch is on (src/ultra/rules.ts LUNA.on: her model is in the game). No TEST unlock: the test wallet is one.
export const caseUnlocked = (id: string): boolean => LUNA.on && id === LUNA.character && ownsUltra(LUNA.item);
/** the character a save plays as: null for no character, for a pack character while the pack is locked, or for a case
 *  character not owned */
export const playableCharacter = (s: { character?: string; packTest?: boolean }): CastEntry | null => playable(s.character, packUnlocked(s), caseUnlocked);
/** the pack's price as the store's catalog has it ("$12.99"), its age rule, and whether it is on sale */
export function packOffer() {
  const sku = skuById(CAST_PACK.sku);
  return { price: sku ? '$' + (sku.price_cents / 100).toFixed(2) : '', age: 18, onSale: !!sku?.available, name: sku?.name ?? 'Chad pack' };
}
