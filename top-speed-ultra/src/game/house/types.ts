// The house's types (PROJECT_OC_HOUSE.md section 13.2): the two saves, the crate a player holds, a draw, the events.
// Types only: nothing here runs.

export type Rarity = 'C' | 'R' | 'E' | 'L';
export const RARITIES: readonly Rarity[] = ['C', 'R', 'E', 'L'];
export type CrateId = 'mara' | 'road' | 'chrome' | 'heat' | 'boulevard' | 'weekly' | 'legend' | 'goldkey' | 'showroom';
export type RoomId = 'studio' | 'trophy' | 'workshop' | 'lounge' | 'kitchen' | 'roof' | 'garage' | 'showroom';
export type CardId = string;
export type Family = 'decor' | 'outfit' | 'poster' | 'emote' | 'frame';
export type VenueId = 'lot57' | 'stoppage';
export type AgeBand = 'unknown' | 'under13' | 'teen' | 'adult';

/** one draw of a crate: a card copy, or Spare Parts when nothing is left at or below the rolled rarity. There is no cash,
 *  XP, miles or Road Points field, by design (tests/house.mjs crate.noCash) */
export type Draw = { card: CardId } | { parts: Rarity };

export type CrateSrc = 'mara' | 'drive' | 'heat' | 'venue' | 'rung' | 'weekly' | 'livedin' | 'season' | 'welcome' | 'gems';
export interface HeldCrate {
  uid: number;                                         // the crate serial (seeds its contents)
  crate: CrateId; earnedAt: number;
  src: CrateSrc;
  oddsVersion: string;
  contents: Draw[];                                    // sealed when earned
  state: 'sealed' | 'unlocking' | 'ready'; until: number;
}

export type BuildJob = { kind: 'hl' } | { kind: 'room'; room: RoomId; tier: 2 | 3 };
export interface Crew { job: BuildJob | null; startedAt: number; until: number }
export interface CardState { copies: number; lvl: 0 | 1 | 2 | 3 | 4 | 5; firstAt: number }
export interface WeekState { goals: number; weekly: boolean; lived: boolean; chrome: boolean }

export interface HouseSave {                           // localStorage 'tsu.house'
  v: 1;
  seed: number;                                        // random at creation; a crate's contents: rng(hash(seed, uid))
  keyAt: number | null;
  hl: number;                                          // 1..10
  rooms: Record<RoomId, 1 | 2 | 3>;
  crews: Crew[];
  earlySlot: boolean; earlyCrew: boolean;              // gem buys (18+), kept as history; never set in slice 1
  slots: HeldCrate[]; porch: HeldCrate[]; mailbox: HeldCrate[]; bought: HeldCrate[];   // bought: sealed until Open
  serial: number;                                      // the last crate uid
  drive: { idx: number; milesSeen: number; pending: number };   // the cycle; active miles already counted
  maraBox: { held: number; anchor: number };
  pity: { E: number; L: number };
  cards: Record<CardId, CardState>;
  pending: Record<CardId, number>;                     // copies sealed in held crates (for the pool rule)
  parts: number;
  placed: Record<string, CardId>;                      // decor spot id -> card id
  weeks: Record<string, WeekState>;                    // by weekKey (the Monday's local day)
  season: { id: number; rpAtStart: number; tier: number };
  counter: { bought: string[] };                       // 'C:2027-01-04', 'E:w2027-01-04', ... (last 30)
  heatDay: string;                                     // the local day a Heat Crate was last earned
  collections: string[];                               // found (gems paid once)
  friends: Record<string, { pts: number; lvl: 1 | 2 | 3 | 4 | 5; last: string }>;
  plaques: string[];                                   // 'first-tenant' | 'landmark' | 'masterwork'
  seenOdds: Partial<Record<CrateId, string>>;          // the odds version acknowledged
  migrated: { homes: 'no' | 'pending' | 'done'; welcome: boolean };
  // Gate inputs the house cannot derive on its own (progress.ts keeps them; hooks.ts copies them in): the venue
  // passport rungs reached, and whether a Pursuit run has reached Heat 4. Added to section 13.2's list because gates(n)
  // takes no arguments.
  rungs: Record<VenueId, 0 | 1 | 2 | 3>;
  heat4: boolean;
}

export interface GemLedgerEntry { at: number; delta: number; bucket: 'earned' | 'bought' | 'test'; src: string; ref?: string }
export interface GemSave {                             // localStorage 'tsu.gems'
  v: 1;
  earned: number;                                      // the earned bucket (device)
  boughtMirror: number;                                // the server's bought bucket, as last synced (slice 6); 0 before
  test: number;                                        // StoreKit test-configuration gems; wiped at live
  ledger: GemLedgerEntry[];                            // last 500
}

