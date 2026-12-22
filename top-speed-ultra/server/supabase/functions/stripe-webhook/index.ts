// stripe-webhook: Stripe tells the server what was paid, refunded or cancelled; this writes it down. It is the only
// writer of purchases and entitlements (with the service role; players can only read their own rows).
//
//   checkout.session.completed (and .async_payment_succeeded): record the purchase once (stripe_session_id is
//     unique, so a redelivered event changes nothing) and grant what the server's catalog says the sku grants.
//     An item with a `window` is honoured when Stripe created its Checkout Session inside the window, even if
//     it is paid after the deadline; a session created after it (which create-checkout never makes) grants nothing,
//     is recorded as 'refused' and is refunded in full. The two OC Hypercar items are settled by the database in one
//     transaction (migration 0008's settle_purchase): the Founder Edition uses the player's hold and gets the next of
//     its 333 numbers, one per Checkout Session, so a retried delivery gets the same number back. It is refused, and
//     refunded here in full, when the player already has a number (two checkouts paid side by side) or when all 333 were
//     taken before a late payment arrived; the regular car is refused and refunded for a player who already has the
//     car. A payment made with Stripe's test keys goes the same way in a run of its own and carries no number.
//     A delivery for a purchase refunded since takes back anything a delivery racing that refund granted. A payment
//     whose account was deleted while the page was open has nobody to give anything to, so it is refunded in full.
//   checkout.session.expired: the payment page closed unpaid, so the number held for it goes back at once.
//   charge.refunded (a full refund): mark the purchase refunded and take back its grants, except any that another
//     paid purchase of yours also grants (a refunded Founder Pack leaves the Coast paints you bought on their own).
//     Marking it refunded retires its number, if it had one (a trigger in 0002): that number is never issued again,
//     and the entitlement rows go back to the player's lowest live number, or none. Stripe doesn't promise the order
//     of events: a refund that arrives before its checkout.session.completed finds no purchase, so it asks Stripe
//     for the Checkout Session behind the payment and records the purchase as refunded; the completion that follows
//     then reads 'refunded' and grants nothing. A charge with no Checkout Session isn't ours: 200 and ignored.
//   customer.subscription.deleted: mark the club purchase ended and take back its while-subscribed grants (the
//     club badge, early builds); the club paints you received stay yours.
//   anything else: 200 and ignored.
//
// Every delivery is checked first: Stripe-Signature, HMAC-SHA256 with STRIPE_WEBHOOK_SECRET and a 300 s timestamp
// tolerance (_shared/stripe-signature.ts). A failed check is a 400 and nothing is written. A database failure is a
// 500, so Stripe retries (for up to three days in live mode). Deploy with --no-verify-jwt: Stripe sends no
// Supabase token, the signature is the check.
import { verifyStripeSignature } from '../_shared/stripe-signature.ts';
import { skuById, inWindow, grantsAt, allGrants, rest, stripe, env } from '../_shared/store.ts';
import { isSettled, settle, takeBack, releasePage, type Refused } from '../_shared/cars.ts';

const ok = (body: unknown = { received: true }) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const fail = (status: number, msg: string) => new Response(JSON.stringify({ error: msg }), { status, headers: { 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Purchase { id: string; user_id: string; sku: string; status: string; refused_why: Refused | null; test: boolean }
const PURCHASE = 'id,user_id,sku,status,refused_why,test';
// why a paid checkout got nothing: what the logs, Stripe's refund and its idempotency key call it
const REFUSED: Record<Refused | 'no_account', { why: string; key: string }> = {
  window: { why: 'founder window closed before checkout', key: 'founder-window' },
  duplicate: { why: 'already holds a live Founder Edition number', key: 'founder-duplicate' },
  none_left: { why: 'all 333 Founder Editions were taken', key: 'founder-none-left' },
  owned: { why: 'already has the OC Hypercar', key: 'hypercar-owned' },
  no_account: { why: 'the account was deleted before the payment arrived', key: 'account-deleted' },
};
// a purchase can't be written down for an account that no longer exists (its hold went with it)
const noAccount = (r: { ok: boolean; data: unknown }) => !r.ok && (r.data as { code?: string } | null)?.code === '23503';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return fail(405, 'POST only');
  const raw = await req.text();
  const v = await verifyStripeSignature(raw, req.headers.get('Stripe-Signature'), env('STRIPE_WEBHOOK_SECRET'));
  if (!v.ok) { console.warn('webhook: signature check failed:', v.reason); return fail(400, 'bad signature'); }

  let event: { id: string; type: string; livemode: boolean; created?: number; data: { object: Record<string, unknown> } };
  try { event = JSON.parse(raw); } catch { return fail(400, 'bad json'); }
  const o = event.data?.object ?? {};
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        return await completed(o, event.created, event.livemode !== true);
      case 'checkout.session.expired':
        return ok({ received: true, released: await releasePage(String(o.id ?? '')) });
      case 'charge.refunded':
        return await refunded(o);
      case 'customer.subscription.deleted':
        return await subscriptionEnded(o);
      default:
        return ok({ received: true, ignored: event.type });
    }
  } catch (e) {
    console.error('webhook:', event.type, event.id, e);
    return fail(500, 'not recorded; Stripe will retry');
  }
});

