// Apple's In-App Purchase, the app's only way to pay. What version 1 sells (APP_SALE: the Chad Pack, Ultra graphics and the
// Founders Package) goes through the Capacitor plugin OcStore, ios-app/ios/App/App/OCStore.swift: no account, no server, Apple's
// record of the Apple ID is the truth. StoreKitBridge below is the contract between the two.
// The account-bound items (gems, the Starter, the Pass, the Club) use ocUltraStore further down, in debug builds only. Their
// transactions never enter this device's entitlement book.
// The OC Hypercar Founder Edition is the one store item that is account-bound too: our server holds one of the 333 for the
// signed-in account before Apple's sheet opens, and gives the number from Apple's signed receipt (buyNumbered below).
import { PRODUCTS } from '../ultra/rules';
import type { CheckoutRequest, CheckoutResult, PaymentProvider, RestoreResult } from './payments';
import { skuById, saleState, carFor, CAR_NAMES, CATALOG, Sku, grantsAt, HYPERCAR_SKU, HYPERCAR_REGULAR_SKU, ULTRA_SKU, FOUNDERS_SKU, CHAD_SKU } from './catalog';
import { ageState, under18 } from './account';
import { load, save } from './bus';
import { HAVE_IT } from './hypercar';
import { grantIap, list, has, ownsSku, Owned, ULTRA_ENTITLEMENT, HAVE_ULTRA } from './entitlements';

// The App Store Connect product id of each catalog sku the app can sell (ios-app/store/products.md). Every one is a
// legacy non-consumable. Keep historic ids even after delisting.
export const BUNDLE_ID = 'com.topspeedoc.ultra';
export const IAP_PRODUCTS: Record<string, string> = {
  'hypercar-founder': `${BUNDLE_ID}.hypercar_founder`,
  'hypercar-regular': `${BUNDLE_ID}.hypercar_regular`,
  'ultra-graphics': `${BUNDLE_ID}.ultra_graphics`,
  'founders-package': `${BUNDLE_ID}.founders_package`,
  'cast-pack-duo': `${BUNDLE_ID}.chad_pack`,
  'remove-ads': `${BUNDLE_ID}.remove_ads`,          // the app's own item (catalog-app.ts; PROJECT_OC_ADS.md)
};
/** what version 1 of the app sells, and all the plugin answers for (owner, 2026-12-29). The rest waits for the owner's server */
export const APP_SALE: readonly string[] = [CHAD_SKU, ULTRA_SKU, FOUNDERS_SKU];
const HAVE_CHAD = 'You already have the Chad Pack, so there is nothing to buy.';
const HAVE_FOUNDERS = 'You already have the Founders Package, so there is nothing to buy.';
// (a function, not a table built at load: a web build must not keep any of this file)
const skuOf = (productId: string): string | undefined => Object.keys(IAP_PRODUCTS).find((s) => IAP_PRODUCTS[s] === productId);

/** `originalId`: StoreKit's originalID, where the plugin gives it (the id our server keeps); a first purchase has the same two.
 *  `originalPurchaseDate`: the day it was first bought (a restore can carry a later purchaseDate). `revoked`: refunded */
export interface IapTransaction { productId: string; transactionId: string; originalId?: string; purchaseDate: string; originalPurchaseDate?: string; revoked?: boolean }
/** `displayPrice`: Apple's own words for what was just paid */
export type IapPurchase = { status: 'purchased'; transaction: IapTransaction; displayPrice?: string } | { status: 'cancelled' } | { status: 'pending' } | { status: 'failed'; message: string };
export interface StoreKitBridge {
  products(o: { ids: string[] }): Promise<{ products: { id: string; displayPrice: string }[] }>;
  purchase(o: { id: string }): Promise<IapPurchase>;
  currentEntitlements(): Promise<{ transactions: IapTransaction[] }>;
  sync(): Promise<void>;
  /** these are written down: StoreKit needn't deliver them again */
  finish?(o: { ids: string[] }): Promise<void>;
}
/** the StoreKit plugin (OCStore.swift); null outside the iPhone app */
export function bridge(): StoreKitBridge | null {
  const cap = (globalThis as unknown as { Capacitor?: { Plugins?: { OcStore?: StoreKitBridge } } }).Capacitor;
  return cap?.Plugins?.OcStore ?? null;
}
/** Apple's In-App Purchase is wired into this app build: what it sells is locked until bought (ultra.ts) */
export const iapConnected = (): boolean => !!bridge();
export const UNREACHABLE = 'The App Store can\u2019t be reached right now. Nothing was charged.';

