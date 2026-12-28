// The Garage's one badge rule (owner's list of 2026-12-27; control/garage-2026-12-27/design/direction.md): which of the four
// ranks every car and colour wears. An item that comes from an After Hours Case wears exactly the tier of the cases' own table
// (ultra/rules.ts), never another; everything else goes by how it becomes yours. The lines are what "What the badges mean" says.
import type { CarDef } from '../../game/cars';
import { CAR_MILES } from '../../game/progress';
import { ITEMS, TEMPESTA } from '../../ultra/rules';
import type { Rank } from '../../ultra/Rarity';

export const RANKS: readonly Rank[] = ['common', 'rare', 'epic', 'ultra'];
export const rankName = (r: Rank) => r[0].toUpperCase() + r.slice(1);
const RARE_MILES = 300;
export const BADGE_LINES: Record<Rank, string> = {
  common: 'Comes with the car, or opens early as you drive',
  rare: `Earned: with cash, at a venue, or by ${RARE_MILES} miles`,
  epic: "Packs, collections, Founders' Road, and Epic case items",
  ultra: 'Numbered, an Ultra case item, or made from Ultra items',
};

export function carRank(c: CarDef, founderEdition: boolean): Rank {
  if (c.id === TEMPESTA.car) return TEMPESTA.tier;
  if (c.founder) return founderEdition ? 'ultra' : 'epic';
  if (c.pack) return 'epic';
  return ((CAR_MILES as Record<string, number>)[c.id] ?? 0) >= RARE_MILES ? 'rare' : 'common';
}
/** the OC Vespera: made from two Ultra items */
export const BODY_RANK: Rank = 'ultra';
/** the OC Halo: an Epic case item (owner, 2026-12-23) */
export const HALO_RANK: Rank = 'epic';
/** a colour of the car's own list: `numbered` for the Founder Edition's Glacier Silver */
export const paintRank = (p: { cash?: number; legend?: string }, numbered: boolean): Rank => (numbered ? 'ultra' : p.cash || p.legend ? 'rare' : 'common');
/** a wrap from Rewards: its case tier, or, never in a case, a pack's or a collection's */
export const wrapRank = (id: string): Rank => ITEMS.find((i) => i.id === id)?.tier ?? 'epic';
/** the Founders Collection's finishes: a pack */
export const PACK_RANK: Rank = 'epic';
