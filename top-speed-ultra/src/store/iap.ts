// The iPhone app's payment provider: Apple's In-App Purchase, behind the store's one payment interface
// (payments.ts PaymentProvider). Only the app build (src/platform.ts IOS_APP) uses it; a web build never includes it.
//
// TODAY (no Mac, no Apple account): a stub. There is no StoreKit bridge in the page, so buy() and restore() say so
// honestly, charge nothing and grant nothing. Nothing in the app build can open Stripe or show our own card fields.
//
// THE MAC STEP (ios-app/README.md, PROJECT_OC_APP_STORE.md C3) fills it: a Capacitor plugin named `OcStore`, written
// in Swift with StoreKit 2, that implements StoreKitBridge below and is reachable as Capacitor.Plugins.OcStore. The
// contract, product ids in and entitlements out:
//   products(ids)          Product.products(for:) -> each product's id and its localized displayPrice ("$9.99")
//   purchase(id)           product.purchase() -> 'purchased' with the verified Transaction (finish() it after this
//                          returns), 'cancelled', 'pending' (Ask to Buy, SCA) or 'failed' with a message
//   currentEntitlements()  Transaction.currentEntitlements -> every verified, unrevoked non-consumable this Apple ID owns
//   sync()                 AppStore.sync(), for the Restore Purchases button (asks for the Apple ID password)
// Every transaction the bridge returns maps through IAP_PRODUCTS to a catalog sku and that sku's grants
// (catalog.json), kept on the device in the store's ledger (entitlements.ts grantIap). Restore replaces the ledger with
// what Apple says this Apple ID owns, so a refund (revocation) takes the items back. No account or email is needed:
// the Apple ID is the account. Verify the server side (App Store Server API or notifications) before live.
import type { CheckoutRequest, CheckoutResult, PaymentProvider, RestoreResult } from './payments';
import { skuById, saleState, carFor, CAR_NAMES, CATALOG, Sku, grantsAt } from './catalog';
import { ageState } from './account';
import { grantIap, Owned } from './entitlements';

// The App Store Connect product id of each catalog sku the app can sell (ios-app/store/products.md). Every one is a
// non-consumable. TODO (owner): the prefix is the app's bundle id, a placeholder until the owner registers it.
export const BUNDLE_ID = 'com.topspeedoc.ultra';
export const IAP_PRODUCTS: Record<string, string> = {
  'hypercar-founder': `${BUNDLE_ID}.hypercar_founder`,
  'founders-package': `${BUNDLE_ID}.founders_package`,
  'cast-pack-duo': `${BUNDLE_ID}.chad_pack`,
  'remove-ads': `${BUNDLE_ID}.remove_ads`,          // the app's own item (catalog-app.ts; PROJECT_OC_ADS.md)
};
// (a function, not a table built at load: a web build must not keep any of this file)
const skuOf = (productId: string): string | undefined => Object.keys(IAP_PRODUCTS).find((s) => IAP_PRODUCTS[s] === productId);

export interface IapTransaction { productId: string; transactionId: string; purchaseDate: string; revoked?: boolean }
export type IapPurchase = { status: 'purchased'; transaction: IapTransaction } | { status: 'cancelled' } | { status: 'pending' } | { status: 'failed'; message: string };
export interface StoreKitBridge {
  products(o: { ids: string[] }): Promise<{ products: { id: string; displayPrice: string }[] }>;
  purchase(o: { id: string }): Promise<IapPurchase>;
  currentEntitlements(): Promise<{ transactions: IapTransaction[] }>;
  sync(): Promise<void>;
}
/** the StoreKit plugin, once the Mac step has added it; null in this build */
export function bridge(): StoreKitBridge | null {
  const cap = (globalThis as unknown as { Capacitor?: { Plugins?: { OcStore?: StoreKitBridge } } }).Capacitor;
  return cap?.Plugins?.OcStore ?? null;
}
export const NOT_CONNECTED = 'In-App Purchase is not connected in this build yet (test mode). Nothing was charged and nothing was added.';

// the App Store's own price for each sku, once loaded (Apple requires the price StoreKit gives, in the player's currency)
const prices = new Map<string, string>();
export const iapPrice = (sku: string): string | null => prices.get(sku) ?? null;