// the App Store's own price for each sku, once loaded (Apple requires the price StoreKit gives, in the player's currency)
const prices = new Map<string, string>();
export const iapPrice = (sku: string): string | null => prices.get(sku) ?? null;

// Founder Edition payments our server answered with no number (none left, or a second one): each is worth the regular car alone,
// which doesn't include Ultra. Kept on this phone, so that signing out, when only Apple can be asked, never adds an item
const NO_NUMBER = 'ocu.store.nonumber';
const noNumber = (ids: string[]) => { const was = load<string[]>(NO_NUMBER, []), add = ids.filter((id) => !was.includes(id)); if (add.length) save(NO_NUMBER, [...was, ...add].slice(-50)); };
const gotNone = (t: IapTransaction) => { const was = load<string[]>(NO_NUMBER, []); return was.includes(t.transactionId) || (!!t.originalId && was.includes(t.originalId)); };

// the day something was bought, for the founder extras' window
const boughtAt = (t: IapTransaction) => t.originalPurchaseDate ?? t.purchaseDate;
// What Apple says this Apple ID owns. A purchase made a moment ago counts even if Apple's list doesn't have it yet; from the
// first list that names its product on, the list alone decides (a refund, too)
const fresh = new Map<string, IapTransaction>();
async function listed(b: StoreKitBridge): Promise<IapTransaction[]> {
  const ts = (await b.currentEntitlements()).transactions;
  for (const t of ts) fresh.delete(t.productId);
  return [...ts, ...fresh.values()];
}
// the ledger, written down; then Apple is told which purchases have arrived
async function keepApple(items: Owned[], ts: IapTransaction[] | null | undefined) {
  grantIap(items);
  if (ts?.length) await bridge()?.finish?.({ ids: ts.map((t) => t.transactionId) }).catch(() => undefined);       // (else it is delivered again, which adds nothing)
}

// the transactions Apple says this Apple ID owns -> the store's ledger
function toLedger(ts: IapTransaction[]): Owned[] {
  const out: Owned[] = [];
  for (const t of ts) {
    const sku = t.revoked ? undefined : skuOf(t.productId), it = sku ? skuById(sku) : null;
    // (a Founder Edition is the account's, not the phone's: its number, plaque and paint come from our server, withAccount
    // below. Apple's word that somebody paid for one is worth the car itself, and the Ultra graphics it includes, until they
    // sign in)
    if (it) for (const g of it.limit ? (gotNone(t) ? ['car-oc-hyper'] : ['car-oc-hyper', ULTRA_ENTITLEMENT]) : grantsAt(it, boughtAt(t))) if (!out.some((o) => o.entitlement === g && o.sku === it.sku)) out.push({ entitlement: g, sku: it.sku, granted_at: boughtAt(t) });
  }
  return out;
}

