// The OC Hypercar Founder Edition: what only it has (PROJECT_OC_HYPERCAR.md section 7, milestone M6). Nothing here
// sells anything and nothing here counts owners: the store sells the car, and its server gives the plaque numbers, 1 to 333
// (owner, 2026-12-21; owner-refs/briefs/founder-200-2026-12-21.md). Without one (owner mode, a test purchase) every plaque
// reads "No. 0000 · OWNER" (TEST in our own tests' build), and no number is ever made up on the device.
//
// No imports but the build's own constants: the car's shape (src/preview/car-shape.ts), the cockpit, the garage and the run card all read it.

import { SAYS_TEST } from '../platform';

export const FOUNDER_CAR = 'oc-hyper';

// How many are made, ever. The store's server counts them (migration 0008) and never gives a number past this; the game only
// prints it, and tools/store-check-catalog.mjs keeps it the same everywhere. There is no end date.
export const FOUNDER_LIMIT = 333;

// How a player comes by the OC Hypercar: a Founder Edition (its plaque's entitlement, and nothing else, makes it one; owner
// mode counts), the regular one bought in the store, or earned free on Founders' Road. It is one car and it drives the
// same every way; bought and earned are the same 'standard' edition, without the number and the founder look.
export type HypercarFrom = 'founder' | 'earned' | 'bought' | null;
export function hypercarFrom(o: { owner?: boolean; plaque: boolean; car: boolean; earned: boolean }): HypercarFrom {
  return o.owner || o.plaque ? 'founder' : o.earned ? 'earned' : o.car ? 'bought' : null;
}
export const editionOf = (from: HypercarFrom): 'founder' | 'standard' | null => (from === null ? null : from === 'founder' ? 'founder' : 'standard');

// The paint and the LED colour reserved to it: the garage offers them on no other car (finishesFor below), and no
// other car's shape carries the LED strips at all.
export const GLACIER_SILVER = { id: 'glacier-silver', name: 'Glacier Silver', hex: 0xc8d3e8, car: FOUNDER_CAR } as const;
// (the strip's colours as lane M2 tuned them under ACES: a pale ice core, a deeper blue body and a deeper outer glow;
// car-shape.ts explains the numbers)
export const FOUNDER_ICE = { id: 'founder-ice', name: 'Founder Ice', core: 0x5eb8ff, halo: 0x1e6fd8, edge: 0x0c4fb8, car: FOUNDER_CAR } as const;

// The plaque's number. THE ONE FUNCTION THE STORE FILLS: the serial on this profile's `hypercar-founder` entitlement
// (given by the store's server when the payment succeeds, 1 to 333, never reused; 0 is kept for owner-mode testing).
// The game sets it from the store's entitlement rows (Game.ts, src/store/entitlements.ts serialOf) whenever they
// change; no number is ever made up on the device, and test purchases have none.
let storeSerial: number | null = null;
const real = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= FOUNDER_LIMIT;
export function setFounderSerial(n: number | null) { storeSerial = real(n) ? n : null; }
export function founderSerial(): number | null { return storeSerial; }

/** a founder car with no number: the owner's own copy (owner mode lends it), or a purchase that wasn't real money */
export const NO_NUMBER = SAYS_TEST ? 'No. 0000 · TEST' : 'No. 0000 · OWNER';
// what the plaques, the garage card, the run card and the store print: "042 / 333"
export function plaqueNumber(serial = founderSerial()) {
  return real(serial) ? `${String(serial).padStart(3, '0')} / ${FOUNDER_LIMIT}` : NO_NUMBER;
}
export function plaqueLine(serial = founderSerial()) { return `FOUNDER EDITION · ${plaqueNumber(serial)}`; }

// The finishes the garage offers each car: every car's own paint, and the founder pair only on the founder car.
export interface Finish { id: string; name: string; hex: number; only?: string }
export const FINISHES: Finish[] = [
  { id: 'rosso-gt', name: 'Rosso', hex: 0xa80d10 },
  { id: 'blu-brio', name: 'Blu Notte', hex: 0x1d4f9c },
  { id: 'giallo-corsa', name: 'Giallo', hex: 0xf5c518 },
  { id: 'vela-pearl', name: 'Pearl', hex: 0xf3f1ec },
  { id: GLACIER_SILVER.id, name: GLACIER_SILVER.name, hex: GLACIER_SILVER.hex, only: FOUNDER_CAR },
];
export function finishesFor(carId: string) { return FINISHES.filter((f) => !f.only || f.only === carId); }
// a paint for a car: a reserved one asked for on another car falls back to that car's own colour
export function paintFor(carId: string, hex: number, own: number) {
  const f = FINISHES.find((x) => x.hex === hex);
  return f && f.only && f.only !== carId ? own : hex;
}
