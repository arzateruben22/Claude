// The odds sheet's view-model (PROJECT_OC_HOUSE.md sections 6.3 to 6.5; App Store guideline 3.1.1): a PURE function
// of one crate's draw table and the live pool, nothing else. No React, no DOM, no data.json import, so it runs under
// `node --experimental-strip-types` and tests/house-ui-odds.mjs can prove it prints the same numbers as
// `node tests/house-sim.mjs --odds` for the same pool.
//
// Two readings of the same function:
//   - the Odds tab: the pool is every live card (nobody's progress in it). Each card's chance is its rarity's chance
//     divided by the live cards of that rarity, exactly the sim's table.
//   - the Your odds tab: the pool carries the player's copies (held, pending, max), so a card at its maximum leaves the
//     pool (rule 2), and a rarity with nothing left rolls DOWN to the next rarity that has a card, never up (rule 3),
//     or becomes Spare Parts when nothing is left at or below (rule 4). The Legend Crate's last draw is a Legendary you
//     don't have yet while one exists (rule 7). Pity (rule 5) is reported as counters, since it moves a whole crate's
//     first draw rather than any one card's odds.
import type { Rarity } from './types';

const RAR: readonly Rarity[] = ['C', 'R', 'E', 'L'];
export const RARITY_NAME: Readonly<Record<Rarity, string>> = { C: 'Common', R: 'Rare', E: 'Epic', L: 'Legendary' };
const PLURAL: Readonly<Record<Rarity, string>> = { C: 'Commons', R: 'Rares', E: 'Epics', L: 'Legendaries' };

/** A crate's draw table, as data.json `crates[id]` holds it (draw groups of [count, percent by rarity]). */
export interface OddsCrate {
  id: string;
  name: string;
  mins: number;                                                     // unlock time
  draws: ReadonlyArray<readonly [number, Readonly<Record<Rarity, number>>]>;
  families?: readonly string[] | null;                              // a pool limited to these families (the Boulevard Crate)
  newLegend?: boolean;                                              // the Legend Crate's 100% Legendary draw: one you lack first
  paid?: number;                                                    // a gem crate's price (slice 7; never on a slice 3 screen)
}
/** One card in the live pool. held / pending / max are the player's (omit them for the general sheet). */
export interface PoolCard { id: string; name: string; r: Rarity; fam: string; held?: number; pending?: number; max?: number }
export interface OddsOptions {
  version?: string;                                                 // the crate's odds version (odds.ts oddsVersion)
  date?: string;                                                    // its date (data.json odds.date)
  prices?: Readonly<Record<Rarity, number>>;                        // chosen-copy prices: the fair-value yardstick (slices 5-6)
  pity?: { E: number; L: number; rule: { E: number; L: number; minDraws: number } };
}

export interface OddsRow {
  first: number; last: number; n: number;                           // draws first..last (1-based), n of them
  odds: Record<Rarity, number>;                                     // percent per draw, as the table states it
  perCard: Record<Rarity, number | null>;                           // percent per card per draw (null: no card of it)
  newLegend: boolean;                                               // the Legend Crate's "one you lack first" draw
  text: { odds: Record<Rarity, string>; perCard: Record<Rarity, string> };   // printed exactly as the sim prints them
}
export interface CardOdds {
  id: string; name: string; r: Rarity;
  perDraw: number[];                                                // percent per draw, one per row (0 when it can't come)
  perCrate: number;                                                 // chance of at least one copy in this crate, 0..1
}
export interface OddsView {
  crate: string; name: string; mins: number; draws: number; paid: number | null;
  version: string; date: string;
  rows: OddsRow[];
  pEpicPlus: number; pLegend: number;                               // P(at least one), 0..1, before pity (the table's columns)
  expected: Record<Rarity, number>;                                 // expected copies per crate by rarity
  value: number | null; valueRatio: number | null;                  // at chosen-copy prices, in gems (slices 5-6 only)
  pool: Record<Rarity, number>;                                     // cards of each rarity in this crate's pool
  open: Record<Rarity, number>;                                     // of those, still below their maximum
  cards: CardOdds[];                                                // every card that can come from this crate now
  parts: Record<Rarity, number>;                                    // percent per draw (summed over rows) that gives Spare Parts, by the draw's rarity
  partsRow: number[];                                               // percent per draw that gives Spare Parts, one per row
  notes: string[];                                                  // roll-down and the Legend rule, in a sentence each
  pity: { applies: boolean; epicIn: number; legendIn: number; first: Rarity | null } | null;
  empty: boolean;                                                   // no live card in this crate's pool at all
}

