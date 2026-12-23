// A Stripe Checkout Session that was paid, turned into a purchase and its items. Shared by stripe-webhook (Stripe's word of
// it) and create-checkout, which asks Stripe about a Founder Edition's payment page whose word never came (settleLate).
// However many times and from wherever it runs for one session, the result is the same: the purchase row is unique, the
// database settles it once, and a refund has the session as its key.
import { skuById, inWindow, grantsAt, allGrants, rest, stripe } from './store.ts';
import { isSettled, settle, giveItems, takeBack, releasePage, closePage, lateCheckouts, type Refused } from './cars.ts';

export const ok = (body: unknown = { received: true }) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Purchase { id: string; user_id: string; sku: string; status: string; refused_why: Refused | null; test: boolean }
export const PURCHASE = 'id,user_id,sku,status,refused_why,test';
// why a paid checkout got nothing: what the logs, Stripe's refund and its idempotency key call it
const REFUSED: Record<Refused | 'no_account', { why: string; key: string }> = {
  window: { why: 'founder window closed before checkout', key: 'founder-window' },
  duplicate: { why: 'already holds a live Founder Edition number', key: 'founder-duplicate' },
  none_left: { why: 'no Founder Edition was left for it', key: 'founder-none-left' },
  owned: { why: 'already has the OC Hypercar', key: 'hypercar-owned' },
  no_account: { why: 'the account was deleted before the payment arrived', key: 'account-deleted' },
};
// a purchase can't be written down for an account that no longer exists (its hold went with it)
export const noAccount = (r: { ok: boolean; data: unknown }) => !r.ok && (r.data as { code?: string } | null)?.code === '23503';

export async function completed(s: Record<string, unknown>, eventCreated: number | undefined, test: boolean) {
  // a delayed payment method (a bank debit) completes the session unpaid and pays later, in async_payment_succeeded
  if (s.payment_status !== 'paid') return ok({ received: true, waiting: s.payment_status });
  const meta = (s.metadata ?? {}) as Record<string, string>;
  const user = String(s.client_reference_id ?? ''), item = skuById(meta.sku);
  if (!UUID.test(user) || !item) { console.error('webhook: session without a user or a known sku', s.id, meta.sku); return ok({ received: true, ignored: 'unknown user or sku' }); }

  // the item's window, if it has one: judged by when Stripe created the session (Stripe's clock), never by when it was paid
  const createdSec = typeof s.created === 'number' ? s.created : typeof eventCreated === 'number' ? eventCreated : Math.floor(Date.now() / 1000);
  if (!inWindow(item, createdSec * 1000)) return await outsideWindow(s, user, item.sku, item.currency, test);

  const ins = await rest('POST', 'purchases?on_conflict=stripe_session_id', {
    user_id: user, sku: item.sku, stripe_session_id: s.id,
    stripe_payment_intent: typeof s.payment_intent === 'string' ? s.payment_intent : null,
    stripe_subscription_id: typeof s.subscription === 'string' ? s.subscription : null,
    amount_cents: Number(s.amount_total ?? 0), currency: String(s.currency ?? item.currency), test,
    status: 'paid', roll_name: item.sku === 'founder-pack-2026' ? meta.roll_name ?? null : null,
  }, 'resolution=ignore-duplicates,return=minimal');
  if (noAccount(ins)) return await refundRefused(s, item.sku, 'no_account');
  if (!ins.ok) throw new Error(`purchase insert ${ins.status} ${JSON.stringify(ins.data)}`);

  // read it back: a redelivery of an event for a purchase refunded since must not grant again
  const row = await rest<Purchase[]>('GET', `purchases?stripe_session_id=eq.${encodeURIComponent(String(s.id))}&select=${PURCHASE}`);
  if (!row.ok) throw new Error(`purchase read ${row.status}`);
  const p = row.data[0];
  // refused earlier (settle_purchase): this is a retry, so make sure the refund went through
  if (p?.status === 'refused') return await refundRefused(s, item.sku, p.refused_why ?? 'duplicate');
  if (p?.status !== 'paid') {
    // refunded since: a delivery that raced the refund may have granted after the refund took things back, so take back
    // again; idempotent, and it keeps whatever another paid purchase grants
    if (p?.status === 'refunded') await takeBack(p.id, allGrants(item));
    if (item.limit) await releasePage(String(s.id));            // its page is done with: the number held for it goes back
    return ok({ received: true, skipped: p?.status ?? 'missing' });
  }

  const grants = grantsAt(item, createdSec * 1000);   // founder extras: by the session's creation
  // the OC Hypercar and the Ultra graphics add-on: the number (a Founder Edition's) and the grants, or a refusal, in one database transaction
  if (isSettled(item)) {
    const r = await settle(p.id, grants);
    if (r.status === 'refused') return await refundRefused(s, item.sku, r.why ?? 'duplicate');
    if (r.status !== 'paid') {
      // refunded at this very moment: nothing was given, so there is nothing to take back but the number held for it
      if (item.limit) await releasePage(String(s.id));
      return ok({ received: true, skipped: r.status });
    }
    if (item.serial && !test && typeof r.serial !== 'number') throw new Error(`settle_purchase gave no number: ${JSON.stringify(r)}`);
    return ok({ received: true, granted: grants.length, ...(item.serial ? { serial: r.serial ?? null } : {}), ...(test ? { test } : {}) });
  }
  await giveItems(user, item.sku, grants, test);
  return ok({ received: true, granted: grants.length });
}

