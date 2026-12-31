// The catalog, typed. `catalog.json` (what is sold, for how much, what it grants) and `cosmetics.json` (what each
// grant unlocks in the game) are the single source of truth; nothing here adds an item or a price. The server keeps
// its own copy (server/supabase/functions/_shared/catalog.json, written by `npm run store:sync`) and charges what
// that copy says, never what the page sends.
import { HYPERCAR_MYSTERY } from '../game/mystery';
import catalogJson from './catalog.json';
import cosmeticsJson from './cosmetics.json';
import founderJson from './founder.json';
import { storeOrder } from './store-order';
import { carById } from '../game/cars';
// the iPhone app's own items (only Remove ads today; PROJECT_OC_ADS.md): added to the catalog in the app build only, so a
// web build, its store and the server's copy never see them (the app sells them through In-App Purchase, iap.ts)
import { APP_ITEMS, APP_SELLS } from './catalog-app';
import { IOS_APP } from '../platform';

// The one founder window (src/store/founder.json), to the last second of March 31, 2027, Pacific time (moved from December
// 31, 2026, owner 2026-12-15): the Founders Package's founder extras come with a purchase made inside it, and the old
// Founder Pack, unlisted, names it ("FOUNDER_UNTIL"). The OC Hypercar Founder Edition left it on 2026-12-21: it is a run of
// 333 with no end date. The server's copy and the checker read the same file.
export const FOUNDER_UNTIL: string = founderJson.FOUNDER_UNTIL;

export type Kind = 'pack' | 'livery' | 'kit' | 'style' | 'tip' | 'club' | 'graphics' | 'app';   // app: an iPhone app item (catalog-app.ts)
export type Status = 'ready' | 'hook' | 'build';
export type FinishName = 'gloss' | 'metallic' | 'satin' | 'pearl';

export interface Sku {
  sku: string;
  name: string;
  kind: Kind;
  price_cents: number;
  currency: 'usd';
  mode: 'payment' | 'subscription';
  interval?: 'month' | 'year';
  window?: { until: string };
  serial?: boolean;                // the server numbers each sale (migration 0008); the device never does
  limit?: number;                  // how many are made, ever: the server holds one for the player before any payment opens
  line?: string;                   // what it is, in one short line, for its card
  // what this edition has in the game beyond its grants, a line each. Shown, and the item sold for real money, only once
  // in_game says it is there (nothing is sold before it exists); tools/store-check-catalog.mjs wants the file that draws it
  looks?: { text: string; in_game: boolean; file: string | null }[];
  custom_amount?: { minimum_cents: number; preset_cents: number; maximum_cents: number };
  grants: string[];
  // granted too when the purchase is made by FOUNDER_UNTIL, never after (owner, 2026-12-15, option A: the Founders
  // Package stays on sale; its badge, frame and roll are the founder extras)
  founder_grants?: string[];
  description: string;
  available: boolean;
  // shown in the store? Absent means yes. false: kept in the catalog (what it granted still works for anyone who owns
  // it, and the server can restore it) but not shown and not sold (the owner's trim, 2026-11-16, updated 2026-11-17:
  // the store shows the character pack, the Founders package and the OC Hypercar, a Founder Edition or the regular one)
  listed?: boolean;
  unavailable_reason?: string;     // why it can't be sold yet, in words the store shows
  caveat?: string;                 // a note for the owner (not shown in the store)
  min_age?: 18;                    // an 18+ purchase (the owner's rule for the Chad & Chadaline pack); unset: the store's 13+ rule
}

export interface Swatch { name: string; hex: string; metal?: boolean }   // metal: a bare metal finish, not paint (a brushed silver caliper)
export interface Entitlement {
  id: string;
  type: string;                    // paint, livery, wheels, style, badge, frame, credits-roll, paint-series, access, body-kit, car, outfit
  name: string;
  status: Status;
  hex?: string;
  finish?: FinishName;
  sub?: string;                    // a finish's second line ("Satin black")
  series?: string;                 // the collection a paint belongs to ("founders-collection")
  tune?: { metalness: number; roughness: number; clearcoat: number; clearcoatRoughness: number; flake: boolean };   // this paint's own material numbers, in place of its finish's
  cars?: string;
  car?: string;                    // a car-specific grant (wheels, kits)
  style?: string;
  rim?: Swatch;
  caliper?: Swatch;
  gloves?: Swatch | null;
  watch?: { model: string; kind: string; dial: Swatch };
  sleeve?: Swatch & { end: string };
  nails?: Swatch & { applies: string };
  while?: string;                  // "subscribed": taken back when the subscription ends
  exclusive?: string;
  never_resold?: boolean;
  needs?: string;
  hook?: string;
  vehicle?: string;                // a car the store grants: its id in src/game/cars.ts
  outside_slots?: boolean;         // ...which takes no garage slot
  sell_back?: boolean;             // false: never sold back for credits
  leds?: Swatch & { accent: string };
}

