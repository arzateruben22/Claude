// The Garage's one badge rule (owner's list of 2026-12-27; control/garage-2026-12-27/design/direction.md): which of the four
// ranks every car and colour wears. An item that comes from an After Hours Case wears exactly the tier of the cases' own table
// (ultra/rules.ts), never another; everything else goes by how it becomes yours. The lines are what "What the badges mean" says.
// The owner's two own calls (2026-12-28, "make rovente ultra and the vespera epic instead"): a pack's car is Ultra and the OC
// Vespera is Epic. Neither is a case item (the Rovente comes only with its pack; the Vespera is granted for holding its two
// parts, rules.ts kind 'collection'), so both are this page's badge alone: no case, odds table or price reads them.
import type { CarDef } from '../../game/cars';
import { CAR_MILES } from '../../game/progress';
import { HYPERCAR_MYSTERY } from '../../game/mystery';
import { ITEMS, TEMPESTA } from '../../ultra/rules';
import type { Rank } from '../../ultra/Rarity';

export const RANKS: readonly Rank[] = ['common', 'rare', 'epic', 'ultra'];
export const rankName = (r: Rank) => r[0].toUpperCase() + r.slice(1);
/** the Garage's row (owner, 2026-12-28: "let's display these in order of rarity"): the lowest rank first and the rarest last; cards of
 *  one rank keep the order they came in, and a card with no rank (an owner's study) stays behind them all */
export const byRank = <T extends { rank: Rank | null }>(list: T[]): T[] => {
  const at = (e: T) => (e.rank ? RANKS.indexOf(e.rank) : RANKS.length);
  return list.map((e, i) => ({ e, i })).sort((a, b) => at(a.e) - at(b.e) || a.i - b.i).map((x) => x.e);
};
const RARE_MILES = 300;
export const BADGE_LINES: Record<Rank, string> = {
  common: 'Comes with the car, or opens early as you drive',
  rare: `Earned: with cash, at a venue, or by ${RARE_MILES} miles`,
  epic: HYPERCAR_MYSTERY ? 'Collections, pack colours, and Epic case items' : "Collections, pack colours, Founders' Road, and Epic case items",
  ultra: HYPERCAR_MYSTERY ? "The mystery car, a pack's car, or an Ultra case item" : "Numbered, a pack's car, or an Ultra case item",
};

export function carRank(c: CarDef, founderEdition: boolean): Rank {
  if (c.id === TEMPESTA.car) return TEMPESTA.tier;
  if (c.founder) return founderEdition ? 'ultra' : 'epic';
  if (c.pack) return 'ultra';
  return ((CAR_MILES as Record<string, number>)[c.id] ?? 0) >= RARE_MILES ? 'rare' : 'common';
}
/** the OC Vespera: a collection (its two parts are Ultra case items and keep that badge; the body they make is Epic) */
export const BODY_RANK: Rank = 'epic';
/** a colour of the car's own list: `numbered` for the Founder Edition's Glacier Silver */
export const paintRank = (p: { cash?: number; legend?: string }, numbered: boolean): Rank => (numbered ? 'ultra' : p.cash || p.legend ? 'rare' : 'common');
/** a wrap from Rewards: its case tier, or, never in a case, a pack's or a collection's */
export const wrapRank = (id: string): Rank => ITEMS.find((i) => i.id === id)?.tier ?? 'epic';
/** the Founders Collection's finishes: a pack */
export const PACK_RANK: Rank = 'epic';
