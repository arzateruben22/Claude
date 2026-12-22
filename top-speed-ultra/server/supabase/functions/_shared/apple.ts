// App Store Server Library verifies the JWS and the Apple signing chain before
// any claims enter the Ultra wallet or the Founder Edition's ledger (cars.ts).
// The CA comes only from function settings.
import { Buffer } from 'node:buffer';
import { Environment, SignedDataVerifier, type JWSTransactionDecodedPayload } from 'npm:@apple/app-store-server-library@3.1.0';
import { PRODUCTS } from './rules.ts';
import { isAppleCar } from './cars.ts';
import { Refused } from './ultra.ts';

const bundle = 'com.topspeedoc.ultra';
const kind = {
  pack: 'Consumable', starter: 'Non-Consumable', club: 'Auto-Renewable Subscription', pass: 'Non-Consumable', car: 'Non-Consumable',
};
// The products this server settles: the Ultra wallet's, and the numbered car, whose price is recorded and never refused:
// Apple's receipt is what was paid.
const itemOf = (productId?: string) => {
  const id = productId?.startsWith(bundle + '.') ? productId.slice(bundle.length + 1) : '';
  return PRODUCTS.find(p => p.id === id) ?? (isAppleCar(id) ? { id, kind: 'car' as const, cents: 0 } : undefined);
};
let verifier: SignedDataVerifier | undefined;

function sandbox() {
  if (!verifier) {
    const root = Deno.env.get('APPLE_ROOT_CA_G3_DER_BASE64');
    if (!root) throw new Error('Sandbox trust root unavailable');
    verifier = new SignedDataVerifier([Buffer.from(root, 'base64')], true, Environment.SANDBOX, bundle);
  }
  return verifier;
}

function compactJws(value: unknown): asserts value is string {
  if (typeof value !== 'string' || value.length > 65536 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value))
    throw new Error('Invalid signed data');
}

const appleId = (v?: string): v is string => !!v && /^[1-9][0-9]{0,19}$/.test(v);
const date = (v?: number): v is number => Number.isSafeInteger(v) && v! > 0;

// Called only with authenticated claims. No clock, account, price, quantity,
// entitlement or product supplied separately by the buyer can change a grant.
function claims(t: JWSTransactionDecodedPayload, accountId: string, record = false) {
  const item = itemOf(t.productId);
  const now = Date.now();
  if (!item || t.environment !== 'Sandbox' || t.bundleId !== bundle ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(accountId) ||
      t.appAccountToken?.toLowerCase() !== accountId.toLowerCase() ||
      !appleId(t.transactionId) || !appleId(t.originalTransactionId) ||
      t.inAppOwnershipType !== 'PURCHASED' || t.type !== kind[item.kind] || t.quantity !== 1 ||
      t.isUpgraded ||
      !date(t.purchaseDate) || !date(t.signedDate) || t.signedDate > now + 60_000 ||
      t.purchaseDate > t.signedDate + 60_000 || t.purchaseDate > now + 60_000 ||
      (t.revocationDate !== undefined && (!date(t.revocationDate) || t.revocationDate > now + 60_000)) ||
      (t.revocationDate === undefined && (t.revocationReason !== undefined || t.revocationType !== undefined)) ||
      (item.kind === 'club' ? !date(t.expiresDate) || t.expiresDate <= t.purchaseDate : t.expiresDate !== undefined))
    // A permanent exclusion, not an outage: notify.ts acknowledges it with 200 so Apple stops retrying for days.
    throw new Refused(422, 'Ineligible App Store transaction');

  // The numbered car, bought once for good. Apple gives the price in thousandths of the currency. Anything but Apple's
  // real store is a test, which never takes one of the 200 (today only the sandbox gets this far).
  if (item.kind === 'car') return {
    id: t.originalTransactionId, originalId: t.originalTransactionId, product: item.id, purchaseAt: t.purchaseDate,
    revoked: t.revocationDate !== undefined,
    car: { cents: Math.max(0, Math.round((t.price ?? 0) / 10)), currency: (t.currency ?? 'usd').toLowerCase(), test: (t.environment as string) !== 'Production' },
  };
  // Storefront eligibility belongs to preflight. A switched storefront cannot
  // cancel a signed renewal. Never credit an unrecognized price automatically.
  const priceMismatch = t.currency !== 'USD' || t.price !== item.cents * 10;
  if (priceMismatch && !record) throw new Refused(422, 'Ineligible App Store price');
  // Restored non-consumables refer to the same purchase. Every renewal is a
  // separate paid period. Never use notification UUIDs as purchase IDs.
  const durable = item.kind === 'starter' || item.kind === 'pass';
  return {
    id: durable ? t.originalTransactionId : t.transactionId,
    originalId: t.originalTransactionId,
    product: item.id,
    purchaseAt: t.purchaseDate,
    expiresAt: t.expiresDate,
    revoked: t.revocationDate !== undefined,
    ...(priceMismatch ? { review: 'price' as const } : {}),
  };
}

export async function verifyApple(signedTransactionInfo: string, accountId: string, record = false) {
  compactJws(signedTransactionInfo);
  return claims(await sandbox().verifyAndDecodeTransaction(signedTransactionInfo), accountId, record);
}

export async function verifyAppleNotification(signedPayload: unknown) {
  compactJws(signedPayload);
  const { data, notificationType } = await sandbox().verifyAndDecodeNotification(signedPayload);
  if (!['ONE_TIME_CHARGE','SUBSCRIBED','DID_RENEW','REFUND','REVOKE'].includes(notificationType ?? '')) return null;
  compactJws(data?.signedTransactionInfo);
  const t = await sandbox().verifyAndDecodeTransaction(data.signedTransactionInfo);
  const accountId = t.appAccountToken?.toLowerCase() ?? '';
  if (!accountId || !itemOf(t.productId)) return null;
  const tx = claims(t, accountId, true);
  if (tx.revoked !== (notificationType === 'REFUND' || notificationType === 'REVOKE'))
    throw new Refused(422, 'Inconsistent revocation');
  return { accountId, tx };
}