export interface Finish { metalness: number; roughness: number; clearcoat: number; clearcoatRoughness: number; status: Status }

interface Cosmetics {
  version: number;
  entitlements: Entitlement[];
  paint_finishes: Record<FinishName, Finish> & { note?: string };
}

export const CATALOG = (catalogJson as unknown as Sku[]).map((s) => (s.window?.until === 'FOUNDER_UNTIL' ? { ...s, window: { until: FOUNDER_UNTIL } } : s));
if (IOS_APP) {
  CATALOG.push(...APP_ITEMS);
  // (owner, 2026-12-15: "We'll make remove ads combined with the color change of cars for $4.99") in the app the
  // Founders Package also turns the ads off, and Remove ads is no longer sold on its own (catalog-app.ts)
  const fp = CATALOG.findIndex((s) => s.sku === 'founders-package');
  if (fp >= 0) CATALOG[fp] = { ...CATALOG[fp], grants: [...CATALOG[fp].grants, 'no-ads'], description: CATALOG[fp].description.replace('Looks only:', 'In the app it also turns the ads off: the freeway billboards show the game\u2019s own art. Looks only:') };
  // The app's first version has no numbered Founder Edition (owner, 2026-12-28), so the items it sells don't compare themselves
  // with one. Prices, grants and everything else are the catalog's own.
  const say = (sku: string, p: Partial<Sku>) => { const i = CATALOG.findIndex((s) => s.sku === sku); if (i >= 0) CATALOG[i] = { ...CATALOG[i], ...p }; };
  const text = (sku: string) => CATALOG.find((s) => s.sku === sku)?.description ?? '';
  say('hypercar-regular', { line: 'The whole car, in your garage today. It drives exactly like the one you can earn.',
    description: text('hypercar-regular').replace('the same car as the Founder Edition and as the one you can earn', 'the same car as the one you can earn').replace(/ It has no number[^.]*\./, '') });
  say('ultra-graphics', { description: text('ultra-graphics').replace(' The OC Hypercar Founder Edition includes it.', '') });
  say('founders-package', { description: text('founders-package').replace(/ It does not include the OC Hypercar Founder Edition[^.]*\./, ' It does not include the OC Hypercar, which is a separate item.') });
}
if (HYPERCAR_MYSTERY) for (const s of ['ultra-graphics', 'founders-package']) {   // (the mystery car isn't named)
  const i = CATALOG.findIndex((c) => c.sku === s);
  if (i >= 0) CATALOG[i] = { ...CATALOG[i], description: CATALOG[i].description.replace(/ [^.]*OC Hypercar[^.]*\./g, '') };
}
/** sold in the iPhone app's first version */
export const inApp = (sku: string) => APP_SELLS.includes(sku);
export const COSMETICS = cosmeticsJson as unknown as Cosmetics;
const ENTS = new Map(COSMETICS.entitlements.map((e) => [e.id, e]));
const SKUS = new Map(CATALOG.map((s) => [s.sku, s]));

export const skuById = (id: string) => SKUS.get(id) ?? null;
/** what a purchase of `s` made at `at` (ISO time or ms) grants: its grants, and its founder extras inside the window */
export const grantsAt = (s: Pick<Sku, 'grants' | 'founder_grants'>, at: string | number) => {
  const t = typeof at === 'number' ? at : Date.parse(at);
  return s.founder_grants && !(t > Date.parse(FOUNDER_UNTIL)) ? [...s.grants, ...s.founder_grants] : s.grants.slice();
};
/** inside the founder window right now? (the store's words for the extras) */
export const founderOpen = (now = Date.now()) => now <= Date.parse(FOUNDER_UNTIL);
export const entById = (id: string) => ENTS.get(id) ?? null;
export const FOUNDER_SKU = 'founder-pack-2026';
// the OC Hypercar, two ways (owner, 2026-12-21): one of 333 numbered Founder Editions, or the regular car, no limit
export const HYPERCAR_SKU = 'hypercar-founder';
export const HYPERCAR_REGULAR_SKU = 'hypercar-regular';
export const CHAD_SKU = 'cast-pack-duo';   // Chad and the Rovente
// the Ultra graphics add-on (owner, 2026-12-21); also included in the Founder Edition. Its price is catalog.json's
export const ULTRA_SKU = 'ultra-graphics';
/** Ultra graphics is for sale (owner, 2026-12-31: "remove OC ultra from the purchase option ... solely focus on that and sell it later"). Off: no card, no
 *  price, no lock and no free try anywhere, and the graphics are the free ones; whoever owns it keeps it. Turning it on again: this, catalog-app.ts APP_SELLS,
 *  iap.ts APP_SALE, OCStore.swift and the StoreKit file */
