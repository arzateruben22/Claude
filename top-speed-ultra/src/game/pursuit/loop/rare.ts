// How rare the ribbon is: one run in LOOP.odds may meet it (decided once, as the run starts, from a die of its own, so nothing else
// in the run draws another number for it), only once Heat 5 has been held for a minute, and one a day at most: the day it came is
// written down as it comes, and only a later day than that one can have another (so setting a clock back opens nothing, a second
// tab finds the day written, and a restart too). Nothing buys it, and nothing says when. No imports but the table: the tests and
// the 100,000 simulated runs use these same functions.
import { LOOP } from './loop-table';
import { rng } from '../../util';

export const STAMP_KEY = 'tsu.loop';
type Box = Pick<Storage, 'getItem' | 'setItem'>;

/** may this run meet it at all? */
export const rolls = (seed: number) => rng(seed)() * LOOP.odds < 1;
/** has the run earned it by now? */
export const earned = (heat: number, held: number) => heat >= LOOP.heat && held >= LOOP.held;
/** the last day one came ('' none yet) */
export function lastDay(box: Box | null) {
  try { const d = (JSON.parse(box?.getItem(STAMP_KEY) ?? '{}') as { day?: unknown }).day; return typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) ? d : ''; } catch { return ''; }
}
export const dayOpen = (box: Box | null, today: string) => today > lastDay(box);
export function stamp(box: Box | null, today: string) { try { box?.setItem(STAMP_KEY, JSON.stringify({ day: today })); return lastDay(box) === today; } catch { return false; } }