// the store's rules, as payments.ts precheck() has them, without the email sign-in (the Apple ID is the account)
function precheck(req: CheckoutRequest): { ok: true; item: Sku } | { ok: false; code: 'invalid' | 'refused'; message: string } {
  const item = skuById(req.sku);
  if (!item || !IAP_PRODUCTS[item.sku] || (!item.limit && saleState(item).ok && !APP_SALE.includes(item.sku))) return { ok: false, code: 'refused', message: 'That item is not in the store.' };
  const sale = saleState(item);
  if (!sale.ok) return { ok: false, code: 'refused', message: sale.why };
  if (item.sku === HYPERCAR_REGULAR_SKU && req.garage.includes('oc-hyper')) return { ok: false, code: 'refused', message: HAVE_IT };
  if (item.sku === ULTRA_SKU && has(ULTRA_ENTITLEMENT)) return { ok: false, code: 'refused', message: HAVE_ULTRA };
  if (item.sku === FOUNDERS_SKU && ownsSku(FOUNDERS_SKU)) return { ok: false, code: 'refused', message: HAVE_FOUNDERS };
  if (item.sku === CHAD_SKU && ownsSku(CHAD_SKU)) return { ok: false, code: 'refused', message: HAVE_CHAD };
  if (ageState() !== 'ok') return { ok: false, code: 'refused', message: 'The store is for players 13 and over.' };
  if (item.min_age === 18 && under18()) return { ok: false, code: 'refused', message: `${item.name} is for players 18 and over.` };
  if (!req.adultOrGuardian) return { ok: false, code: 'invalid', message: item.min_age === 18 ? 'Tick the box to say you are 18 or over.' : 'Tick the box to say you are 18 or over, or that a parent or guardian has said yes.' };
  const car = carFor(item);
  if (car && !req.garage.includes(car)) return { ok: false, code: 'refused', message: `Earn the ${CAR_NAMES[car] ?? car} first: this set is for that car.` };
  return { ok: true, item };
}

// ------------------------------------------------------------------------------------------- the numbered car
/** what the app needs from the player's account and our server for a Founder Edition; src/ultra/cloud.ts attaches it when a
 *  build has an account server, and without one the numbered car can't be bought in the app */
export interface CarServer {
  /** the signed-in account, '' when signed out */
  account(): string;
  signIn(): Promise<boolean>;
  /** a number held for this account, until `until` (ISO time), before anything can be paid; or why not */
  hold(sku: string): Promise<{ ok: true; until: string } | { ok: false; code: 'refused' | 'auth' | 'network' | 'sold_out' | 'all_held'; message: string }>;
  /** the player closed Apple's sheet: the number goes back */
  release(sku: string): Promise<void>;
  /** Apple's signed receipt, to our server: the same answer however often it is sent */
  deliver(signedTransactionInfo: string): Promise<CarGrant>;
  /** Apple's own list of this account's purchases, delivered again (Restore Purchases) */
  redeem(): Promise<void>;
  /** what the account owns, and its payments that got no number and that Apple hasn't refunded */
  items(): Promise<{ owned: Owned[]; unnumbered: Unnumbered[] }>;
}
export interface CarGrant { edition: 'founder' | 'standard' | null; number: number | null; why?: 'none_left' | 'duplicate' | 'refunded' | 'no_account'; test: boolean }
export interface Unnumbered { id: string; why: 'none_left' | 'duplicate' }
let cars: CarServer | null = null;
export const attachCars = (s: CarServer) => { cars = s; };
/** the account a Founder Edition would belong to: '' signed out, null when this build has no account server */
export const carAccount = (): string | null => (cars && ultraNative() ? cars.account() : null);
export const carSignIn = (): Promise<boolean> => cars?.signIn() ?? Promise.resolve(false);

// payments that got no number, for the store to tell the player about until Apple refunds them (or they close the note)
const UNNUMBERED = 'ocu.store.unnumbered', TOLD = 'ocu.store.unnumbered.told';
export const unnumbered = (): Unnumbered[] => { const told = load<string[]>(TOLD, []); return load<Unnumbered[]>(UNNUMBERED, []).filter((u) => !told.includes(u.id)); };
export const toldUnnumbered = (id: string) => save(TOLD, [...load<string[]>(TOLD, []), id].slice(-20));

