// Mara's Counter (PROJECT_OC_HOUSE.md section 6.6): the earned, no-chance path to a specific card. Cash only, never gems.
// Today's Common (2 copies, 300) and Rare (1, 700); this week's Epic (1, 2,500) and Legendary (1, 10,000), Monday to
// Sunday. The same offers for everyone (seeded by the local day or week and the live pool); each can be bought once.
import { dayKey, weekKey } from '../progress';
import { D, maxCopies, type Live } from './config';
import { addCopies, held, pend, poolCards } from './cards';
import { hash32, rng } from './rng';
import { RARITIES, type CardId, type HouseSave, type Rarity, type Wallet } from './types';

export interface Offer { id: string; rarity: Rarity; card: CardId; copies: number; cash: number; weekly: boolean; bought: boolean }

/** the offers now: one per rarity with a live card (id 'C:2027-01-04' for a day, 'E:w2027-01-04' for a week) */
export function offers(s: HouseSave, now: number, live: Live): Offer[] {
  const out: Offer[] = [], pool = poolCards('all', live);
  for (const r of RARITIES) {
    const o = D.counter[r], list = pool[r];
    if (!list.length) continue;
    const id = o.weekly ? `${r}:w${weekKey(now)}` : `${r}:${dayKey(now)}`;
    const c = list[Math.floor(rng(hash32('counter', id))() * list.length)];
    out.push({ id, rarity: r, card: c.id, copies: o.copies, cash: o.cash, weekly: !!o.weekly, bought: s.counter.bought.includes(id) });
  }
  return out;
}

/** why an offer can't be bought now, or null */
export function whyNotBuy(s: HouseSave, id: string, cash: number, now: number, live: Live): string | null {
  const o = offers(s, now, live).find((x) => x.id === id);
  if (!o) return 'That offer is not on the counter now';
  if (o.bought) return 'Already bought: a new one comes ' + (o.weekly ? 'on Monday' : 'tomorrow');
  const r = o.rarity, room = maxCopies(r) - held(s, o.card) - pend(s, o.card);
  if (room <= 0) return 'That card is at its maximum';
  if (!(cash >= o.cash)) return `${Math.ceil(o.cash - cash).toLocaleString()} more cash needed`;
  return null;
}

/** buy an offer with cash (once); the copies arrive at once, never more than the card can still take */
export function buy(s: HouseSave, id: string, wallet: Wallet, now: number, live: Live): { card: CardId; added: number; found: boolean } | null {
  if (whyNotBuy(s, id, wallet.cash(), now, live)) return null;
  const o = offers(s, now, live).find((x) => x.id === id)!;
  const room = maxCopies(o.rarity) - held(s, o.card) - pend(s, o.card);
  wallet.add(-o.cash);
  const r = addCopies(s, o.card, Math.min(o.copies, room), now);
  s.counter.bought.push(id);
  if (s.counter.bought.length > D.counter.keep) s.counter.bought.splice(0, s.counter.bought.length - D.counter.keep);
  return { card: o.card, added: r.added, found: r.found };
}
