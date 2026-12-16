// Gems (PROJECT_OC_HOUSE.md section 7): the wallet in buckets (earned on this device; bought, a mirror of the server
// wallet slice 6 adds; test, StoreKit test gems wiped at live), the ledger, spending (earned gems first), the price
// table and the money beside every price. No purchase code: nothing here sells or grants bought gems, and nothing here
// touches cash (credits), XP, miles or Road Points. Gems never become cash.
import { D } from './config';
import type { GemLedgerEntry, GemSave, Rarity } from './types';

export const freshGems = (): GemSave => ({ v: 1, earned: 0, boughtMirror: 0, test: 0, ledger: [] });

function log(g: GemSave, e: GemLedgerEntry) {
  g.ledger.push(e);
  if (g.ledger.length > D.guardrails.ledgerMax) g.ledger.splice(0, g.ledger.length - D.guardrails.ledgerMax);
}
/** free gems (play only): into the earned bucket, with a ledger line */
export function earn(g: GemSave, n: number, src: string, now: number, ref?: string): number {
  if (!(n > 0) || !Number.isInteger(n)) return 0;
  g.earned += n;
  log(g, { at: now, delta: n, bucket: 'earned', src, ...(ref ? { ref } : {}) });
  return n;
}
/** what can be spent: the earned bucket, plus the test and bought buckets when bought gems may be spent here */
export const balance = (g: GemSave, bought = false) => g.earned + (bought ? g.test + g.boughtMirror : 0);
/** spend gems, earned first, then test, then bought (when allowed): false and nothing taken if short */
export function spend(g: GemSave, n: number, src: string, now: number, opts: { bought?: boolean; ref?: string } = {}): boolean {
  if (!(n > 0) || !Number.isInteger(n) || balance(g, !!opts.bought) < n) return false;
  let left = n;
  const take = (bucket: 'earned' | 'test' | 'bought') => {
    const key = bucket === 'bought' ? 'boughtMirror' : bucket;
    const k = Math.min(g[key], left);
    if (k > 0) { g[key] -= k; left -= k; log(g, { at: now, delta: -k, bucket, src, ...(opts.ref ? { ref: opts.ref } : {}) }); }
  };
  take('earned');
  if (opts.bought) { take('test'); take('bought'); }
  return left === 0;
}

// ------------------------------------------------------------------------------------------------ prices and money
/** a chosen copy of a card you have found: Common 10, Rare 30, Epic 150, Legendary 600 */
export const copyPrice = (r: Rarity) => D.directGems[r];
/** paid time: 10 gems an hour left, rounded up, at least 1; linear (no "almost done" price) */
export const timePrice = (msLeft: number) => Math.max(1, Math.ceil(Math.max(0, msLeft) / 3600000 * D.gems.speedPerHour));
/** a gem's money: 1 gem = 1 US cent (the packs are flat: $0.99 for 100 to $49.99 for 5,000, no bonus gems) */
export function money(gems: number): string {
  const cents = Math.round(gems);
  const d = Math.floor(cents / 100), c = cents % 100;
  return `$${d.toLocaleString('en-US')}.${String(c).padStart(2, '0')}`;
}
/** every gem price with its money beside it: "150 gems ($1.50)" */
export const priceText = (gems: number) => `${gems.toLocaleString('en-US')} gem${gems === 1 ? '' : 's'} (${money(gems)})`;
/** the licence line for the pack sheet (California AB 2426) */
export const LICENCE = 'Gems are a licence to use in-game items. They are not money and have no cash value.';

/** a gem pack by its App Store product id (data.json packs; no purchase code here) */
export const packFor = (id: string) => D.packs.find((p) => p.id === id) ?? null;

/** Legendary chosen copies bought with gems on a local day (one a day): counted from the ledger */
export function legendaryCopiesOn(g: GemSave, day: string, dayOf: (ms: number) => string, isLegendary: (ref: string) => boolean): number {
  const refs = new Set<string>();
  for (const e of g.ledger) if (e.src === 'copy' && e.delta < 0 && e.ref && dayOf(e.at) === day && isLegendary(e.ref)) refs.add(`${e.at}:${e.ref}`);
  return refs.size;
}
