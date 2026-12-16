// Cards (PROJECT_OC_HOUSE.md section 5): copies and levels, Style, the pool rules (one copy per draw, a card at its
// maximum leaves the pool counting copies sealed in held crates, roll-down only, Spare Parts when nothing is left).
// Pure functions over the save; the cash for a level goes through the Wallet (the profile's credits), never anything else.
import { CARDS, D, cardDef, maxCopies, type Live } from './config';
import { RARITIES, type CardDef, type CardId, type CardState, type HouseSave, type Rarity, type Wallet } from './types';

export { maxCopies };

/** the level a number of copies reaches (0 for none; the first copy is level 1) */
export function levelOf(r: Rarity, copies: number): number {
  if (copies <= 0) return 0;
  let lv = 1, used = 1;
  for (const k of D.levelCopies[r]) { if (copies >= used + k) { lv++; used += k; } else break; }
  return lv;
}
/** extra copies still needed for the next level (0 at the maximum) */
export function copiesToNext(r: Rarity, copies: number): number {
  const lv = levelOf(r, copies);
  if (lv >= 5) return 0;
  if (lv === 0) return 1;
  return 1 + D.levelCopies[r].slice(0, lv).reduce((a, b) => a + b, 0) - copies;
}
/** cash for the next level of a card at level `lvl` (1..4), or null at 0 or 5 */
export const levelCash = (r: Rarity, lvl: number): number | null => (lvl >= 1 && lvl <= 4 ? D.levelCash[r][lvl - 1] : null);

export const held = (s: HouseSave, id: CardId) => s.cards[id]?.copies ?? 0;
export const pend = (s: HouseSave, id: CardId) => s.pending[id] ?? 0;
/** a card stays in the pool while its held plus sealed copies are under its maximum */
export const isOpen = (s: HouseSave, c: CardDef) => held(s, c.id) + pend(s, c.id) < maxCopies(c.r);

/** the house's Style: each card's base times its (paid) level */
export function style(s: HouseSave): number {
  let n = 0;
  for (const [id, st] of Object.entries(s.cards)) { const c = cardDef(id); if (c) n += D.styleBase[c.r] * st.lvl; }
  return n;
}
/** the Style the copies alone would allow if every level were paid for (the sim's "copies allow Style 950" gate) */
export function copyStyle(s: HouseSave): number {
  let n = 0;
  for (const [id, st] of Object.entries(s.cards)) { const c = cardDef(id); if (c) n += D.styleBase[c.r] * levelOf(c.r, st.copies); }
  return n;
}
export const maxStyle = () => CARDS.reduce((n, c) => n + D.styleBase[c.r] * 5, 0);

/** a crate's pool by rarity: the live cards of its families ('boulevard': outfits, emotes and frames), in data order.
 *  Cached per live test (the card list is fixed); callers must not change the arrays. */
const POOLS = new WeakMap<Live, Map<string, Record<Rarity, readonly CardDef[]>>>();
export function poolCards(pool: 'all' | 'boulevard', live: Live): Record<Rarity, readonly CardDef[]> {
  let m = POOLS.get(live);
  if (!m) { m = new Map(); POOLS.set(live, m); }
  let out = m.get(pool);
  if (!out) {
    const o = { C: [], R: [], E: [], L: [] } as Record<Rarity, CardDef[]>;
    for (const c of CARDS) if (live(c) && (pool === 'all' || D.boulevardFamilies.includes(c.fam))) o[c.r].push(c);
    out = o; m.set(pool, out);
  }
  return out;
}
/** the pool as it stands for this player: maxed cards (held + sealed) left out */
export function openPool(s: HouseSave, pool: 'all' | 'boulevard', live: Live): Record<Rarity, CardDef[]> {
  const p = poolCards(pool, live), out = {} as Record<Rarity, CardDef[]>;
  for (const r of RARITIES) out[r] = p[r].filter((c) => isOpen(s, c));
  return out;
}
/** the rarities a draw that rolled `r` tries, in order: its own, then down; never up */
export const rollDown = (r: Rarity): Rarity[] => [r, ...RARITIES.slice(0, RARITIES.indexOf(r)).reverse()];

/** one draw: the rolled rarity, then down, among the open cards; `wantNew` (the Legend Crate's last draw) prefers a
 *  Legendary you have none of, held or sealed. null: nothing open at or below, so the draw is Spare Parts. */
export function drawCard(s: HouseSave, pool: 'all' | 'boulevard', r: Rarity, u: number, live: Live, wantNew = false): CardDef | null {
  const list = drawList(s, pool, r, live, wantNew);
  return list ? list[Math.floor(u * list.length)] : null;
}
/** the cards a draw that rolled `r` chooses among, uniformly (the first rarity at or below with an open card), or null */
export function drawList(s: HouseSave, pool: 'all' | 'boulevard', r: Rarity, live: Live, wantNew = false): readonly CardDef[] | null {
  const p = poolCards(pool, live);
  for (const rr of rollDown(r)) {
    let list = p[rr].filter((c) => isOpen(s, c));
    if (wantNew && rr === 'L') { const un = list.filter((c) => held(s, c.id) + pend(s, c.id) === 0); if (un.length) list = un; }
    if (list.length) return list;
  }
  return null;
}

/** copies arrive (capped at the card's maximum); the first copy finds the card at level 1. Returns whether it was found now */
export function addCopies(s: HouseSave, id: CardId, n: number, now: number): { found: boolean; added: number } {
  const c = cardDef(id);
  if (!c || !(n > 0)) return { found: false, added: 0 };
  const st: CardState = s.cards[id] ?? (s.cards[id] = { copies: 0, lvl: 0, firstAt: 0 });
  const before = st.copies;
  st.copies = Math.min(maxCopies(c.r), before + n);
  const found = before === 0 && st.copies > 0;
  if (found) { st.lvl = 1; st.firstAt = now; }
  return { found, added: st.copies - before };
}

/** pay a level the copies allow, with cash: false (nothing taken) when the copies or the cash are short */
export function levelUp(s: HouseSave, id: CardId, wallet: Wallet): boolean {
  const c = cardDef(id), st = s.cards[id];
  if (!c || !st || st.lvl < 1 || st.lvl >= 5) return false;
  if (levelOf(c.r, st.copies) <= st.lvl) return false;
  const cost = levelCash(c.r, st.lvl)!;
  if (!(wallet.cash() >= cost)) return false;
  wallet.add(-cost);
  st.lvl = (st.lvl + 1) as CardState['lvl'];
  return true;
}

/** every card of the collection found (level 1 or more) */
export const collectionDone = (s: HouseSave, col: string) => CARDS.every((c) => c.col !== col || held(s, c.id) > 0);
/** every card at level 5 */
export const masterwork = (s: HouseSave) => CARDS.every((c) => (s.cards[c.id]?.lvl ?? 0) === 5);
/** decor cards found */
export const decorFound = (s: HouseSave) => CARDS.filter((c) => c.fam === 'decor' && held(s, c.id) > 0).length;
