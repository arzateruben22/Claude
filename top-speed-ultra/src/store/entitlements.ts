// What you own: the set of entitlement ids (cosmetics.json) your purchases granted, for the signed-in account.
//
// TEST MODE: kept in this browser's storage per test account, with the test receipts, as in Lumevina's demo.
// LIVE: read from Supabase's `entitlements` table (row-level security: you read only your own rows; only the Stripe
// webhook writes them) and cached on the device, so your cosmetics still show offline. restore() reads it again.
//
//   has(id), list(), restore(), onStoreChange(fn) (from ./bus) for the change event the game listens to.
//   serialOf(id): the Founder Edition number the server wrote on that entitlement row, or null (never made up here).
//     The plaque's grant ('plaque-founder-edition') is the one that makes an OC Hypercar a Founder Edition.
//   storeCars() and syncGarage(book): the cars the store grants, put in the garage outside the slot count.
//   ULTRA_ENTITLEMENT: the Ultra graphics add-on's id (who may use it: ./ultra.ts).
import { CONFIG, sbHeaders } from './config';
import { load, save, emit, onStoreChange } from './bus';
import { current, accessToken } from './account';
import { skuById, COSMETICS } from './catalog';
import { IOS_APP, SAYS_TEST } from '../platform';

// serial: the number the server gave when the payment succeeded (migration 0008), 1 to 333. Test purchases have none:
// only the server numbers a sale.
// test: a test purchase gave it (Stripe's test keys, Apple's sandbox). Once the store is live it no longer counts as owned.
export interface Owned { entitlement: string; sku: string; granted_at: string; serial?: number | null; test?: boolean }
export interface Receipt {
  id: string;                     // OCU-TEST-… in test mode, the Stripe Checkout Session id live
  sku: string;
  name: string;
  amount_cents: number;
  currency: string;
  paid?: string;                  // the app: what the App Store charged, in Apple's own words ("4,99 €"). When it is here (even
                                  // empty: Apple gave no words) the receipt shows it and never amount_cents, our US price
  card?: string;                  // "Visa •••• 4242" (test mode only; live, Stripe's page took the card)
  at: string;
  test: boolean;
  grants: string[];
  roll_name?: string | null;
  number?: number | null;         // a Founder Edition's number, as the server gave it; null: a test purchase (none)
  // (the app) paid through Apple for a Founder Edition, but no number was given: none were left, or the player had one
  why?: 'none_left' | 'duplicate';
}

const OWNED_KEY = 'ocu.store.owned';          // { [userId]: { items, at } }: the test ledger, or the live cache
const RECEIPTS_KEY = 'ocu.store.receipts';    // { [userId]: Receipt[] }  test mode's order history
type Book = Record<string, { items: Owned[]; at: number }>;

let book = load<Book>(OWNED_KEY, {});
// (the app build has no sign-in: what the Apple ID owns is kept in the ledger under IAP_LEDGER; iap.ts grantIap)
const ledger = (): Owned[] => { const s = current(); return s ? book[s.userId]?.items ?? [] : IOS_APP ? book[IAP_LEDGER]?.items ?? [] : []; };
// what the store's server said last: real money, or still its test keys (kept, so the garage opens right without a connection)
const LIVE_KEY = 'ocu.store.livemode';
let liveStore = CONFIG.live && load<boolean>(LIVE_KEY, false);
export function setLiveStore(live: boolean) {
  if (!CONFIG.live || live === liveStore) return;
  liveStore = live; save(LIVE_KEY, live); emit();
}
const rows = (): Owned[] => (liveStore ? ledger().filter((o) => !o.test) : ledger());
// (the Founder Edition includes Ultra graphics since 2026-12-21: a founder from before has the plaque and no row for it on
// this device, until the server's own backfill, migration 0009, is read)
const mine = (): Owned[] => {
  const r = rows(), plaque = r.find((o) => o.entitlement === 'plaque-founder-edition');
  return plaque && !r.some((o) => o.entitlement === ULTRA_ENTITLEMENT) ? [...r, { ...plaque, entitlement: ULTRA_ENTITLEMENT }] : r;
};

export const list = (): Owned[] => mine().slice();
export const has = (id: string) => mine().some((o) => o.entitlement === id);
export const ownsSku = (sku: string) => { const s = skuById(sku); return !!s && s.grants.every(has); };
export function serialOf(id: string): number | null {
  const n = mine().find((o) => o.entitlement === id)?.serial;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : null;
}

