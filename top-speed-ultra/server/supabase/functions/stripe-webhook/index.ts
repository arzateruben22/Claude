// stripe-webhook: Stripe tells the server what was paid, refunded or cancelled; this writes it down (with the service role;
// players can only read their own rows). What a payment becomes is _shared/paid.ts, which create-checkout runs too for a
// Founder Edition whose word from Stripe never arrived.
//
//   checkout.session.completed (and .async_payment_succeeded): record the purchase once (stripe_session_id is
//     unique, so a redelivered event changes nothing) and grant what the server's catalog says the sku grants.
//     An item with a `window` is honoured when Stripe created its Checkout Session inside the window, even if
//     it is paid after the deadline; a session created after it (which create-checkout never makes) grants nothing,
//     is recorded as 'refused' and is refunded in full. The two OC Hypercar items are settled by the database in one
//     transaction (migration 0008's settle_purchase): the Founder Edition uses the player's hold and gets the next of
//     its 333 numbers, one per Checkout Session, so a retried delivery gets the same number back. It is refused, and
//     refunded in full, when the player already has a number (two checkouts paid side by side) or when no number was held
//     for it and none is left; the regular car is refused and refunded for a player who already has the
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
//   charge.dispute.closed, lost: the bank has given the player the money back, so it is a full refund: that purchase's items
//     and its number go, and nothing else on the account changes (no account is ever locked over a dispute). While a
//     dispute is open, or when it is won, nothing changes.
//   customer.subscription.deleted: mark the club purchase ended and take back its while-subscribed grants (the
//     club badge, early builds); the club paints you received stay yours.
//   anything else: 200 and ignored.
//
// Every delivery is checked first: Stripe-Signature, HMAC-SHA256 with STRIPE_WEBHOOK_SECRET and a 300 s timestamp
// tolerance (_shared/stripe-signature.ts). A failed check is a 400 and nothing is written. A database failure is a
// 500, so Stripe retries (for up to three days in live mode). Deploy with --no-verify-jwt: Stripe sends no
// Supabase token, the signature is the check.
import { verifyStripeSignature } from '../_shared/stripe-signature.ts';
import { skuById, allGrants, rest, stripe, env } from '../_shared/store.ts';
import { takeBack, releasePage } from '../_shared/cars.ts';
import { completed, ok, noAccount, UUID, PURCHASE, type Purchase } from '../_shared/paid.ts';

const fail = (status: number, msg: string) => new Response(JSON.stringify({ error: msg }), { status, headers: { 'Content-Type': 'application/json' } });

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
      case 'charge.dispute.closed':
        // lost: the bank gave the money back, so it is a full refund. Any other end leaves everything as it was
        return o.status === 'lost' ? await refunded({ refunded: true, payment_intent: o.payment_intent }) : ok({ received: true, ignored: `dispute ${o.status}` });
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
  if (p.status !== 'refused') { const it = skuById(p.sku); await takeBack(p.id, it ? allGrants(it) : []); }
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
    await takeBack(p.id, skuById(p.sku)?.while_subscribed ?? []);
  }
  return ok({ received: true, ended: id });
}
