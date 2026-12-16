// Crates (PROJECT_OC_HOUSE.md section 6): sealing (contents rolled once, when earned, with pity in earn order), where a
// crate goes (a free slot, else the porch, else the mailbox; a drive crate waits instead of going to the mailbox), the
// bench (works through the slots by itself, oldest first, one at a time, while you are away), opening, the drive cycle
// (one crate per 15 active miles) and Mara's Box (one every 4 hours, up to 3 wait). Pure functions over the save; the
// logic is the simulator's (tests/house-sim.mjs seal, earnChest, refill, advanceBench, openReady), in wall-clock ms.
import { D, cardDef, crateDef, type Live } from './config';
import { addCopies, drawList } from './cards';
import { oddsVersion, pickRarity } from './odds';
import { crateRng } from './rng';
import type { CardId, CrateId, CrateSrc, Draw, HeldCrate, HouseSave, Rarity } from './types';

const MIN = 60000;
export const drawsIn = (crate: CrateId) => crateDef(crate).draws.reduce((a, d) => a + d[0], 0);

/** roll a crate's contents now, from rng(hash(seed, uid)), and count its copies as pending (the pool rule) */
export function seal(s: HouseSave, crate: CrateId, src: CrateSrc, now: number, live: Live): HeldCrate {
  const ch = crateDef(crate), uid = ++s.serial, R = crateRng(s.seed, uid), n = drawsIn(crate), out: Draw[] = [];
  const counts = n >= D.pity.minDraws;
  let first = true;
  for (const [k, odds] of ch.draws) for (let i = 0; i < k; i++) {
    let r: Rarity;
    if (first && counts && s.pity.L >= D.pity.L) r = 'L';
    else if (first && counts && s.pity.E >= D.pity.E) r = 'E';
    else r = pickRarity(odds, R());
    first = false;
    // the card's uniform is drawn only when there is a card to pick (the simulator's order)
    const list = drawList(s, ch.pool, r, live, !!ch.newLegend && odds.L === 100);
    if (list) { const pick = list[Math.floor(R() * list.length)]; out.push({ card: pick.id }); s.pending[pick.id] = (s.pending[pick.id] ?? 0) + 1; }
    else out.push({ parts: r });
  }
  if (counts) {
    const got = out.map((d) => ('parts' in d ? d.parts : cardDef(d.card)!.r));
    s.pity.L = got.includes('L') ? 0 : s.pity.L + 1;
    s.pity.E = got.includes('L') || got.includes('E') ? 0 : s.pity.E + 1;
  }
  return { uid, crate, earnedAt: now, src, oddsVersion: oddsVersion(crate, live), contents: out, state: 'sealed', until: 0 };
}

/** crate slots now: 2 at HL1, 3 at HL3, 4 at HL5, 5 at HL7 (or 5 with the early slot) */
export function slotsCount(s: HouseSave): number {
  let n = 0;
  for (const [h, k] of D.slotsAt) if (s.hl >= h) n = k;
  return Math.max(s.earlySlot ? 5 : 0, n);
}

/** a crate earned: a free slot, else the porch; a drive crate waits (null: the cycle pauses, nothing is sealed) when both
 *  are full, and any other crate is never lost: it goes to the mailbox */
export function earnCrate(s: HouseSave, crate: CrateId, src: CrateSrc, now: number, live: Live, drive = false): { held: HeldCrate; where: 'slot' | 'porch' | 'mailbox' } | null {
  if (s.slots.length < slotsCount(s)) { const h = seal(s, crate, src, now, live); s.slots.push(h); advanceBench(s, now); return { held: h, where: 'slot' }; }
  if (s.porch.length < D.porch) { const h = seal(s, crate, src, now, live); s.porch.push(h); return { held: h, where: 'porch' }; }
  if (drive) return null;
  const h = seal(s, crate, src, now, live); s.mailbox.push(h); return { held: h, where: 'mailbox' };
}

/** the bench works through the slots in earn order by itself, one crate at a time; a finished crate waits, ready.
 *  Returns the crates that became ready. */
export function advanceBench(s: HouseSave, now: number): HeldCrate[] {
  const ready: HeldCrate[] = [];
  const startNext = (at: number) => { const nx = s.slots.find((c) => c.state === 'sealed'); if (nx) { nx.state = 'unlocking'; nx.until = at + crateDef(nx.crate).mins * MIN; } };
  for (;;) {
    const bench = s.slots.find((c) => c.state === 'unlocking');
    if (bench && bench.until <= now) { bench.state = 'ready'; ready.push(bench); startNext(bench.until); continue; }
    if (!bench) startNext(now);
    return ready;
  }
}

/** room in the slots: the porch first, then the mailbox; then the mailbox into the porch */
export function refill(s: HouseSave, now: number): HeldCrate[] {
  const n = slotsCount(s);
  while (s.slots.length < n && (s.porch.length || s.mailbox.length)) s.slots.push(s.porch.length ? s.porch.shift()! : s.mailbox.shift()!);
  while (s.porch.length < D.porch && s.mailbox.length) s.porch.push(s.mailbox.shift()!);
  return advanceBench(s, now);
}

/** open a crate: its sealed draws become copies and Spare Parts. Takes it out of wherever it was. */
export function openCrate(s: HouseSave, h: HeldCrate, now: number): { draws: Draw[]; found: CardId[] } {
  const found: CardId[] = [];
  for (const d of h.contents) {
    if ('parts' in d) { s.parts += D.partsPerDraw[d.parts]; continue; }
    s.pending[d.card] = Math.max(0, (s.pending[d.card] ?? 0) - 1);
    if (!s.pending[d.card]) delete s.pending[d.card];
    if (addCopies(s, d.card, 1, now).found) found.push(d.card);
  }
  for (const list of [s.slots, s.porch, s.mailbox, s.bought]) { const i = list.indexOf(h); if (i >= 0) list.splice(i, 1); }
  return { draws: h.contents.map((d) => ({ ...d })), found };
}

/** the crate the drive cycle gives at a position: RRCRRRCRRRRCRRRCRRRL, repeating */
export const driveCrate = (idx: number): CrateId => D.driveCycleCrates[D.driveCycle[idx % D.driveCycle.length]];

/** Mara's Box: one every 4 hours from the anchor, up to 3 held (a night's sleep loses nothing). Moves the anchor. */
export function maraTick(s: HouseSave, now: number): number {
  const m = s.maraBox, every = D.maraBox.everyMin * MIN;
  const add = Math.floor((now - m.anchor) / every);
  if (add > 0) { m.held = Math.min(D.maraBox.max, m.held + add); m.anchor = m.held === D.maraBox.max ? now : m.anchor + add * every; }
  return m.held;
}
/** when the next Mara's Box comes (ms), or null while 3 wait */
export const maraNext = (s: HouseSave) => (s.maraBox.held >= D.maraBox.max ? null : s.maraBox.anchor + D.maraBox.everyMin * MIN);

/** every copy sealed in held crates, counted again from the crates themselves (a loaded save's `pending` is rebuilt) */
export function countPending(s: HouseSave): Record<CardId, number> {
  const out: Record<CardId, number> = {};
  for (const list of [s.slots, s.porch, s.mailbox, s.bought]) for (const h of list) for (const d of h.contents) if ('card' in d) out[d.card] = (out[d.card] ?? 0) + 1;
  return out;
}