// a Founder Edition waiting for a parent's OK (Ask to Buy): deleting the account now would leave the payment with nobody to
// give it to (src/ultra/Account.tsx warns). Apple drops a request nobody answers after a day; three are allowed here.
const WAITING = 'ocu.store.waiting';
const waiting = (account: string) => save(WAITING, account ? { account, at: Date.now() } : null);
export function carWaiting(account: string): boolean {
  const w = load<{ account: string; at: number } | null>(WAITING, null);
  return !!account && w?.account === account && Date.now() - w.at < 3 * 86400e3;
}

// What Apple listed when it was last asked. Apple leaves a refunded purchase out of its list, so an item that was there and is
// gone was refunded; one that was never there may have been bought with another Apple ID
const LISTED = 'ocu.store.applelist';
/** the account's rows this phone already knew, without those Apple has refunded since */
function known(ts: IapTransaction[] | null): Owned[] {
  const rows = list().filter((o) => o.serial !== undefined);
  if (!ts) return rows;
  const now = ts.filter((t) => !t.revoked).map((t) => skuOf(t.productId)), gone = [...load<string[]>(LISTED, []), ...ts.map((t) => skuOf(t.productId) ?? '')].filter((s) => !now.includes(s));
  // (a Founder Edition payment that got no number is the regular car in the account's rows)
  return rows.filter((o) => !gone.includes(o.sku) && !(o.sku === HYPERCAR_REGULAR_SKU && gone.includes(HYPERCAR_SKU)));
}

/** the ledger: what Apple says this Apple ID owns, with the account's own items over it (our server's rows, which are the
 *  ones with a `serial`, a number or null). With no answer from our server, those this phone already knew stay as they were.
 *  `ts` null: this build has no Apple to ask. `keep`: nobody is signed in, but nobody signed out either (the app was closed,
 *  which ends a session), so what the account gave stays until it is asked again */
async function withAccount(ts: IapTransaction[] | null, keep = false): Promise<Owned[]> {
  const kept = known(ts), over = (account: Owned[], numbered = true) => {
    // (Ultra from a Founder Edition is our server's word once it has answered: a payment that got no number got the regular car,
    // which doesn't include it. Bought by itself, it is Apple's word like any other item)
    const apple = toLedger(ts ?? []).filter((o) => numbered || !(o.entitlement === ULTRA_ENTITLEMENT && o.sku === HYPERCAR_SKU));
    if (ts) save(LISTED, [...new Set(ts.filter((t) => !t.revoked).map((t) => skuOf(t.productId)))]);
    return [...apple.filter((o) => !account.some((a) => a.entitlement === o.entitlement)), ...account];
  };
  if (!cars?.account()) { if (!keep) save(UNNUMBERED, []); return over(keep ? kept : []); }       // (the notes are the account's: read again when it signs in)
  const mine = await cars.items().catch(() => null);
  if (!mine) return over(kept);                                        // (our server is silent: Apple's word stands, the Founder Edition's Ultra too)
  save(UNNUMBERED, mine.unnumbered);
  noNumber(mine.unnumbered.map((u) => u.id));
  return over(mine.owned, false);
}
let asked = 0;                                       // (an answer that a later question or purchase has overtaken is dropped)
/** read the account's cars again (after signing in or out, or a purchase that finished while the app was closed) */
export async function syncCars(keep = false): Promise<void> {
  const b = bridge(), n = ++asked;
  const ts = b ? await listed(b).catch(() => undefined) : null;
  if (ts === undefined) return;                       // (Apple can't be reached: what this phone knew stays)
  const items = await withAccount(ts, keep);
  if (n === asked) await keepApple(items, ts);
}
/** what this player owns, asked again without a visit to the Store: as the app starts, when it comes back to the front and when
 *  StoreKit says something changed (a refund, an Ask to Buy approved), with an account or without one */