const pct = (r: Rarity, v: number) => v.toFixed(r === 'C' || r === 'R' ? 2 : 3) + '%';

export function oddsView(crate: OddsCrate, livePool: readonly PoolCard[], opt: OddsOptions = {}): OddsView {
  const inPool = livePool.filter((c) => !crate.families || crate.families.includes(c.fam));
  const byR = (list: readonly PoolCard[]) => Object.fromEntries(RAR.map((r) => [r, list.filter((c) => c.r === r)])) as Record<Rarity, PoolCard[]>;
  const all = byR(inPool);
  // rule 2: a card at its maximum (held + sealed) leaves the pool
  const isOpen = (c: PoolCard) => c.max == null || (c.held ?? 0) + (c.pending ?? 0) < c.max;
  const avail = byR(inPool.filter(isOpen));

  const rows: OddsRow[] = [];
  const exp: Record<Rarity, number> = { C: 0, R: 0, E: 0, L: 0 };
  const parts: Record<Rarity, number> = { C: 0, R: 0, E: 0, L: 0 };
  const partsRow: number[] = crate.draws.map(() => 0);
  const per = new Map<string, number[]>();
  const rolled = new Map<Rarity, Rarity | 'parts'>();
  let pNoEpicPlus = 1, pNoLeg = 1, value = 0, first = 1;
  crate.draws.forEach(([n, odds], gi) => {
    const tot = RAR.reduce((s, r) => s + odds[r], 0);
    for (const r of RAR) { const p = odds[r] / tot; exp[r] += n * p; if (opt.prices) value += n * p * opt.prices[r]; }
    pNoEpicPlus *= Math.pow(1 - (odds.E + odds.L) / tot, n);
    pNoLeg *= Math.pow(1 - odds.L / tot, n);
    const perCard = Object.fromEntries(RAR.map((r) => [r, odds[r] && all[r].length ? odds[r] / all[r].length : null])) as Record<Rarity, number | null>;
    const newLegend = !!crate.newLegend && odds.L === 100;
    rows.push({
      first, last: first + n - 1, n, odds: { ...odds }, perCard, newLegend,
      text: {
        odds: Object.fromEntries(RAR.map((r) => [r, `${odds[r]}%`])) as Record<Rarity, string>,
        perCard: Object.fromEntries(RAR.map((r) => [r, perCard[r] == null ? '-' : pct(r, perCard[r]!)])) as Record<Rarity, string>,
      },
    });
    first += n;
    // the player's own per-card chance in this row: its rarity, then down, never up; nothing left gives Parts
    for (const r of RAR) {
      if (!odds[r]) continue;
      const p = (100 * odds[r]) / tot;
      const order = [r, ...RAR.slice(0, RAR.indexOf(r)).reverse()];
      let landed = false;
      for (const rr of order) {
        let list = avail[rr];
        if (newLegend && rr === 'L') { const lack = list.filter((c) => (c.held ?? 0) + (c.pending ?? 0) === 0); if (lack.length) list = lack; }
        if (!list.length) continue;
        for (const c of list) { const a = per.get(c.id) ?? crate.draws.map(() => 0); a[gi] += p / list.length; per.set(c.id, a); }
        if (rr !== r && !rolled.has(r)) rolled.set(r, rr);
        landed = true; break;
      }
      if (!landed) { parts[r] += p; partsRow[gi] += p; if (!rolled.has(r)) rolled.set(r, 'parts'); }
    }
  });

  const cards: CardOdds[] = inPool.filter((c) => per.has(c.id)).map((c) => {
    const perDraw = per.get(c.id)!;
    let none = 1;
    crate.draws.forEach(([n], gi) => { none *= Math.pow(1 - perDraw[gi] / 100, n); });
    return { id: c.id, name: c.name, r: c.r, perDraw, perCrate: 1 - none };
  });

  const notes: string[] = [];
  for (const [r, to] of rolled) {
    const why = all[r].length ? `All your ${PLURAL[r]} in this crate are at their maximum` : `No ${RARITY_NAME[r]} card is in this crate's pool yet`;
    notes.push(to === 'parts' ? `${why}: its ${RARITY_NAME[r]} draws give Spare Parts.` : `${why}: its ${RARITY_NAME[r]} draws are ${PLURAL[to]}.`);
  }
  if (crate.newLegend && avail.L.length) {
    notes.push(avail.L.some((c) => (c.held ?? 0) + (c.pending ?? 0) === 0)
      ? 'The last draw is a Legendary you don\'t have yet.'
      : 'You have every Legendary: the last draw is any Legendary you can still level.');
  }

  const nDraws = crate.draws.reduce((s, d) => s + d[0], 0);
  let pity: OddsView['pity'] = null;
  if (opt.pity) {
    const { E, L, rule } = opt.pity;
    pity = {
      applies: nDraws >= rule.minDraws,
      epicIn: Math.max(1, rule.E + 1 - E),
      legendIn: Math.max(1, rule.L + 1 - L),
      first: L >= rule.L ? 'L' : E >= rule.E ? 'E' : null,
    };
  }
  const count = (m: Record<Rarity, PoolCard[]>) => Object.fromEntries(RAR.map((r) => [r, m[r].length])) as Record<Rarity, number>;
  return {
    crate: crate.id, name: crate.name, mins: crate.mins, draws: nDraws, paid: crate.paid ?? null,
    version: opt.version ?? '', date: opt.date ?? '',
    rows, pEpicPlus: 1 - pNoEpicPlus, pLegend: 1 - pNoLeg, expected: exp,
    value: opt.prices ? value : null, valueRatio: opt.prices && crate.paid ? value / crate.paid : null,
    pool: count(all), open: count(avail), cards, parts, partsRow, notes, pity, empty: inPool.length === 0,
  };
}