async function completed(s: Record<string, unknown>, eventCreated: number | undefined, test: boolean) {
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
    if (p?.status === 'refunded') await takeBack(p.user_id, allGrants(item), p.test);
    if (item.limit) await releasePage(String(s.id));            // its page is done with: the number held for it goes back
    return ok({ received: true, skipped: p?.status ?? 'missing' });
  }

  const now = new Date().toISOString(), grants = grantsAt(item, createdSec * 1000);   // founder extras: by the session's creation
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
  const up = await rest('POST', 'entitlements?on_conflict=user_id,entitlement',
    grants.map((g) => ({ user_id: user, entitlement: g, sku: item.sku, granted_at: now, revoked_at: null })),
    'resolution=merge-duplicates,return=minimal');
  if (!up.ok) throw new Error(`entitlements upsert ${up.status} ${JSON.stringify(up.data)}`);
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
    if (!r.ok && code !== 'charge_already_refunded') throw new Error(`refund ${r.status} ${r.data.error?.message ?? ''}`);
  }
  return ok({ received: true, refused: why, refunded: !!pi });
}

async function refunded(c: Record<string, unknown>) {
  if (c.refunded !== true) return ok({ received: true, ignored: 'partial refund' });     // only a full refund takes items back
  const pi = typeof c.payment_intent === 'string' ? c.payment_intent : '';
  if (!pi) return ok({ received: true, ignored: 'no payment intent' });
  const found = await rest<Purchase[]>('GET', `purchases?stripe_payment_intent=eq.${encodeURIComponent(pi)}&select=${PURCHASE}`);
  if (!found.ok) throw new Error(`purchase read ${found.status}`);
  const p = found.data[0] ?? await refundedFirst(pi);
  if (!p) return ok({ received: true, ignored: 'no checkout session for this charge' });
  if (p.status !== 'refunded') {
    // for a numbered sku this also retires its serial (the purchases_retire_serial trigger, migration 0002)
    const r = await rest('PATCH', `purchases?id=eq.${p.id}`, { status: 'refunded', refunded_at: new Date().toISOString() }, 'return=minimal');
    if (!r.ok) throw new Error(`purchase update ${r.status}`);
  }
  // a 'refused' purchase was never granted anything, so there is nothing to take back
  if (p.status !== 'refused') { const it = skuById(p.sku); await takeBack(p.user_id, it ? allGrants(it) : [], p.test); }
  if (skuById(p.sku)?.serial) {
    const sr = await rest<{ serial: number; retired_at: string | null }[]>('GET', `serials?purchase_id=eq.${p.id}&select=serial,retired_at`);
    if (!sr.ok) throw new Error(`serial read ${sr.status}`);
    return ok({ received: true, refunded: p.sku, retired: sr.data[0]?.serial ?? null });
  }
  return ok({ received: true, refunded: p.sku });
}

// The refund arrived before the completion (Stripe doesn't promise the order): find the Checkout Session behind the
// payment and record its purchase as refunded, so the completion that follows reads 'refunded' and grants nothing.
// Returns the purchase row (the completion's own, if it was written in the meantime), or null for a charge that no
// Checkout Session of ours made. A failed lookup is a 500, so Stripe retries.
async function refundedFirst(pi: string): Promise<Purchase | null> {
  const r = await stripe<{ data?: Record<string, unknown>[] }>('GET', 'checkout/sessions', { payment_intent: pi, limit: 1 });
  if (!r.ok) throw new Error(`session lookup ${r.status} ${r.data.error?.message ?? ''}`);
  const s = r.data.data?.[0];
  if (!s) return null;
  const meta = (s.metadata ?? {}) as Record<string, string>;
  const user = String(s.client_reference_id ?? ''), item = skuById(meta.sku);
  if (!UUID.test(user) || !item) return null;
  const ins = await rest('POST', 'purchases?on_conflict=stripe_session_id', {
    user_id: user, sku: item.sku, stripe_session_id: s.id, stripe_payment_intent: pi,
    stripe_subscription_id: typeof s.subscription === 'string' ? s.subscription : null,
    amount_cents: Number(s.amount_total ?? 0), currency: String(s.currency ?? item.currency), test: s.livemode !== true,
    status: 'refunded', refunded_at: new Date().toISOString(),
  }, 'resolution=ignore-duplicates,return=minimal');
  if (noAccount(ins)) return null;                                                  // refunded for that very reason
  if (!ins.ok) throw new Error(`purchase insert ${ins.status} ${JSON.stringify(ins.data)}`);
  console.warn('webhook: refund arrived before the checkout completed; recorded as refunded', s.id, item.sku);
  const row = await rest<Purchase[]>('GET', `purchases?stripe_session_id=eq.${encodeURIComponent(String(s.id))}&select=${PURCHASE}`);
  if (!row.ok) throw new Error(`purchase read ${row.status}`);
  return row.data[0] ?? null;
}

async function subscriptionEnded(sub: Record<string, unknown>) {
  const id = String(sub.id ?? '');
  const found = await rest<Purchase[]>('GET', `purchases?stripe_subscription_id=eq.${encodeURIComponent(id)}&select=${PURCHASE}`);
  if (!found.ok) throw new Error(`purchase read ${found.status}`);
  if (!found.data.length) return ok({ received: true, ignored: 'no purchase for this subscription' });
  for (const p of found.data) {
    if (p.status === 'paid') {
      const r = await rest('PATCH', `purchases?id=eq.${p.id}`, { status: 'ended' }, 'return=minimal');
      if (!r.ok) throw new Error(`purchase update ${r.status}`);
    }
    await takeBack(p.user_id, skuById(p.sku)?.while_subscribed ?? [], p.test);
  }
  return ok({ received: true, ended: id });
}
