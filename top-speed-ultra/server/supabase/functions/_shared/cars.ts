// The OC Hypercar on the server: the run of 333 Founder Editions, and the regular car beside it (owner, 2026-12-21;
// owner-refs/briefs/founder-200-2026-12-21.md). Shared by create-checkout (a number is held before any payment page opens),
// stripe-webhook and Apple's receipts and notifications (a payment is turned into items). The database counts, in migration
// 0008; nothing here decides who gets a number, and nothing here takes a browser's word for one.
import { rest, stripe, stripeLive, skuById, allGrants, SKUS, type ServerSku } from './store.ts';

export const FOUNDER = 'hypercar-founder';
export const REGULAR = 'hypercar-regular';
/** the two OC Hypercar items: the database settles their payments, in one transaction */
export const isCar = (s: ServerSku) => s.grants.includes('car-oc-hyper');
/** ...and the Ultra graphics add-on's (owner, 2026-12-21), because the Founder Edition includes it: paid from a page left
 *  open after the player got it that way, it is refused and refunded, as a second regular car is */
export const isSettled = (s: ServerSku) => isCar(s) || s.sku === 'ultra-graphics';
/** a test purchase (Stripe's test keys, Apple's sandbox) is counted in a run of its own, so it never touches the real 333 */
export const runOf = (sku: string, test: boolean) => (test ? sku + ':test' : sku);

// Stripe's page can't be set to close in under 30 minutes, so it closes after 31, and the hold lasts 45: it outlives the page
// by enough for Stripe's word of a payment made in the last minute to arrive. If no word has come by then the number stays
// kept, and Stripe is asked (paid.ts settleLate). Apple doesn't say how long its sheet may
// stay open; the app's hold is as long, and is given back when Apple says the player cancelled.
export const PAGE_SECONDS = 31 * 60;
export const HOLD_SECONDS = 45 * 60;

// a test page from before the live keys, which can't see it: nothing real was ever paid on it, so it holds nothing back
const oldTest = (page: string) => page.startsWith('cs_test_') && stripeLive();
// Stripe, with "no answer" as null in place of an exception
const ask = async <T>(method: 'GET' | 'POST', path: string) => { try { return await stripe<T>(method, path); } catch { return null; } };

// ------------------------------------------------------------------------------------------- before a payment: the hold
type Hold = { hold: string; expires_at: string } | { page: string; live: boolean } | { refused: 'none_left' | 'all_held' | 'owned' | 'too_many' };
export type Stop = 'sold_out' | 'all_held' | 'owned' | 'too_many' | 'paid' | 'down';
/** a hold that is this player's; or the payment page they already have open; or why not */
export type Reserved = { hold: string; until: string } | { url: string } | { stop: Stop };

/** Keep a number for this player while they pay. One a player: someone who comes back to a page that is still open gets that
 *  same page, so nobody ever has two that can be paid. */
export async function reserve(user: string, item: ServerSku, test: boolean, channel: 'web' | 'app'): Promise<Reserved> {
  let dead: string | null = null;
  for (let i = 0; i < 2; i++) {
    const r: { ok: boolean; status: number; data: Hold } = await rest<Hold>('POST', 'rpc/take_hold', { p_user: user, p_sku: runOf(item.sku, test), p_channel: channel, p_seconds: HOLD_SECONDS, p_dead_page: dead });
    if (!r.ok) { console.error('take_hold', r.status, r.data); return { stop: 'down' }; }
    const h = r.data;
    if ('refused' in h) return { stop: h.refused === 'none_left' ? 'sold_out' : h.refused };
    if ('hold' in h) return { hold: h.hold, until: h.expires_at };
    // they have a payment page from before: Stripe knows whether it can still be paid
    const s = oldTest(h.page) ? { ok: true, data: { status: 'expired', url: null } } : await ask<{ status?: string; url?: string | null }>('GET', `checkout/sessions/${h.page}`);
    if (!s?.ok) return { stop: 'down' };
    if (s.data.status === 'open' && channel === 'web' && h.live && s.data.url) return { url: s.data.url };
    const end = s.data.status === 'complete' ? 'paid' : s.data.status === 'expired' ? 'closed' : await closePage(h.page);
    if (end !== 'closed') return { stop: end };
    dead = h.page;
  }
  return { stop: 'down' };
}

/** Make sure nobody can pay on this page any more. 'paid': somebody already has. */
export async function closePage(page: string): Promise<'closed' | 'paid' | 'down'> {
  if (oldTest(page)) return 'closed';
  if ((await ask('POST', `checkout/sessions/${page}/expire`))?.ok) return 'closed';
  const s = await ask<{ status?: string }>('GET', `checkout/sessions/${page}`);
  return s?.ok && s.data.status === 'expired' ? 'closed' : s?.ok && s.data.status === 'complete' ? 'paid' : 'down';
}