/** The view as the lines `node tests/house-sim.mjs --odds` prints for this crate (one per draw group), so the test
 *  can compare them byte for byte. The value column needs `prices` in the options. */
export function simLines(v: OddsView): string[] {
  return v.rows.map((row, i) => {
    const head = i ? '' : v.name + (v.paid ? ` (${v.paid} gems)` : '');
    const leg = row.text.odds.L + (row.newLegend ? ' (one you lack first)' : '');
    const per = RAR.map((r) => row.text.perCard[r]).join(' / ');
    const pE = i ? '' : (100 * v.pEpicPlus).toFixed(1) + '%';
    const pL = i ? '' : (100 * v.pLegend).toFixed(1) + '%';
    const val = i ? '' : Math.round(v.value ?? NaN) + ' gems' + (v.valueRatio ? ` (${v.valueRatio.toFixed(3)}x)` : '');
    return `| ${head} | ${row.n} | ${row.text.odds.C} | ${row.text.odds.R} | ${row.text.odds.E} | ${leg} | ${per} | ${pE} | ${pL} | ${val} |`;
  });
}

/** a percent for the screens: at least two significant figures, never "0%" for a chance that exists */
export function fmtPct(p: number): string {
  if (p === 0) return '0%';
  if (p >= 99.95 && p < 100) return '99.9%';
  if (p >= 10) return p.toFixed(1).replace(/\.0$/, '') + '%';
  if (p >= 1) return p.toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + '%';
  const d = Math.min(4, 1 - Math.floor(Math.log10(p)));
  return p.toFixed(d) + '%';
}