// Paid for an item with a window through a session created after it closed: grant nothing, record it as 'refused' and
// refund it in full.
async function outsideWindow(s: Record<string, unknown>, user: string, sku: string, currency: string, test: boolean) {
  const pi = typeof s.payment_intent === 'string' ? s.payment_intent : '';
  const ins = await rest('POST', 'purchases?on_conflict=stripe_session_id', {
    user_id: user, sku, stripe_session_id: s.id, stripe_payment_intent: pi || null,
    amount_cents: Number(s.amount_total ?? 0), currency: String(s.currency ?? currency), status: 'refused', refused_why: 'window', test,
  }, 'resolution=ignore-duplicates,return=minimal');
  if (!ins.ok) throw new Error(`purchase insert ${ins.status} ${JSON.stringify(ins.data)}`);
  console.warn('webhook: founder window closed before this session was created; refunding', s.id, sku);
  return await refundRefused(s, sku, 'window');
}

// Refund a refused purchase in full (REFUSED above). The idempotency key is the session, so a retried delivery never
// refunds twice (and one after Stripe's 24-hour key memory finds it already refunded); a failed refund is a 500, so Stripe
// retries until it goes through.
async function refundRefused(s: Record<string, unknown>, sku: string, refused: Refused | 'no_account') {
  const pi = typeof s.payment_intent === 'string' ? s.payment_intent : '';
  const { why, key } = refused === 'owned' && sku === 'ultra-graphics' ? { why: 'already has Ultra graphics', key: 'ultra-owned' } : REFUSED[refused];
  if (pi) {
    const r = await stripe('POST', 'refunds', { payment_intent: pi, metadata: { sku, why } }, `${key}-${String(s.id)}`);
    // Stripe keeps an idempotency key for 24 hours: a retry after that asks again and is told it's already refunded
    const code = (r.data.error as { code?: string } | undefined)?.code;
    // (a payment lost to a dispute can't be refunded as well: the bank has given the money back)
    if (!r.ok && code !== 'charge_already_refunded' && code !== 'charge_disputed') throw new Error(`refund ${r.status} ${r.data.error?.message ?? ''}`);
  }
  return ok({ received: true, refused: why, refunded: !!pi });
}

/** Ask Stripe about the payment pages whose time is up and that it has said nothing about (a webhook that is down, or set up
 *  wrong). Closed: the number goes back. Paid: the player who paid gets it, here and now. No answer: it stays kept, and is
 *  asked about again in a minute. True when something changed. */
export async function settleLate(run: string): Promise<boolean> {
  const done = await Promise.all((await lateCheckouts(run)).map(async (page) => {
    try {
      // (a page Stripe still calls open is closed first: its hour is long over)
      if ((await closePage(page)) === 'closed') return await releasePage(page);
      const s = await stripe<Record<string, unknown>>('GET', `checkout/sessions/${page}`);
      if (!s.ok || s.data.status !== 'complete') return false;
      console.warn('stripe never told us about a paid checkout; settled it now. Check the webhook', page);
      const r = await completed(s.data, undefined, s.data.livemode !== true);
      // (whatever came of it, its hold is done with: numbered, or refused and refunded)
      if ((await r.json()).waiting === undefined) await releasePage(page);
      return true;
    } catch (e) { console.error('late checkout', page, e); return false; }
  }));
  return done.includes(true);
}
