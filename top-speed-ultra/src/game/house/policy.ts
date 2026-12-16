// Who may do what, where (PROJECT_OC_HOUSE.md sections 10.2 to 10.4): the age bands, the storefront table
// (regions.json) and the spending guardrails. Fails closed: an unknown age counts as under 13 for buying and as under 18
// for chance and paid time; an unknown storefront, or a feature this file does not know, allows nothing paid.
// These are the table's answers; HouseBook.allowed() also asks what has shipped (nothing paid in slice 1).
import regions from './regions.json';
import { D } from './config';
import type { AgeBand } from './types';

export type Feature =
  | 'house' | 'freeCrates'        // the house, free crates, cards, the Counter, the Workbench: everyone, everywhere
  | 'spendEarned'                  // chosen copies with earned gems
  | 'spendBought'                  // chosen copies with bought gems (13+)
  | 'gemPacks'                     // buying gems (13+; 13 to 17 with a parent's yes)
  | 'gemCrates'                    // the Gold Key and Showroom crates (18+, where on, not hidden)
  | 'paidTime';                    // open now, finish now, the early slot and crew (18+, where on)
export const FEATURES: Feature[] = ['house', 'freeCrates', 'spendEarned', 'spendBought', 'gemPacks', 'gemCrates', 'paidTime'];
export const PAID: Feature[] = ['spendBought', 'gemPacks', 'gemCrates', 'paidTime'];

export interface Row { packs: boolean; crates: boolean; time: boolean; chosen: 'all' | 'earned' | 'off'; minorGemsOff?: boolean; why: string }
interface Regions { version: string; rows: Record<string, Row>; groups: Record<string, string[]> }
export const REGIONS = regions as unknown as Regions;

/** the storefront's row: its own, else its group's, else 'unknown'; no storefront (null, the web build) is 'web' */
export function rowFor(storefront: string | null | undefined): { key: string; row: Row } {
  if (storefront == null || storefront === '') return { key: 'web', row: REGIONS.rows.web };
  const code = String(storefront).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return { key: 'unknown', row: REGIONS.rows.unknown };
  if (code !== 'EU' && code !== 'WEB' && code !== 'UNKNOWN' && REGIONS.rows[code]) return { key: code, row: REGIONS.rows[code] };
  for (const [g, members] of Object.entries(REGIONS.groups)) if (members.includes(code)) return { key: g, row: REGIONS.rows[g] };
  return { key: 'unknown', row: REGIONS.rows.unknown };
}

/** the stored age answer as a band: today's 'ok' (13 or over, asked before the bands) is 'teen' until asked again */
export function ageBandOf(stored: unknown): AgeBand {
  return stored === 'ok' ? 'teen' : stored === 'teen' || stored === 'adult' || stored === 'under13' ? stored : 'unknown';
}

export interface PolicyCtx { age: AgeBand; storefront: string | null | undefined; hideCrates?: boolean; parentYes?: boolean }
/** the table's answer for a feature (section 10.2 x section 10.4) */
export function allowed(feature: Feature, ctx: PolicyCtx): boolean {
  const { row } = rowFor(ctx.storefront);
  const adult = ctx.age === 'adult', teen = ctx.age === 'teen';
  switch (feature) {
    case 'house': case 'freeCrates': return true;
    case 'spendEarned': return row.chosen !== 'off';
    case 'spendBought': return row.chosen === 'all' && (adult || teen);
    case 'gemPacks': return row.packs && (adult || (teen && !!ctx.parentYes && !row.minorGemsOff));
    case 'gemCrates': return row.crates && adult && !ctx.hideCrates;
    case 'paidTime': return row.time && adult;
    default: return false;
  }
}

// ------------------------------------------------------------------------------------------------ spending guardrails
// (slice 6 sells packs; these are the rules it calls. Defaults: section 18 Q1.)
export interface CapPrefs { capCents?: number; raise?: { cents: number; at: number } }
export interface Purchase { at: number; cents: number }
const H = 3600000, G = D.guardrails;

/** the spending cap now, in cents per 30 days: adults $50 (raised up to $200 only after a 72 h wait; a cut is at
 *  once); teens $10 by default, $20 at most (the parent's setting); under 13 and unknown 0 */
export function capFor(age: AgeBand, prefs: CapPrefs, now: number): number {
  if (age === 'teen') return Math.max(0, Math.min(G.teenMaxCents, prefs.capCents ?? G.teenCapCents));
  if (age !== 'adult') return 0;
  let cap = Math.max(0, Math.min(G.adultMaxCents, prefs.capCents ?? G.adultCapCents));
  if (prefs.raise && now - prefs.raise.at >= G.raiseWaitHours * H) cap = Math.max(cap, Math.min(G.adultMaxCents, prefs.raise.cents));
  return cap;
}
/** a new cap asked for: a cut lands at once (and drops a pending raise); a raise waits 72 h (adults) */
export function setCap(age: AgeBand, prefs: CapPrefs, cents: number, now: number): CapPrefs {
  const cur = capFor(age, prefs, now);
  if (age === 'teen') return { capCents: Math.max(0, Math.min(G.teenMaxCents, cents)) };
  if (age !== 'adult') return { capCents: 0 };
  if (cents <= cur) return { capCents: Math.max(0, cents) };
  return { capCents: cur, raise: { cents: Math.min(G.adultMaxCents, cents), at: now } };
}
/** cents spent in the last 30 days */
export const spent30 = (purchases: Purchase[], now: number) => purchases.filter((p) => now - p.at < G.capWindowDays * 24 * H && p.at <= now).reduce((a, p) => a + p.cents, 0);
/** after 3 purchases in 24 hours, the pause sheet shows the 30-day total before the next (one tap to continue) */
export const pauseDue = (purchases: Purchase[], now: number) => purchases.filter((p) => now - p.at < G.pauseWindowHours * H && p.at <= now).length >= G.pauseAfter;
/** why a pack can't be bought now, or null: the storefront and age table, then the cap */
export function whyNotPack(ctx: PolicyCtx & { prefs: CapPrefs; purchases: Purchase[]; cents: number; now: number }): string | null {
  if (!allowed('gemPacks', ctx)) return ctx.age === 'teen' && !ctx.parentYes ? "Gems need a parent's yes" : 'Gems are not sold here';
  const cap = capFor(ctx.age, ctx.prefs, ctx.now), spent = spent30(ctx.purchases, ctx.now);
  if (spent + ctx.cents > cap) return `Over your limit: $${(spent / 100).toFixed(2)} of $${(cap / 100).toFixed(2)} spent in 30 days`;
  return null;
}