// the transactions Apple says this Apple ID owns -> the store's ledger
function toLedger(ts: IapTransaction[]): Owned[] {
  const out: Owned[] = [];
  for (const t of ts) {
    const sku = t.revoked ? undefined : skuOf(t.productId), it = sku ? skuById(sku) : null;
    if (it) for (const g of grantsAt(it, t.purchaseDate)) out.push({ entitlement: g, sku: it.sku, granted_at: t.purchaseDate });
  }
  return out;
}

// the store's rules, as payments.ts precheck() has them, without the email sign-in (the Apple ID is the account)
function precheck(req: CheckoutRequest): { ok: true; item: Sku } | { ok: false; code: 'invalid' | 'refused'; message: string } {
  const item = skuById(req.sku);
  if (!item || !IAP_PRODUCTS[item.sku]) return { ok: false, code: 'refused', message: 'That item is not in the store.' };
  const sale = saleState(item);
  if (!sale.ok) return { ok: false, code: 'refused', message: sale.why };
  if (ageState() !== 'ok') return { ok: false, code: 'refused', message: 'The store is for players 13 and over.' };
  if (!req.adultOrGuardian) return { ok: false, code: 'invalid', message: item.min_age === 18 ? 'Tick the box to say you are 18 or over.' : 'Tick the box to say you are 18 or over, or that a parent or guardian has said yes.' };
  const car = carFor(item);
  if (car && !req.garage.includes(car)) return { ok: false, code: 'refused', message: `Earn the ${CAR_NAMES[car] ?? car} first: this set is for that car.` };
  return { ok: true, item };
}

export const APPLE_IAP: PaymentProvider = {
  id: 'apple-iap',
  async buy(req: CheckoutRequest): Promise<CheckoutResult> {
    const pre = precheck(req);
    if (!pre.ok) return pre;
    const b = bridge();
    if (!b) return { ok: false, code: 'refused', message: NOT_CONNECTED };
    let r: IapPurchase;
    try { r = await b.purchase({ id: IAP_PRODUCTS[pre.item.sku] }); } catch { return { ok: false, code: 'network', message: 'The App Store could not be reached. Nothing was charged.' }; }
    if (r.status === 'cancelled') return { ok: false, code: 'refused', message: 'Purchase cancelled. Nothing was charged.' };
    if (r.status === 'pending') return { ok: false, code: 'refused', message: 'Waiting for approval (Ask to Buy). Your items appear once it is approved.' };
    if (r.status === 'failed') return { ok: false, code: 'declined', message: r.message || 'The purchase did not go through. Nothing was charged.' };
    const owned = await b.currentEntitlements().then((x) => x.transactions, () => [r.transaction]);
    grantIap(toLedger(owned.some((t) => t.transactionId === r.transaction.transactionId) ? owned : [...owned, r.transaction]));
    return { ok: true, receipt: { id: r.transaction.transactionId, sku: pre.item.sku, name: pre.item.name, amount_cents: pre.item.price_cents, currency: pre.item.currency, at: r.transaction.purchaseDate, test: false, grants: pre.item.grants.slice() } };
  },
  async restore(): Promise<RestoreResult> {
    const b = bridge();
    if (!b) return { ok: false, count: 0, message: 'Restore Purchases asks Apple for the items your Apple ID owns. In-App Purchase is not connected in this build yet (test mode), so there is nothing to restore.' };
    try {
      await b.sync();
      const items = toLedger((await b.currentEntitlements()).transactions);
      grantIap(items);
      const n = new Set(items.map((o) => o.sku)).size;
      return { ok: true, count: items.length, message: n ? `${n} purchase${n === 1 ? '' : 's'} restored from your Apple ID.` : 'No purchases on this Apple ID.' };
    } catch {
      return { ok: false, count: 0, message: 'The App Store could not be reached. The items on this device still work offline.' };
    }
  },
  async prices(): Promise<Record<string, string> | null> {
    const b = bridge();
    if (!b) return null;
    try {
      const ids = CATALOG.filter((s) => IAP_PRODUCTS[s.sku]).map((s) => IAP_PRODUCTS[s.sku]);
      for (const p of (await b.products({ ids })).products) { const sku = skuOf(p.id); if (sku) prices.set(sku, p.displayPrice); }
      return Object.fromEntries(prices);
    } catch { return null; }
  },
};