/** what the house tells the game (toasts, the HUD line, later the house's screens) */
export type HouseEvent =
  | { type: 'key'; at: number }
  | { type: 'crate'; uid: number; crate: CrateId; src: CrateSrc; where: 'slot' | 'porch' | 'mailbox' | 'bought' }
  | { type: 'benchFull'; text: string }                       // the drive cycle waits for room
  | { type: 'ready'; uid: number; crate: CrateId }
  | { type: 'opened'; uid: number; crate: CrateId; draws: Draw[] }
  | { type: 'maraBox'; draws: Draw[] }
  | { type: 'card'; card: CardId; lvl: number; found: boolean }
  | { type: 'collection'; col: string }
  | { type: 'gems'; delta: number; src: string; balance: number }
  | { type: 'level'; hl: number }
  | { type: 'room'; room: RoomId; tier: 2 | 3 }
  | { type: 'build'; job: BuildJob; until: number }
  | { type: 'lived'; week: string; by: 'weekly' | 'goals' }
  | { type: 'season'; id: number; tier: number }
  | { type: 'plaque'; id: string }
  | { type: 'refund'; amount: number; why: string };

/** a cash wallet, the same shape progress.ts's Wallet has (the profile's credits) */
export interface Wallet { cash(): number; add(n: number): void }
export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

// ------------------------------------------------------------------------------------------------ data.json's shape
export type Odds = Record<Rarity, number>;             // percent, summing to 100
export interface CrateDef { name: string; mins: number; pool: 'all' | 'boulevard'; draws: [number, Odds][]; newLegend?: boolean; paid?: number }
export interface CardDef { id: CardId; name: string; col: string; fam: Family; r: Rarity; art: 'ready' | 'build'; feature?: string }
export interface LevelDef {
  hl: number; name: string; opens: string;
  cash?: number; mins?: number; style?: number; miles?: number;
  rungs?: Partial<Record<VenueId, number>>; anyRegular?: boolean; heat4?: boolean; lived?: number; allDecor?: boolean; allRoomsT3?: boolean;
}
export interface RoomDef { id: RoomId; name: string; open: number; t2: { cash: number; mins: number }; t3: { cash: number; mins: number }; decor: number[] }
export interface CounterDef { copies: number; cash: number; weekly?: boolean }
export interface HouseData {
  v: number;
  odds: { version: number; date: string };
  assumptions: { cashPerMile: Record<'low' | 'mid' | 'high', number> };
  progress: {
    goals: { drive: [number, number][]; fast: [number, number][]; venue: number[]; allThree: number; streakPerDay: number; streakMax: number };
    weekly: { kind: string; target: number; cash: number; rp: number }[];
    marketer: { perMinute: number; perDay: number }; vvMembership: number; roadPointsPerMile: number;
    venuePoints: { perMinute: number; perDay: number }; goalPoints: number;
  };
  key: { miles: number };
  livedInGoals: number;
  freeGems: { allThree: number; weekly: number; seasonEvery3Tiers: number; houseLevel: number; rung: number[]; collectionFound: number; housewarming: number };
  gems: { speedPerHour: number; slot5: number; crew2: number; legendDirectPerDay: number };
  directGems: Record<Rarity, number>;
  packs: { id: string; cents: number; gems: number }[];
  families: Record<Family, { live: boolean; when: string }>;
  collections: { id: string; name: string }[];
  perCollection: [Family, Rarity][];
  cards: CardDef[];
  levelCopies: Record<Rarity, number[]>;
  partsPerDraw: Record<Rarity, number>;
  levelCash: Record<Rarity, number[]>;
  styleBase: Record<Rarity, number>;
  boulevardFamilies: Family[];
  counter: Record<Rarity, CounterDef> & { keep: number };
  crates: Record<CrateId, CrateDef>;
  pity: { L: number; E: number; minDraws: number };
  driveCycle: string;
  driveCycleCrates: Record<string, CrateId>;
  milesPerDriveCrate: number;
  porch: number;
  maraBox: { everyMin: number; max: number };
  slotsAt: [number, number][];
  heatCrate: { minHeat: number; perDay: number };
  season: { days: number; rpPerTier: number; tiers: number; gemsEvery: number; chromeAt: number[]; legendAt: number[]; cardsAt: number[]; epoch: string; cards: CardId[] };
  levels: LevelDef[];
  crew2At: number;
  rooms: RoomDef[];
  venue: { regularMin: number; legendMin: number };
  migration: { orangewood: string; refund: number; plaque: string; welcomeMiles: number; welcomeCrate: CrateId };
  friends: { id: string; name: string }[];
  plaques: string[];
  guardrails: {
    adultCapCents: number; adultMaxCents: number; raiseWaitHours: number; capWindowDays: number;
    teenCapCents: number; teenMaxCents: number; pauseAfter: number; pauseWindowHours: number; returnHours: number; ledgerMax: number;
  };
  shipped: { gemPacks: boolean; gemCrates: boolean; paidTime: boolean; boughtGems: boolean };
}