/** write the page on its hold; false: the hold is gone or was taken again meanwhile, so the page must not be used */
export const keepPage = async (hold: string, page: string) => { const r = await rest<boolean>('POST', 'rpc/hold_page', { p_hold: hold, p_page: page }); return r.ok && r.data === true; };
export const releaseHold = async (hold: string) => { const r = await rest<boolean>('POST', 'rpc/release_hold', { p_hold: hold }); return r.ok && r.data === true; };
/** Stripe says this page is closed for good (stripe-webhook): its hold goes back */
export async function releasePage(page: string): Promise<boolean> {
  const r = await rest<boolean>('POST', 'rpc/release_hold', { p_page: page });
  if (!r.ok) throw new Error(`release_hold ${r.status} ${JSON.stringify(r.data)}`);
  return r.data === true;
}

/** The player changed their mind: close their payment page at Stripe first, then give the number back. False when there is
 *  nothing to give back, or the page was paid after all. */
export async function giveBack(user: string, item: ServerSku, test: boolean): Promise<boolean> {
  const r = await rest<{ hold: string; page: string | null }[]>('GET', `serial_holds?user_id=eq.${user}&sku=eq.${encodeURIComponent(runOf(item.sku, test))}&select=hold,page`);
  const h = r.ok ? r.data[0] : undefined;
  if (!h || (h.page && (await closePage(h.page)) !== 'closed')) return false;
  return await releaseHold(h.hold);
}

/** how many Founder Editions can be bought right now, by the database's own count, and whether all of them are given out (none
 *  left can also mean that the last ones are being paid for); null when it didn't answer. `late`: pages to ask Stripe about */
export interface Count { left: number; sold_out: boolean; late: number }
export async function founderCount(): Promise<Count | null> {
  try { const r = await rest<Count>('POST', 'rpc/founder_count', {}); return r.ok && Number.isInteger(r.data?.left) ? r.data : null; } catch { return null; }
}
/** the payment pages whose time is up and that Stripe has said nothing about, each at most once a minute (paid.ts settleLate) */
export async function lateCheckouts(run: string): Promise<string[]> {
  const r = await rest<string[]>('POST', 'rpc/late_pages', { p_sku: run }).catch(() => null);
  if (!r?.ok) { console.error('late_pages', r?.status, r?.data); return []; }
  return r.data ?? [];
}

// ------------------------------------------------------------------------------------------- after a payment
export type Refused = 'window' | 'duplicate' | 'none_left' | 'owned';
export interface Settled { status: 'paid' | 'refused' | 'refunded' | 'ended'; why?: Refused | null; serial?: number | null; instead?: boolean }

/** Turn a paid purchase into items: the number, the grants, or a refusal, all in one database transaction. `instead`: what to
 *  give when no number is left and the money can't be sent back from here (Apple). */
