// The odds (PROJECT_OC_HOUSE.md sections 6.3 to 6.5): the numbers every odds sheet shows, generated from data.json and
// the live pool, never typed twice. The odds screen and tests/house.mjs read these same functions.
//   oddsSheet(crate): the "Odds" tab: per draw group, each rarity's chance and each card's chance per draw
//   expectedValue(crate): the "What it's worth" tab: expected copies by rarity, P(at least one Epic or better), P(at least
//     one Legendary), the value at chosen-copy (direct-buy) prices and, for a gem crate, that value over its price
//   yourOdds(crate, save): the "Your odds" tab: each card's exact chance per draw for this player now (maxed cards out,
//     roll-down and Spare Parts applied), with a sentence for each rule that applies and the pity counters
import { D, cardDef, crateDef, type Live } from './config';
import { held, openPool, pend, poolCards, rollDown } from './cards';
import { hash32 } from './rng';
import { RARITIES, type CardId, type CrateId, type HouseSave, type Odds, type Rarity } from './types';

/** a rarity from a uniform u in [0, 1): the same walk as the simulator's pickRarity */
export function pickRarity(odds: Odds, u: number): Rarity {
  let acc = 0;
  const tot = RARITIES.reduce((s, r) => s + odds[r], 0);
  for (const r of RARITIES) { acc += odds[r] / tot; if (u < acc) return r; }
  return 'L';
}

/** the odds version of a crate: data.json's odds version, then a hash of its draw table and its live pool. It changes
 *  whenever either does; a gem crate's first purchase under a new version needs "I've read the odds" again. */
const VERSIONS = new WeakMap<Live, Map<CrateId, string>>();
export function oddsVersion(crate: CrateId, live: Live): string {
  let m = VERSIONS.get(live);
  if (!m) { m = new Map(); VERSIONS.set(live, m); }
  let v = m.get(crate);
  if (!v) {
    const ch = crateDef(crate), p = poolCards(ch.pool, live);
    const ids = RARITIES.map((r) => p[r].map((c) => c.id).join(',')).join('|');
    v = `${D.odds.version}.${hash32(JSON.stringify(ch.draws), ch.newLegend ? 'new' : '', ids).toString(36)}`;
    m.set(crate, v);
  }
  return v;
}

export interface OddsRow {
  draws: number;                          // how many draws use this row
  pct: Odds;                              // each rarity's chance per draw, percent (the published table)
  perCard: Record<Rarity, number | null>; // each card's chance per draw, percent (null where the rarity can't come or has no live card)
  cards: Record<Rarity, number>;          // live cards of each rarity in this crate's pool
  newLegend: boolean;                     // the Legend Crate's last draw: a Legendary you lack, first
}
/** the "Odds" tab: one row per draw group, from the live pool (all cards live and none maxed: the published numbers) */
export function oddsSheet(crate: CrateId, live: Live): OddsRow[] {
  const ch = crateDef(crate), p = poolCards(ch.pool, live);
  return ch.draws.map(([n, odds]) => ({
    draws: n,
    pct: { ...odds },
    perCard: Object.fromEntries(RARITIES.map((r) => [r, odds[r] && p[r].length ? odds[r] / p[r].length : null])) as Record<Rarity, number | null>,
    cards: Object.fromEntries(RARITIES.map((r) => [r, p[r].length])) as Record<Rarity, number>,
    newLegend: !!ch.newLegend && odds.L === 100,
  }));
}

export interface Worth {
  crate: CrateId; name: string; draws: number;
  exp: Record<Rarity, number>;            // expected copies by rarity
  pEpicPlus: number; pLegend: number;     // P(at least one Epic or better), P(at least one Legendary), before pity
  value: number;                          // gems, at chosen-copy prices
  price: number | null;                   // a gem crate's price in gems
  ratio: number | null;                   // value / price (the fair-value rule: 0.95 to 1.05)
}
/** the "What it's worth" tab on a fresh book (no card maxed; the simulator's oddsSummary) */
export function expectedValue(crate: CrateId): Worth {
  const ch = crateDef(crate);
  let pNoEpicPlus = 1, pNoLeg = 1, value = 0;
  const exp = { C: 0, R: 0, E: 0, L: 0 } as Record<Rarity, number>;
  for (const [n, odds] of ch.draws) {
    const tot = RARITIES.reduce((s, r) => s + odds[r], 0);
    for (const r of RARITIES) { const p = odds[r] / tot; exp[r] += n * p; value += n * p * D.directGems[r]; }
    pNoEpicPlus *= Math.pow(1 - (odds.E + odds.L) / tot, n); pNoLeg *= Math.pow(1 - odds.L / tot, n);
  }
  return { crate, name: ch.name, draws: ch.draws.reduce((s, d) => s + d[0], 0), exp, pEpicPlus: 1 - pNoEpicPlus, pLegend: 1 - pNoLeg, value, price: ch.paid ?? null, ratio: ch.paid ? value / ch.paid : null };
}