export const ULTRA_SALE: boolean = false;
// the Founder Pack's successor (the owner, 2026-11-17: the Colour Studio merged into it), coming soon
export const FOUNDERS_SKU = 'founders-package';

// the earnable cars' display names, read from src/game/cars.ts (each car's name lives there and only there)
export const CAR_NAMES: Record<string, string> = Object.fromEntries(['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e'].map((id) => [id, carById(id).name]));

// in the store at all (listed), whether on sale or a "coming soon" card
export const listed = (s: Pick<Sku, 'listed'>) => s.listed !== false;
// The store's one list, in the owner's order (2026-11-16: "remove any additional store options other than the chad
// package, oc hypercar, and color kit"; 2026-11-17: the colour kit merged into the Founders package): every listed sku,
// a character pack (a listed `pack` that is none of the others, like claude/cast's two-character pack once that branch
// merges) first, then the Founders package, then the OC Hypercar's two items side by side (the Founder Edition, then the
// regular one), then the rest, each group in catalog order. Nothing is added here: an item shows only by being in
// catalog.json and listed (store-order.ts, a pure rule the suite checks on its own).
export { storeOrder };
export const STORE_LIST: Sku[] = storeOrder(CATALOG.filter((s) => listed(s) && (ULTRA_SALE || s.sku !== ULTRA_SKU)), [HYPERCAR_SKU, HYPERCAR_REGULAR_SKU], FOUNDERS_SKU);

// on sale right now? (listed, available, and inside its window if it has one)
export function saleState(s: Sku, now = Date.now()): { ok: true } | { ok: false; why: string } {
  if (!listed(s) || (s.sku === ULTRA_SKU && !ULTRA_SALE)) return { ok: false, why: 'Not in the store.' };
  if (!s.available) return { ok: false, why: s.unavailable_reason ?? 'Not on sale yet: it goes on sale once it is in the game.' };
  // (the old Founder Pack is the one item with a window; the OC Hypercar has none)
  if (s.window && now > Date.parse(s.window.until)) return { ok: false, why: `${s.name} was sold until ${windowDate(s)}${s.sku === FOUNDER_SKU ? ' and is never sold again' : ''}.` };
  return { ok: true };
}
export const forSale = (now = Date.now()) => CATALOG.filter((s) => saleState(s, now).ok);

// "December 31, 2026" (or "Dec 31, 2026" short), in the window's own (Pacific) time
export function windowDate(s: Sku, month: 'long' | 'short' = 'long') {
  if (!s.window) return '';
  return new Date(s.window.until).toLocaleDateString('en-US', { month, day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });
}

// $3 on a card, $3.00 on a receipt
export function money(cents: number, exact = false) {
  const d = cents / 100;
  return '$' + (exact || cents % 100 ? d.toFixed(2) : String(d));
}
export function priceLine(s: Sku) {
  if (s.kind === 'tip' && s.custom_amount) return `From ${money(s.custom_amount.minimum_cents)}, pay what you want`;
  if (s.mode === 'subscription') return `${money(s.price_cents)} a ${s.interval ?? 'month'}`;
  return money(s.price_cents);
}

// the one car a sku's grants are for (a wheel set, a kit), or null when they fit any car
export function carFor(s: Sku): string | null {
  const cars = new Set(s.grants.map((g) => ENTS.get(g)?.car).filter((c): c is string => !!c));
  return cars.size === 1 && s.grants.every((g) => !!ENTS.get(g)?.car) ? [...cars][0] : null;
}

// every grant works through a code path the game has today (cosmetics.json's 'ready') and every one of its looks is in the
// game; live mode sells only these
export const grantsReady = (s: Sku) => s.grants.every((g) => ENTS.get(g)?.status === 'ready') && (s.looks ?? []).every((l) => l.in_game);

// a short line for each grant: what it is, for the item card
export function grantLine(e: Entitlement): string {
  switch (e.type) {
    case 'paint': return `${e.name} paint (${e.sub ? e.sub.toLowerCase() : e.finish})${e.leds ? `, ${e.leds.name} lights` : ''}${e.caliper ? `, ${e.caliper.name.toLowerCase()} calipers` : ''}`;
    case 'plaque': return `${e.name}, with your own number`;
    case 'wheels': return `${e.name} wheels, ${e.caliper?.name.toLowerCase()} calipers`;
    case 'style': return `${e.name}: ${[e.gloves?.name ?? 'bare hands', e.watch ? `the ${e.watch.model} watch` : '', e.sleeve?.name.toLowerCase()].filter(Boolean).join(', ')}`;
    case 'badge': return `${e.name} badge`;
    case 'frame': return e.name;
    case 'credits-roll': return `${e.name} (optional)`;
    default: return e.name;
  }
}
