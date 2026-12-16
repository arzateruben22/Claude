// What the house's screens read from src/game/house/data.json (the core's file; read here, never written): the 80
// cards, the eight collections, the free crates' draw tables, the level tables and Mara's Counter's prices. Plus the
// small pure helpers the card book needs (a card's maximum, the copies and cash for its next level, its Style), with
// exactly the rules of PROJECT_OC_HOUSE.md section 5.4 and tests/house-sim.mjs.
import DATA from '../../game/house/data.json';
import type { CrateKind, Family, Rarity, CardState } from './types';
import type { OddsCrate, PoolCard } from './oddsView';

interface CardRow { id: string; name: string; col: string; fam: Family; r: Rarity; art: 'ready' | 'build'; feature?: string }
interface CrateRow { name: string; mins: number; pool: 'all' | 'boulevard'; draws: [number, Record<Rarity, number>][]; newLegend?: boolean; paid?: number }
interface Data {
  odds: { version: number; date: string };
  cards: CardRow[];
  collections: { id: string; name: string }[];
  families: Record<Family, { live: boolean; when: string }>;
  levelCopies: Record<Rarity, number[]>;
  levelCash: Record<Rarity, number[]>;
  styleBase: Record<Rarity, number>;
  partsPerDraw: Record<Rarity, number>;
  boulevardFamilies: Family[];
  crates: Record<string, CrateRow>;
  pity: { E: number; L: number; minDraws: number };
  porch: number;
  maraBox: { everyMin: number; max: number };
  slotsAt: [number, number][];
  freeGems: { collectionFound: number };
  levels: { hl: number; name: string }[];
}
export const D = DATA as unknown as Data;

export type Card = CardRow;
export const CARDS: readonly Card[] = D.cards;
export const CARD: Readonly<Record<string, Card>> = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const COLLECTIONS = D.collections;
export const FREE_CRATES: readonly CrateKind[] = ['mara', 'road', 'chrome', 'heat', 'boulevard', 'weekly', 'legend'];
export const PORCH = D.porch;
export const MAX_SLOTS = Math.max(...D.slotsAt.map(([, n]) => n));
/** the house level at which each slot opens: [1, 1, 3, 5, 7] */
export const SLOT_OPENS_AT: readonly number[] = D.slotsAt.flatMap(([hl, n], i) => Array(n - (i ? D.slotsAt[i - 1][1] : 0)).fill(hl));
export const COLLECTION_GEMS = D.freeGems.collectionFound;
export const ODDS_DATE = D.odds.date;
export const PITY = D.pity;
export const PARTS = D.partsPerDraw;
export const levelName = (hl: number) => D.levels.find((l) => l.hl === hl)?.name ?? '';

export { RARITY_NAME } from './oddsView';
export const FAMILY_NAME: Readonly<Record<Family, string>> = { decor: 'Decor', outfit: 'Outfit', poster: 'Poster', emote: 'Emote', frame: 'Frame' };
export const FAMILY_WHAT: Readonly<Record<Family, string>> = {
  decor: 'A piece you place in a room\'s decor spots.',
  outfit: 'What your driver wears on foot.',
  poster: 'A framed print for the house\'s walls and the Showroom\'s plinths.',
  emote: 'A gesture on foot at the house and the venues.',
  frame: 'A photo and profile frame.',
};
/** when a family that isn't in the pools yet arrives (data.json families[].when, in the screens' words) */
export const FAMILY_LATER: Readonly<Record<Family, string>> = {
  decor: 'Comes with the studio\'s decor spots.',
  outfit: 'Comes when your driver\'s on-foot look can wear it.',
  poster: 'Comes with the studio\'s walls.',
  emote: 'Comes with the emote wheel (house level 4).',
  frame: 'Comes with photo mode at home.',
};

/** a crate's display facts */
export function crateInfo(k: CrateKind) {
  const c = D.crates[k];
  return { name: c.name, mins: c.mins, draws: c.draws.reduce((s, d) => s + d[0], 0) };
}
/** a crate as the odds view-model takes it */
export function oddsCrate(k: string): OddsCrate {
  const c = D.crates[k];
  return { id: k, name: c.name, mins: c.mins, draws: c.draws, families: c.pool === 'boulevard' ? D.boulevardFamilies : null, newLegend: !!c.newLegend, paid: c.paid };
}

/** copies to the maximum, the first included (Common 37, Rare 29, Epic 25, Legendary 18) */
export const maxCopies = (r: Rarity) => 1 + D.levelCopies[r].reduce((a, b) => a + b, 0);
/** the level a number of copies allows (the sim's levelOf) */
export function levelAllowed(r: Rarity, copies: number): number {
  if (copies <= 0) return 0;
  let lv = 1, used = 1;
  for (const k of D.levelCopies[r]) { if (copies >= used + k) { lv++; used += k; } else break; }
  return lv;
}
export interface Progress {
  found: boolean; lvl: number; copies: number; max: boolean;
  /** toward the next level: copies past this level's (have), the extra copies it needs (need), and its cash */
  next: { have: number; need: number; cash: number; ready: boolean } | null;
  style: number;
}
/** a card's progress from its state (copies held in all, level paid for) */
export function progressOf(card: Card, st: CardState | undefined): Progress {
  const copies = st?.copies ?? 0, lvl = st?.lvl ?? 0;
  const style = D.styleBase[card.r] * lvl;
  if (lvl <= 0) return { found: false, lvl: 0, copies: 0, max: false, next: null, style: 0 };
  if (lvl >= 5) return { found: true, lvl, copies, max: true, next: null, style };
  const used = 1 + D.levelCopies[card.r].slice(0, lvl - 1).reduce((a, b) => a + b, 0);
  const need = D.levelCopies[card.r][lvl - 1];
  const have = Math.max(0, Math.min(need, copies - used));
  return { found: true, lvl, copies, max: false, next: { have, need, cash: D.levelCash[card.r][lvl - 1], ready: have >= need }, style };
}
export const styleBase = (r: Rarity) => D.styleBase[r];
export const MAX_STYLE = CARDS.reduce((s, c) => s + D.styleBase[c.r] * 5, 0);

/** the pool a crate's odds are figured from: the live cards; with the player's copies for "your odds" */
export function livePool(live: readonly string[], cards?: Readonly<Record<string, CardState>>, pending?: Readonly<Record<string, number>>): PoolCard[] {
  return live.map((id) => CARD[id]).filter(Boolean).map((c) => (cards
    ? { id: c.id, name: c.name, r: c.r, fam: c.fam, held: cards[c.id]?.copies ?? 0, pending: pending?.[c.id] ?? 0, max: maxCopies(c.r) }
    : { id: c.id, name: c.name, r: c.r, fam: c.fam }));
}