export interface CardOdds { card: CardId; rarity: Rarity; perDraw: number[] }   // chance per draw in each draw group (0..1)
export interface YourOdds {
  crate: CrateId; version: string;
  cards: CardOdds[];                      // every card with a chance, in data order
  parts: Record<Rarity, number>[];        // per draw group: the chance a draw is Spare Parts of each rolled rarity
  value: number;                          // this player's expected value at chosen-copy prices (Parts at 1 gem each)
  notes: string[];                        // plain sentences for each rule that applies now
  pity: { epicIn: number; legendIn: number; next: Rarity | null };   // crates of 3+ draws until the guarantee
}
const NAMES: Record<Rarity, string> = { C: 'Common', R: 'Rare', E: 'Epic', L: 'Legendary' };
/** the "Your odds" tab: the exact chance of each card per draw for this player now. Roll-down only: a rarity with
 *  nothing open becomes the next rarity down that has something; nothing at or below gives Spare Parts. (The first
 *  draw of a crate of 3 or more draws is an Epic or a Legendary when a pity counter is due: see `pity`.) */
export function yourOdds(crate: CrateId, s: HouseSave, live: Live): YourOdds {
  const ch = crateDef(crate), base = poolCards(ch.pool, live);
  const open = openPool(s, ch.pool, live);
  const per = new Map<CardId, number[]>(), parts: Record<Rarity, number>[] = [];
  let value = 0;
  ch.draws.forEach(([n, odds], gi) => {
    const tot = RARITIES.reduce((a, r) => a + odds[r], 0), pr = { C: 0, R: 0, E: 0, L: 0 } as Record<Rarity, number>;
    for (const r of RARITIES) {
      const p = odds[r] / tot; if (!p) continue;
      const rr = rollDown(r).find((x) => open[x].length);
      if (!rr) { pr[r] += p; value += n * p * D.partsPerDraw[r]; continue; }
      let list = open[rr];
      if (ch.newLegend && odds.L === 100 && rr === 'L') { const un = list.filter((c) => held(s, c.id) + pend(s, c.id) === 0); if (un.length) list = un; }
      for (const c of list) {
        const a = per.get(c.id) ?? new Array(ch.draws.length).fill(0);
        a[gi] += p / list.length; per.set(c.id, a);
        value += n * (p / list.length) * D.directGems[c.r];
      }
    }
    parts.push(pr);
  });
  const notes: string[] = [];
  for (const r of RARITIES) {
    if (!base[r].length || ch.draws.every(([, o]) => !o[r])) continue;
    if (!open[r].length) {
      const to = rollDown(r).slice(1).find((x) => open[x].length);
      notes.push(to ? `All your ${NAMES[r]}s are maxed: this crate's ${NAMES[r]} draws are ${NAMES[to]}s.` : `Nothing at or below ${NAMES[r]} is left for you: those draws are Spare Parts (${D.partsPerDraw[r]} each).`);
    }
  }
  const pity = pityView(s, ch.draws.reduce((a, d) => a + d[0], 0));
  if (pity.next) notes.push(`This crate's first draw is a ${NAMES[pity.next]} (the pity counter is due).`);
  const cards = [...per.entries()].map(([card, perDraw]) => ({ card, rarity: cardDef(card)!.r, perDraw }));
  return { crate, version: oddsVersion(crate, live), cards, parts, value, notes, pity };
}

/** crates of 3 or more draws until each guarantee (0: the next such crate's first draw is guaranteed) */
export function pityView(s: HouseSave, draws: number): YourOdds['pity'] {
  const epicIn = Math.max(0, D.pity.E - s.pity.E), legendIn = Math.max(0, D.pity.L - s.pity.L);
  const counts = draws >= D.pity.minDraws;
  return { epicIn, legendIn, next: counts && legendIn === 0 ? 'L' : counts && epicIn === 0 ? 'E' : null };
}

/** the printed per-card percentages of section 6.3: Common and Rare to 2 places, Epic and Legendary to 3 */
export const pctText = (r: Rarity, v: number | null) => (v == null ? '-' : v.toFixed(r === 'C' || r === 'R' ? 2 : 3) + '%');
