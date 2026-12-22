// What the Store's two OC Hypercar cards show, for every kind of player and every answer from the store's server (owner,
// 2026-12-21; owner-refs/briefs/founder-200-2026-12-21.md). Pure, with no imports but the run's size, so
// tests/founder-200.mjs can walk through every case; src/ui/Store.tsx draws what it says. The rules:
//   - one of the 333 can be bought by anyone who doesn't have one, the regular or the earned car no bar, while there is one;
//   - a Founder Edition's owner is never offered the regular car, and nobody is sold a regular car they already have;
//   - "how many are left" is the server's own count, shown only when the store is live and the server has answered; without an
//     answer nothing is offered, because no number could be held;
//   - no timers, no hurry, no number made up here.
import { FOUNDER_LIMIT } from '../game/founder';

/** the store's server, as this visit knows it: still asking, no answer, or what it said (from a live store only: `left`, and
 *  `soldOut`, every number given out; 0 left without it means that the last ones are being paid for) */
export type ServerSays = 'asking' | 'silent' | { live: boolean; onSale: string[]; left: number | null; soldOut?: boolean };
export interface Visit {
  /** test: this build charges nothing; live: Stripe; preview: the public build before live mode; app: the iPhone app */
  shop: 'test' | 'live' | 'preview' | 'app';
  server: ServerSays;
  /** a checkout was told just now that all of them are given out ('gone'), or that every one left is being paid for ('held') */
  told: false | 'gone' | 'held';
  /** this browser opened a payment page for one that can still be open: the number is held for this very player */
  paying: boolean;
}
/** what this player has: the Founder Edition's plaque, the car from the store (either item), the car earned by driving */
export interface Has { plaque: boolean; car: boolean; earned: boolean }

export type FounderCard = { state: 'yours' | 'gone' | 'held' | 'asking' | 'silent' | 'soon' } | { state: 'buy'; left: number | null };
export function founderCard(has: Has, v: Visit, sku: string): FounderCard {
  if (has.plaque) return { state: 'yours' };
  if (v.shop === 'preview') return { state: 'soon' };
  if (v.told) return { state: v.told };
  if (v.shop !== 'live') return { state: 'buy', left: null };
  if (v.server === 'asking' || v.server === 'silent') return { state: v.server };
  if (!v.server.onSale.includes(sku)) return { state: 'soon' };
  if (!v.server.live) return { state: 'buy', left: null };          // a live build on the server's test keys: no count
  const left = v.server.left;
  if (left === null || !Number.isInteger(left) || left < 0) return { state: 'silent' };
  // (whoever holds the last number and only stepped back from Stripe's page can go back to it: the server gives the same page)
  return left > 0 ? { state: 'buy', left } : v.paying ? { state: 'buy', left: null } : { state: v.server.soldOut ? 'gone' : 'held' };
}

/** nobody is sold a regular car they already have, however they came by it (the server can't see an earned one) */
export const HAVE_IT = 'The OC Hypercar is in your garage already, so there is nothing to buy.';

export type RegularCard = { state: 'hidden' | 'bought' | 'earned' | 'buy' | 'soon' };
export function regularCard(has: Has, v: Visit, sku: string): RegularCard {
  if (has.plaque) return { state: 'hidden' };
  if (has.car) return { state: 'bought' };
  if (has.earned) return { state: 'earned' };
  if (v.shop === 'preview' || (v.shop === 'live' && typeof v.server === 'object' && !v.server.onSale.includes(sku))) return { state: 'soon' };
  return { state: 'buy' };
}

// ------------------------------------------------------------------------------------------- the cards' words
/** the line over the Founder Edition's name: how many were made, or how many are left when a live store has said so */
export const runLine = (c: FounderCard) => (c.state === 'buy' && c.left !== null ? `${c.left} of ${FOUNDER_LIMIT} left` : `${FOUNDER_LIMIT} made, ever`);
/** the free way, said on both cards */
export const FREE_ROUTE = '400 active miles and a 4:00 Heat 5 chase, with no deadline';
export const founderFree = (has: Has) => (has.earned ? 'You earned the OC Hypercar free by driving. This one drives the same: it adds the number and the look.'
  : has.car ? 'You have the regular OC Hypercar. This one drives the same: it adds the number and the look.'
  : `Free instead: earn the regular OC Hypercar by driving. ${FREE_ROUTE[0].toUpperCase() + FREE_ROUTE.slice(1)}.`);
export const regularFree = (c: RegularCard) => (c.state === 'earned' ? 'You earned it free by driving. It\u2019s yours for good.'
  : c.state === 'bought' ? 'It\u2019s in your garage. Everyone can also earn it free by driving.'
  : `Free instead: earn it by driving. ${FREE_ROUTE[0].toUpperCase() + FREE_ROUTE.slice(1)}.`);
/** the garage card of a player who doesn't have the car: what is free and what the Store adds */
export const HYPERCAR_WAYS = 'Free by driving, or in the Store. The Founder Edition, in the Store only, adds a number, Glacier Silver, Founder Ice, Founder Fire, a wheel emblem of its own and Ultra graphics.';
/** in place of the Founder Edition's Buy button */
export const founderStop: Record<'gone' | 'held' | 'asking' | 'silent', string> = {
  gone: `All ${FOUNDER_LIMIT} are taken`,
  held: 'Every number that is left is being paid for right now. If somebody doesn\u2019t finish, theirs goes back. Try again in a few minutes.',
  asking: 'Checking how many are left',
  silent: 'The store isn\u2019t answering, so no number can be held for you right now.',
};
/** a payment through Apple that found no number left (Apple gives refunds itself): what happened, said plainly */
export const APPLE_REFUND_URL = 'https://reportaproblem.apple.com';
export const noNumber = {
  title: 'No number was left when your payment went through',
  what: 'You paid for a Founder Edition, and we had no number to give you. You have the regular OC Hypercar now: the same car, without the number and the founder look.',
  how: ['Open reportaproblem.apple.com and sign in with your Apple ID.', 'Choose "Request a refund", then the OC Hypercar Founder Edition.', 'Apple decides. If it refunds you, the car goes back too.'],
};
/** ...and one for a player who already had a number */
export const secondNumber = {
  title: 'You already have a Founder Edition',
  what: 'This second payment gave you nothing new: it is one to a player.',
  how: [...noNumber.how.slice(0, 2), 'Apple decides. Your Founder Edition and its number stay yours.'],
};
/** what deleting the game account does to a Founder Edition, said before it is deleted: `waiting`, one that Apple is still
 *  waiting to be allowed to charge for (Ask to Buy) */
export const deletingLoses = (o: { plaque: boolean; waiting: boolean }): string[] => [
  ...(o.plaque ? ['Your Founder Edition\u2019s number, plaque and paint go with this account for good. They can\u2019t be restored or bought again.'] : []),
  ...(o.waiting ? ['A Founder Edition is still waiting for a parent\u2019s OK. If they say yes after you delete the account, Apple charges for it and you get nothing: cancel the request first, or wait for it.'] : []),
];