// The cars the store grants (cosmetics.json: type 'car' with a `vehicle`, `outside_slots` and `sell_back: false`).
// `all` are the vehicles only the store gives; `owned` are those the signed-in account owns right now.
export function storeCars(): { owned: string[]; all: string[] } {
  const cars = COSMETICS.entitlements.filter((e) => e.type === 'car' && !!e.vehicle && e.outside_slots);
  return { owned: cars.filter((e) => has(e.id)).map((e) => e.vehicle!), all: cars.map((e) => e.vehicle!) };
}
// Put them in the game's garage (src/game/profile.ts setStoreCars): in it while owned, outside the slot count, never
// sold back for credits; a refund or a sign-out takes the car out, and signing in again (Restore) puts it back.
export function syncGarage(book: { setStoreCars(owned: string[], all: string[]): boolean }): boolean {
  const c = storeCars();
  return book.setStoreCars(c.owned, c.all);
}

// The Ultra graphics mode (decision 15; the paid add-on since 2026-12-21, and included in the Founder Edition). Who
// may use it, the lock and the free try are ./ultra.ts; this is only the entitlement's id.
export const ULTRA_ENTITLEMENT = 'graphics-ultra';
export const HAVE_ULTRA = 'You already have Ultra graphics, so there is nothing to buy.';

export const receipts = (): Receipt[] => { const s = current(); return s ? load<Record<string, Receipt[]>>(RECEIPTS_KEY, {})[s.userId] ?? [] : []; };

function put(userId: string, items: Owned[]) {
  book = { ...load<Book>(OWNED_KEY, {}), [userId]: { items, at: Date.now() } };
  save(OWNED_KEY, book);
  emit();
}

// THE APP BUILD ONLY: iap.ts writes what Apple says this Apple ID owns (a purchase or Restore Purchases); it replaces
// the ledger, so a refunded (revoked) item leaves it
export const IAP_LEDGER = 'apple-iap';
export function grantIap(items: Owned[]) {
  if (!IOS_APP) throw new Error('grantIap is for the app build');
  put(IAP_LEDGER, items);
}

// TEST MODE ONLY: payments.ts calls this after a successful test-card payment
export function grantTest(r: Receipt) {
  const s = current();
  if (!CONFIG.demo || !s?.test) throw new Error('grantTest is for our own tests\u2019 build');
  const at = r.at, now = mine().filter((o) => !r.grants.includes(o.entitlement));
  put(s.userId, [...now, ...r.grants.map((g) => ({ entitlement: g, sku: r.sku, granted_at: at }))]);
  const all = load<Record<string, Receipt[]>>(RECEIPTS_KEY, {});
  all[s.userId] = [r, ...(all[s.userId] ?? [])].slice(0, 50);
  save(RECEIPTS_KEY, all);
}

// read your items again: test mode from this browser, live from the server (and refresh the cache)
export async function restore(): Promise<{ ok: boolean; count: number; message: string }> {
  const s = current();
  if (!s) return { ok: false, count: 0, message: 'Sign in with the email you bought with to restore your items.' };
  if (!CONFIG.live) {
    book = load<Book>(OWNED_KEY, {});
    emit();
    const n = mine().length;
    return { ok: true, count: n, message: n ? `${n} item${n === 1 ? '' : 's'} on this account${SAYS_TEST ? ' (test mode: kept in this browser)' : ''}.` : SAYS_TEST ? 'No test purchases on this account yet.' : 'Nothing on this account yet.' };
  }
  const token = await accessToken();
  if (!token) return { ok: false, count: mine().length, message: 'Sign in again to restore your items.' };
  try {
    const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/entitlements?select=entitlement,sku,granted_at,serial,test&revoked_at=is.null&order=granted_at.asc`, { headers: sbHeaders(token, false) });
    if (!r.ok) return { ok: false, count: mine().length, message: `Your items could not be loaded (${r.status}). The ones on this device still work.` };
    const rows = await r.json() as Owned[];
    put(s.userId, rows);
    const n = mine().length;
    return { ok: true, count: n, message: n ? `${n} item${n === 1 ? '' : 's'} restored.` : 'No purchases on this account.' };
  } catch {
    return { ok: false, count: mine().length, message: 'No connection. The items on this device still work offline.' };
  }
}

// The website, live: what the account owns is asked again as the game starts, and when the page comes back to the front after an
// hour or more, so a refund (or a purchase on another device) shows without a visit to the Store. Quietly: offline, or with the
// sign-in run out, this device keeps what it knew. (The app's own is src/ultra/cloud.ts drain)
const AGAIN_MS = 3600e3;
export function watchOwned() {
  if (IOS_APP || !CONFIG.live) return;
  let at = 0;
  const read = () => { if (!current() || Date.now() - at < AGAIN_MS) return; at = Date.now(); void restore(); };
  read();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) read(); });
}

// live: after signing in, load what the account owns
let lastUser: string | null = current()?.userId ?? null;
onStoreChange(() => {
  const u = current()?.userId ?? null;
  if (u !== lastUser) { lastUser = u; if (u && CONFIG.live) void restore(); }
});