export async function readPurchases(): Promise<void> { if (bridge() || cars?.account()) await syncCars(true); }

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
async function buyNumbered(item: Sku): Promise<CheckoutResult> {
  const b = ultraNative(), s = cars, productId = IAP_PRODUCTS[item.sku];
  if (!b || !s) return { ok: false, code: 'refused', message: UNREACHABLE };
  const account = s.account();
  if (!account) return { ok: false, code: 'auth', message: 'Sign in first, so your number is saved to your account.' };
  const price = await b.postMessage({ op: 'price', productId }).catch(() => null);
  if (!price?.displayPrice) return { ok: false, code: 'network', message: 'The App Store could not be reached. Nothing was charged.' };
  // (a product still at another price in App Store Connect is never sold at it)
  if (price.cents !== String(item.price_cents)) return { ok: false, code: 'refused', message: 'The App Store has another price for this car, so it can\u2019t be sold right now. Nothing was charged.' };
  // no hold, no payment
  const hold = await s.hold(item.sku);
  if (!hold.ok) return hold;
  const t = await b.postMessage({ op: 'purchase', productId, account, price: price.displayPrice, cents: price.cents }).catch(() => null);
  if (t?.status === 'cancelled') { await s.release(item.sku); return { ok: false, code: 'refused', message: 'Purchase cancelled. Nothing was charged.' }; }
  if (t?.status === 'pending') waiting(account);
  if (t?.status === 'pending') return { ok: false, code: 'refused', message: `Waiting for a parent\u2019s OK (Ask to Buy). A number is held for you until ${clock(hold.until)}. If they say yes after that and no number is left, you get the regular OC Hypercar, and we show you how to ask Apple for the money back.` };
  // (no clear answer: the hold is left alone, because Apple may have taken the payment)
  if (t?.status !== 'purchased' || t.productId !== productId) return { ok: false, code: 'network', message: 'The App Store didn\u2019t finish. If you were charged, your car arrives by itself in a few minutes, or tap Restore Purchases.' };
  let got: CarGrant;
  try { got = await s.deliver(t.signedTransactionInfo); } catch { return { ok: false, code: 'network', message: 'Apple took your payment, and our server hasn\u2019t answered yet. Your car is safe: it arrives by itself in a few minutes, or tap Restore Purchases.' }; }
  waiting('');
  await b.postMessage({ op: 'finish', account, id: t.id }).catch(() => undefined);       // (not finished: it is delivered again later, and gets the same answer)
  if (got.why === 'none_left' || got.why === 'duplicate') noNumber([t.id]);
  await syncCars();
  const gave = got.edition === 'founder' ? item : skuById(HYPERCAR_REGULAR_SKU)!;
  if (got.why === 'none_left' || got.why === 'duplicate') toldUnnumbered(t.id);           // (the receipt says it now)
  return { ok: true, receipt: { id: t.id, sku: item.sku, name: item.name, amount_cents: item.price_cents, currency: item.currency, paid: price.displayPrice, at: new Date().toISOString(), test: got.test, grants: got.why === 'duplicate' ? [] : gave.grants.slice(), number: got.number, ...(got.why === 'none_left' || got.why === 'duplicate' ? { why: got.why } : {}) } };
}