export async function settle(purchase: string, grants: string[], instead?: ServerSku | null): Promise<Settled> {
  const r = await rest<Settled>('POST', 'rpc/settle_purchase', { p_purchase: purchase, p_grants: grants, ...(instead ? { p_instead_sku: instead.sku, p_instead: instead.grants } : {}) });
  if (!r.ok || !r.data?.status) throw new Error(`settle_purchase ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

/** Write what any other item gives. A test purchase's items are marked, and never replace a real one's. */
export async function giveItems(user: string, sku: string, grants: string[], test: boolean) {
  const r = await rest('POST', 'rpc/give_items', { p_user: user, p_sku: sku, p_grants: grants, p_test: test });
  if (!r.ok) throw new Error(`give_items ${r.status} ${JSON.stringify(r.data)}`);
}

// what each item can give, for the database to see what another purchase covers. `settled`: settle_purchase gives it
const GIVES = Object.fromEntries(SKUS.map((s) => [s.sku, { grants: allGrants(s), settled: isSettled(s) }]));
/** Take back what a refunded or ended purchase gave, unless another of the player's paid purchases gives it too: read and
 *  written in one transaction, which a payment settling at that moment waits for. A test purchase never keeps what a
 *  refunded real one gave. */
export async function takeBack(purchase: string, grants: string[]) {
  if (!grants.length) return;
  const r = await rest('POST', 'rpc/take_back', { p_purchase: purchase, p_grants: grants, p_catalog: GIVES });
  if (!r.ok) throw new Error(`take_back ${r.status} ${JSON.stringify(r.data)}`);
}

// ------------------------------------------------------------------------------------------- Apple
// The App Store products the server settles (ios-app/store/products.md; src/store/iap.ts IAP_PRODUCTS). The Founder Edition
// only: its number is the server's to give. The regular car needs no server: the phone checks it with Apple.
const APPLE: Record<string, string> = { hypercar_founder: FOUNDER };
export const isAppleCar = (product: string | undefined) => !!product && Object.hasOwn(APPLE, product);

/** an App Store transaction Apple has signed, its account and product checked (apple.ts) */
export interface AppleCar { id: string; product: string; revoked: boolean; cents: number; currency: string; test: boolean }
/** what the app tells the player: the car they have now, its number, and, when it isn't what they paid for, why */
export interface CarAnswer { edition: 'founder' | 'standard' | null; number: number | null; of: number | null; why?: 'none_left' | 'duplicate' | 'refunded' | 'no_account'; test: boolean }

/** Settle a Founder Edition paid through Apple, or take one back that Apple refunded. Every delivery of one transaction (the
 *  app's, Apple's own notification, a restore) gets the same answer. Null: the transaction belongs to another account.
 *  Apple gives refunds itself, so a payment with no number left gets the regular OC Hypercar at once, and is listed for the
 *  owner in apple_no_number. */
export async function settleApple(user: string, tx: AppleCar): Promise<CarAnswer | null> {
  const item = skuById(APPLE[tx.product]), regular = skuById(REGULAR);
  if (!item || !regular) throw new Error('the catalog has no OC Hypercar');
  const ins = await rest('POST', 'purchases?on_conflict=apple_transaction_id', {
    user_id: user, sku: item.sku, apple_transaction_id: tx.id, amount_cents: tx.cents, currency: tx.currency, test: tx.test,
    status: tx.revoked ? 'refunded' : 'paid', refunded_at: tx.revoked ? new Date().toISOString() : null,
  }, 'resolution=ignore-duplicates,return=minimal');
  if ((ins.data as { code?: string } | null)?.code === '23503') {
    // The account was deleted before Apple's word arrived (Ask to Buy, approved the next day). It can never succeed, so it is
    // written down for the owner, without who, and Apple is told it was received: the buyer's refund is Apple's to give.
    const r = await rest('POST', 'apple_no_account?on_conflict=apple_transaction_id', {
      apple_transaction_id: tx.id, sku: item.sku, amount_cents: tx.cents, currency: tx.currency, test: tx.test, ...(tx.revoked ? { refunded_at: new Date().toISOString() } : {}),
    }, 'resolution=merge-duplicates,return=minimal');
    if (!r.ok) throw new Error(`apple_no_account ${r.status}`);
    console.warn('apple: a payment for an account that was deleted. See apple_no_number');
    return { edition: null, number: null, of: null, why: tx.revoked ? 'refunded' : 'no_account', test: tx.test };
  }
  if (!ins.ok) throw new Error(`purchase insert ${ins.status} ${JSON.stringify(ins.data)}`);
  const row = await rest<{ id: string; user_id: string; sku: string; status: string; test: boolean }[]>('GET', `purchases?apple_transaction_id=eq.${encodeURIComponent(tx.id)}&select=id,user_id,sku,status,test`);
  if (!row.ok || !row.data[0]) throw new Error(`purchase read ${row.status}`);
  const p = row.data[0];
  if (p.user_id !== user) return null;
  if (tx.revoked || p.status === 'refunded') {
    // marking it refunded retires its number (0002's trigger); a refused one was never given anything
    if (p.status !== 'refunded') {
      const r = await rest('PATCH', `purchases?id=eq.${p.id}`, { status: 'refunded', refunded_at: new Date().toISOString() }, 'return=minimal');
      if (!r.ok) throw new Error(`purchase update ${r.status}`);
    }
    const had = skuById(p.sku);
    if (p.status !== 'refused' && had) await takeBack(p.id, allGrants(had));
    return { edition: null, number: null, of: null, why: 'refunded', test: p.test };
  }
  const r = await settle(p.id, item.grants, regular);
  if (r.status === 'paid' && !r.instead) return { edition: 'founder', number: r.serial ?? null, of: item.limit ?? null, test: p.test };
  if (r.status === 'paid') {
    console.warn('apple: paid for a Founder Edition with no number left; gave the regular car. See apple_no_number');
    return { edition: 'standard', number: null, of: item.limit ?? null, why: 'none_left', test: p.test };
  }
  if (r.status === 'refused') {
    console.warn('apple: paid for a second Founder Edition. See apple_no_number');
    return { edition: 'founder', number: r.serial ?? null, of: item.limit ?? null, why: 'duplicate', test: p.test };
  }
  return { edition: null, number: null, of: null, why: 'refunded', test: p.test };
}
