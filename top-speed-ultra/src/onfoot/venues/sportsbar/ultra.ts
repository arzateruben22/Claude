// Ultra graphics on the walking pages: Vega & Vinnie's and Lot 57 (../../main.ts) both ask the game's one gate here
// (src/store/ultra.ts; owner, 2026-12-21, a paid add-on). Open: whoever has the `graphics-ultra` entitlement, and every
// test build (today's builds) unless its test switch shows the lock. Nothing in the address opens it: ?ultra=1 and
// ?quality=ultra ask for it, and a page without it draws Low. There is no price or purchase on these pages: a locked button
// says so and names the place, Settings > Graphics in the game. HD, the pages' own middle setting, stays free.
import { ultraAllowed } from '../../../store/ultra';

export type UltraSource = 'open' | null;
export function ultraEntitlement(): { unlocked: boolean; by: UltraSource } {
  return ultraAllowed() ? { unlocked: true, by: 'open' } : { unlocked: false, by: null };
}
export const ULTRA_LOCKED = 'Ultra is an add-on. See it in the game: Settings, then Graphics.';

/** the quality ids: low, hd and ultra (Lot 57's P1d names, merged at S4); 'high', the name before P1d, is still read
 *  as HD so older links and tests keep working */
export function asQuality(s: string | null | undefined): 'low' | 'hd' | 'ultra' | null {
  if (s === 'hd' || s === 'high') return 'hd';
  if (s === 'low' || s === 'ultra') return s;
  return null;
}