let sheetOpen = false;                               // (Apple's sheet is up: never a second one)
export const APPLE_IAP: PaymentProvider = {
  id: 'apple-iap',
  async buy(req: CheckoutRequest): Promise<CheckoutResult> {
    const pre = precheck(req);
    if (!pre.ok) return pre;
    if (pre.item.limit) return buyNumbered(pre.item);
    const b = bridge();
    if (!b) return { ok: false, code: 'network', message: UNREACHABLE };
    if (sheetOpen) return { ok: false, code: 'refused', message: 'The App Store is already open for a purchase. Finish that one first.' };
    sheetOpen = true;
    let r: IapPurchase;
    try { r = await b.purchase({ id: IAP_PRODUCTS[pre.item.sku] }); } catch { return { ok: false, code: 'network', message: UNREACHABLE }; } finally { sheetOpen = false; }
    if (r.status === 'cancelled') return { ok: false, code: 'refused', message: 'Purchase cancelled. Nothing was charged.' };
    if (r.status === 'pending') return { ok: false, code: 'refused', message: 'Waiting for approval (Ask to Buy). Your items appear once it is approved.' };
    if (r.status === 'failed') return { ok: false, code: 'declined', message: r.message || 'The purchase did not go through. Nothing was charged.' };
    const t = r.transaction;
    fresh.set(t.productId, t);
    const ts = await listed(b).catch(() => null);
    asked++;
    // (Apple can't be asked just now: what this phone already knew stays beside the new item)
    const bought = toLedger([t]);
    await keepApple(ts ? await withAccount(ts, true) : [...list().filter((o) => !bought.some((n) => n.entitlement === o.entitlement)), ...bought], ts ?? [t]);
    return { ok: true, receipt: { id: t.transactionId, sku: pre.item.sku, name: pre.item.name, amount_cents: pre.item.price_cents, currency: pre.item.currency, paid: r.displayPrice ?? iapPrice(pre.item.sku) ?? '', at: t.purchaseDate, test: false, grants: grantsAt(pre.item, boughtAt(t)) } };
  },
  async restore(): Promise<RestoreResult> {
    const b = bridge(), mine = !!carAccount();
    if (!b && !mine) return { ok: false, count: 0, message: 'The App Store can\u2019t be reached right now, so nothing was restored. The items on this device still work.' };
    try {
      if (b) await b.sync();
      if (mine) await cars!.redeem();                       // (the Founder Edition: its receipt again, for its number)
      const ts = b ? await listed(b) : null, items = await withAccount(ts, true);
      asked++;
      await keepApple(items, ts);
      const n = new Set(items.map((o) => o.sku)).size, number = !mine && items.some((o) => o.sku === HYPERCAR_SKU) && !items.some((o) => o.entitlement === 'plaque-founder-edition');
      return { ok: true, count: items.length, message: (n ? `${n} purchase${n === 1 ? '' : 's'} restored from your Apple ID.` : 'No purchases on this Apple ID.') + (number ? ' Sign in to your account to get your Founder Edition\u2019s number back.' : '') };
    } catch (e) {
      if ((e as { code?: string } | null)?.code === 'CANCELLED') return { ok: false, count: 0, message: 'Restore cancelled. The items on this device stay as they were.' };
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

// StoreKit 2 sandbox, available only to the native debug build with an Apple
// sandbox app receipt. See OCApple.swift. The pass is for one named season.
const ultraId = (product: string) => BUNDLE_ID + '.' + product;
interface UltraReceipt { id: string; productId: string; signedTransactionInfo: string }
interface UltraNative {
  postMessage(command: { op: 'price'; productId: string }): Promise<{displayPrice: string; cents: string}>;
  postMessage(command: { op: 'purchase'; productId: string; account: string; cents: string; price: string }):
    Promise<({status: 'purchased'} & UltraReceipt) | {status: 'pending'} | {status: 'cancelled'}>;
  postMessage(command: { op: 'restore' | 'pending'; account: string }): Promise<UltraReceipt[]>;
  postMessage(command: { op: 'finish'; account: string; id: string }): Promise<boolean>;
}
function ultraNative(): UltraNative | undefined {
  const host = globalThis as unknown as { webkit?: { messageHandlers?: { ocUltraStore?: UltraNative } } };
  return host.webkit?.messageHandlers?.ocUltraStore;
}
function privacyPage() {
  try {
    const u = new URL(import.meta.env.VITE_OC_PRIVACY_URL);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch { /* The owner has not configured the privacy policy URL. */ }
  return '';
}
export const CLUB_LINKS = {
  terms: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  privacy: privacyPage(),
  manage: 'https://apps.apple.com/account/subscriptions',
};
export const CLUB_TERMS = (price: string) =>
  'OC Ultra Club costs ' + price + ' per month and renews automatically until you cancel. ' +
  'Your Apple Account is charged when you confirm and within 24 hours before each monthly renewal. ' +
  'Cancel at least 24 hours before renewal in Apple Account › Subscriptions. No minimum term. ' +
  'You keep access through the paid month. Sign in for 40 gems per day, play without ads and keep each monthly wrap after cancellation.';

// Never substitute a USD example for the localized StoreKit confirmation.
const quoted = new Map<string, string>();
export async function ultraPrice(product: string): Promise<string | null> {
  const b = ultraNative(), item = PRODUCTS.find(p => p.id === product);
  quoted.delete(product);
  if (!b || !item || (product === 'club' && !CLUB_LINKS.privacy)) return null;
  try {
    const p = await b.postMessage({ op: 'price', productId: ultraId(product) });
    if (p.cents !== String(item.cents) || !p.displayPrice) return null;
    quoted.set(product, p.displayPrice);
    return p.displayPrice;
  } catch { return null; }
}

// Resolve only after a successful wallet commit. On a timeout, retry the same
// receipt from Transaction.unfinished. The provider ID makes retries harmless.
export type VerifyUltra = (body: {op: 'apple'; signedTransactionInfo: string; approval?: string}) => Promise<unknown>;
async function deliver(b: UltraNative, account: string, t: UltraReceipt, verify: VerifyUltra, approval?: string) {
  // (the numbered car comes this way too: the same signed receipt, to the same endpoint, which gives it its number)
  if (!t.signedTransactionInfo || !t.id || !PRODUCTS.some(p => ultraId(p.id) === t.productId) && t.productId !== IAP_PRODUCTS[HYPERCAR_SKU])
    throw new Error('Unknown App Store purchase.');
  await verify({op: 'apple', signedTransactionInfo: t.signedTransactionInfo, approval});
  if (t.productId === IAP_PRODUCTS[HYPERCAR_SKU]) waiting('');
  await b.postMessage({op: 'finish', account, id: t.id});
}

export async function purchaseUltra(account: string, product: string, approval: string, verify: VerifyUltra,
  pending: (approval:string)=>Promise<unknown>): Promise<void> {
  const b = ultraNative(), item = PRODUCTS.find(p => p.id === product), price = quoted.get(product);
  if (!b || !item || !price || !account || !approval) throw new Error('Check the price again before you buy.');
  quoted.delete(product);
  const productId = ultraId(product);
  const t = await b.postMessage({ op: 'purchase', productId, account, price, cents: String(item.cents) });
  if (t.status === 'cancelled') throw new Error('Purchase cancelled.');
  if (t.status === 'pending') {
    await pending(approval);
    throw new Error('Waiting for Apple approval. Use Restore purchases once approved.');
  }
  if (t.status !== 'purchased' || t.productId !== productId) throw new Error('Unexpected App Store response.');
  await deliver(b, account, t, verify, approval);
}

export async function restoreUltra(account: string, verify: VerifyUltra, sync = true): Promise<number> {
  const b = ultraNative();
  if (!b || !account) {
    if (!sync) return 0;
    throw new Error('Sign in to restore these purchases.');
  }
  const transactions = await b.postMessage({op: sync ? 'restore' : 'pending', account});
  const seen = new Set<string>();
  let failed = false;
  for (const t of transactions) {
    if (seen.has(t.id)) continue;
    try {
      await deliver(b, account, t, verify);
      seen.add(t.id);
    } catch { failed = true; } // One pending receipt must not block unrelated restores.
  }
  if (failed) throw new Error('Some receipts are still pending. Retry Restore Purchases.');
  return seen.size;
}
