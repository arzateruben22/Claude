// The house's slice 3 screens (PROJECT_OC_HOUSE.md section 6, section 16 slice 3): the types they render, and the ONE
// thin adapter the economy core (src/game/house/HouseBook.ts, built in parallel on claude/house-core-2026-12-16) feeds
// them at integration. The screens never change house state themselves: they read `view()` and call the four actions.
//
// Static content (the 80 cards, the collections, every crate's draw table, the level tables, the Counter's prices) is
// read from src/game/house/data.json by ./catalog.ts, so the adapter carries only the player's state. Each field below
// maps straight onto the save of section 13.2 (HouseSave); the comment on each says from where.
//
// No gems are priced anywhere in slice 3 (gems are slices 5 to 6): the adapter has no gem field, no store product and
// nothing that buys cash or power. The only "gems" the screens print is a collection's reward (40, once), as a reward.

export type Rarity = 'C' | 'R' | 'E' | 'L';
export const RARITIES: readonly Rarity[] = ['C', 'R', 'E', 'L'];
export type Family = 'decor' | 'outfit' | 'poster' | 'emote' | 'frame';
/** The crates slice 3 shows: the free ones. The gem crates (goldkey, showroom) are slice 7 and never appear here. */
export type CrateKind = 'mara' | 'road' | 'chrome' | 'heat' | 'boulevard' | 'weekly' | 'legend';
export type CrateSource = 'drive' | 'heat' | 'venue' | 'rung' | 'weekly' | 'livedin' | 'season' | 'welcome';
/** One draw, as sealed in a crate (HouseSave Draw): a card copy, or Spare Parts when nothing was left at or below. */
export type Draw = { card: string } | { parts: Rarity };

/** A crate the player holds (HouseSave HeldCrate without its contents: the screens never see what is sealed inside
 *  until the player opens it). */
export interface HeldCrateView {
  uid: number;                                  // HeldCrate.uid (the crate serial)
  crate: CrateKind;                             // HeldCrate.crate
  src: CrateSource;                             // HeldCrate.src
  earnedAt: number;                             // HeldCrate.earnedAt (ms)
  state: 'sealed' | 'unlocking' | 'ready';      // HeldCrate.state: sealed = waiting for the bench
  until: number;                                // HeldCrate.until (ms): when an unlocking crate is ready
  oddsVersion: string;                          // HeldCrate.oddsVersion: the odds it was sealed under
}

/** A card's state (HouseSave.cards[id]). `copies` counts every copy held, the first included (the sim's `copies`,
 *  capped at the card's maximum); `lvl` is the level paid for (0 = not found). If the core stores spare copies
 *  instead, the adapter adds the spent ones back. */
export interface CardState { copies: number; lvl: 0 | 1 | 2 | 3 | 4 | 5 }

/** One of Mara's Counter's offers (HouseBook.counterOffers()). Cash only, never gems. */
export interface CounterOfferView {
  id: string;                                   // the offer id buyOffer() takes ('C:2027-01-04', 'E:w2027-01-04')
  slot: Rarity;                                 // today's Common / Rare, this week's Epic / Legendary
  card: string;                                 // card id
  copies: number;                               // 2 for the Common, 1 for the others (data.json counter)
  cash: number;                                 // its price in cash (credits earned by driving)
  period: 'day' | 'week';
  bought: boolean;                              // each offer buys once
}

/** Everything the screens render. HouseBook maps its save onto this; every field is plain data. */
export interface HouseView {
  now: number;                                  // the injected clock (ms), the same one HouseBook uses
  cash: number;                                 // the profile's credits (Wallet.cash())
  hl: number;                                   // HouseSave.hl, 1 to 10
  slots: number;                                // crate slots open now: 2 at HL1, 3 at HL3, 4 at HL5, 5 at HL7 or the early slot
  crates: { slots: HeldCrateView[]; porch: HeldCrateView[]; mailbox: HeldCrateView[] };   // HouseSave, in earn order
  driveWaiting: boolean;                        // slots and porch full: the drive cycle waits for room (section 6.2)
  maraBox: { held: number; max: number; nextAt: number | null };   // HouseSave.maraBox; nextAt null while `max` wait
  cards: Record<string, CardState>;             // HouseSave.cards (a card missing here is not found)
  pending: Record<string, number>;              // HouseSave.pending: copies sealed in held crates (the pool rule)
  collections: string[];                        // HouseSave.collections: found, their 40 gems paid once
  counter: CounterOfferView[];                  // HouseBook.counterOffers()
  pity: { E: number; L: number };               // HouseSave.pity: crates of 3+ draws in a row without one
  live: string[];                               // card ids in the pools now: family live and art ready (R12)
  odds: { version: Record<CrateKind, string>; date: string };   // odds.ts oddsVersion per crate now, and its date
}

/** The adapter: the whole interface the slice 3 screens need from the core. */
export interface HouseAdapter {
  view(): HouseView;
  /** called whenever the house changes (HouseBook.on); returns the unsubscribe */
  subscribe(fn: () => void): () => void;
  /** open a ready crate (HouseBook.open): its sealed draws in the order drawn, or null if it isn't ready */
  open(uid: number): Draw[] | null;
  /** open one waiting Mara's Box (one draw, opened at once), or null if none waits */
  openMaraBox(): Draw[] | null;
  /** buy the next level of a card with cash (HouseBook.levelUp); false if the copies or the cash aren't there */
  levelUp(card: string): boolean;
  /** buy one of Mara's Counter's offers with cash (HouseBook.buyOffer); false if bought, short of cash or maxed */
  buyOffer(id: string): boolean;
}

/** The look the rest of the UI is in: App.tsx's retroOn(settings) ? 'retro' : 'ultra' */
export type Look = 'retro' | 'ultra';
export type HouseTab = 'crates' | 'book' | 'counter';
