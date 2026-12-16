// The preview page's house (not the game's): an in-memory HouseAdapter with four players, so every screen can be seen
// and tested before the economy core is wired in. It follows the core's rules closely enough to look right (a crate
// unlocks only in a slot, the bench works oldest first, the porch then the mailbox refill the slots, the mailbox only
// fills once the slots and the porch are full, a card at its maximum leaves the pool, roll-down then Spare Parts),
// but it is NOT the core: odds versions, pity and the Counter's choice of cards are stand-ins.
//
//   new        house level 1: two slots, a Road Crate unlocking, one Mara's Box waiting, no cards yet, the slice 3
//              pool (decor and posters live)
//   mid        house level 5: four slots full (one ready, one unlocking, two sealed), the porch full, three crates in
//              the mailbox (so the drive cycle waits), 46 cards found, Tyre Shop complete, Diamond Nights at 9 of 10
//   legendary  the mid player with a Legend Crate ready; the preview opens it at once (7 cards and a Legendary)
//   empty      the mid player after a few opens: slots full, one crate on the porch, nothing in the mailbox
import type { CardState, CounterOfferView, CrateKind, CrateSource, Draw, HeldCrateView, HouseAdapter, HouseView, Rarity } from '../types';
import { RARITIES } from '../types';
import { CARD, CARDS, COLLECTIONS, D, FREE_CRATES, PORCH, crateInfo, maxCopies, levelAllowed, progressOf, type Card } from '../catalog';

export type FixtureId = 'new' | 'mid' | 'legendary' | 'empty';
export const FIXTURES: readonly FixtureId[] = ['new', 'mid', 'legendary', 'empty'];
export const FIXTURE_NAME: Record<FixtureId, string> = {
  new: 'A new player', mid: 'A mid player (full slots and porch, mail waiting)', legendary: 'A Legendary opening', empty: 'An empty mailbox',
};

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** the preview's clock: Wednesday 16 December 2026, 7:05 PM local */
export const NOW = new Date(2026, 11, 16, 19, 5).getTime();

/** FNV-1a, for the stand-in odds versions and the seeded picks */
function hash(...parts: string[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SLICE3_LIVE = CARDS.filter((c) => c.fam === 'decor' || c.fam === 'poster').map((c) => c.id);
const ALL_LIVE = CARDS.map((c) => c.id);

interface Held extends HeldCrateView { contents: Draw[] }
interface State {
  hl: number; cash: number;
  slots: Held[]; porch: Held[]; mailbox: Held[];
  mara: { held: number; nextAt: number | null };
  cards: Record<string, CardState>;
  collections: string[];
  bought: string[];
  pity: { E: number; L: number };
  live: string[];
  serial: number;
}

const slotsFor = (hl: number) => D.slotsAt.reduce((n, [at, k]) => (hl >= at ? k : n), 2);
const inPool = (k: CrateKind, c: Card) => D.crates[k].pool === 'all' || D.boulevardFamilies.includes(c.fam);
const weekKey = (t: number) => { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d.getTime()); };
const iso = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** a crate's odds version: the data's version and a hash of its draw table and the live pool (like odds.ts) */
export function versionOf(k: CrateKind, live: readonly string[]): string {
  const c = D.crates[k];
  const ids = RARITIES.map((r) => live.filter((id) => CARD[id] && CARD[id].r === r && inPool(k, CARD[id])).join(',')).join('|');
  return `${D.odds.version}.${hash(JSON.stringify(c.draws), c.newLegend ? 'new' : '', ids).toString(36)}`;
}

export class FixtureAdapter implements HouseAdapter {
  private s: State;
  private subs = new Set<() => void>();
  private rand: () => number;
  constructor(readonly id: FixtureId) {
    this.rand = rng(hash('fixture', id));
    this.s = build(id, this);
  }

  // ------------------------------------------------------------------ the adapter
  view(): HouseView {
    const s = this.s, n = slotsFor(s.hl);
    const pending: Record<string, number> = {};
    for (const h of [...s.slots, ...s.porch, ...s.mailbox]) for (const d of h.contents) if ('card' in d) pending[d.card] = (pending[d.card] ?? 0) + 1;
    const strip = ({ contents: _c, ...h }: Held): HeldCrateView => h;
    const version = Object.fromEntries(FREE_CRATES.map((k) => [k, versionOf(k, s.live)])) as Record<CrateKind, string>;
    return {
      now: NOW, cash: s.cash, hl: s.hl, slots: n,
      crates: { slots: s.slots.map(strip), porch: s.porch.map(strip), mailbox: s.mailbox.map(strip) },
      driveWaiting: s.slots.length >= n && s.porch.length >= PORCH,
      maraBox: { held: s.mara.held, max: D.maraBox.max, nextAt: s.mara.nextAt },
      cards: Object.fromEntries(Object.entries(s.cards).map(([k, v]) => [k, { ...v }])),
      pending, collections: [...s.collections], counter: this.offers(), pity: { ...s.pity }, live: [...s.live],
      odds: { version, date: D.odds.date },
    };
  }
  subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  open(uid: number): Draw[] | null {
    const s = this.s, h = s.slots.find((c) => c.uid === uid && c.state === 'ready');
    if (!h) return null;
    s.slots.splice(s.slots.indexOf(h), 1);
    for (const d of h.contents) if ('card' in d) this.add(d.card, 1);
    if (info(h.crate).draws >= D.pity.minDraws) {
      const r = h.contents.map((d) => ('card' in d ? CARD[d.card].r : d.parts));
      s.pity.E = r.some((x) => x === 'E' || x === 'L') ? 0 : s.pity.E + 1;
      s.pity.L = r.includes('L') ? 0 : s.pity.L + 1;
    }
    this.refill();
    this.emit();
    return h.contents.map((d) => ({ ...d }));
  }
  openMaraBox(): Draw[] | null {
    const s = this.s;
    if (s.mara.held <= 0) return null;
    if (s.mara.held >= D.maraBox.max) s.mara.nextAt = NOW + D.maraBox.everyMin * MIN;
    s.mara.held--;
    const draws = this.seal('mara');
    for (const d of draws) if ('card' in d) this.add(d.card, 1);
    this.emit();
    return draws;
  }
  levelUp(card: string): boolean {
    const c = CARD[card], st = this.s.cards[card];
    const p = c && progressOf(c, st);
    if (!p || !p.next || !p.next.ready || this.s.cash < p.next.cash) return false;
    this.s.cash -= p.next.cash;
    st.lvl = (st.lvl + 1) as CardState['lvl'];
    this.emit();
    return true;
  }
  buyOffer(id: string): boolean {
    const o = this.offers().find((x) => x.id === id);
    if (!o || o.bought || this.s.cash < o.cash) return false;
    const room = maxCopies(CARD[o.card].r) - (this.s.cards[o.card]?.copies ?? 0) - this.pendingOf(o.card);
    if (room <= 0) return false;
    this.s.cash -= o.cash;
    this.add(o.card, Math.min(room, o.copies));
    this.s.bought.push(id);
    this.emit();
    return true;
  }

  // ------------------------------------------------------------------ the fixture's own rules
  private emit() { for (const f of [...this.subs]) f(); }
  private pendingOf(id: string) {
    let n = 0;
    for (const h of [...this.s.slots, ...this.s.porch, ...this.s.mailbox]) for (const d of h.contents) if ('card' in d && d.card === id) n++;
    return n;
  }
  add(id: string, n: number) {
    const c = CARD[id], st = this.s.cards[id] ?? (this.s.cards[id] = { copies: 0, lvl: 0 });
    st.copies = Math.min(maxCopies(c.r), st.copies + n);
    if (st.lvl === 0) st.lvl = 1;
    const col = c.col;
    if (!this.s.collections.includes(col) && CARDS.filter((x) => x.col === col).every((x) => (this.s.cards[x.id]?.lvl ?? 0) > 0)) this.s.collections.push(col);
  }
  /** the bench: when no slot crate is unlocking, the oldest sealed one starts */
  bench() {
    const s = this.s;
    if (s.slots.some((c) => c.state === 'unlocking')) return;
    const next = s.slots.filter((c) => c.state === 'sealed').sort((a, b) => a.earnedAt - b.earnedAt)[0];
    if (next) { next.state = 'unlocking'; next.until = NOW + info(next.crate).mins * MIN; }
  }
  /** room in the slots: the porch first, then the mailbox; then the mailbox into the porch */
  refill() {
    const s = this.s, n = slotsFor(s.hl);
    while (s.slots.length < n && (s.porch.length || s.mailbox.length)) s.slots.push((s.porch.length ? s.porch.shift() : s.mailbox.shift())!);
    while (s.porch.length < PORCH && s.mailbox.length) s.porch.push(s.mailbox.shift()!);
    this.bench();
  }
  /** a crate's draws, sealed now from the open pool (held and sealed copies under the maximum), with roll-down and
   *  Spare Parts; the Legend Crate's last draw is a Legendary you lack first */
  seal(k: CrateKind): Draw[] {
    const s = this.s, c = D.crates[k], out: Draw[] = [];
    const taken: Record<string, number> = {};
    const open = (r: Rarity) => s.live.map((id) => CARD[id]).filter((x) => x && x.r === r && inPool(k, x)
      && (s.cards[x.id]?.copies ?? 0) + this.pendingOf(x.id) + (taken[x.id] ?? 0) < maxCopies(r));
    c.draws.forEach(([n, odds], row) => {
      for (let i = 0; i < n; i++) {
        let u = this.rand() * 100, r: Rarity = 'C';
        for (const x of RARITIES) { if (u < odds[x]) { r = x; break; } u -= odds[x]; r = x; }
        const lastLegend = c.newLegend && row === c.draws.length - 1;
        let card: Card | undefined;
        for (let j = RARITIES.indexOf(r); j >= 0 && !card; j--) {
          let list = open(RARITIES[j]);
          if (lastLegend && j === 3) { const lack = list.filter((x) => !(s.cards[x.id]?.lvl)); if (lack.length) list = lack; }
          if (list.length) card = list[Math.floor(this.rand() * list.length)];
        }
        if (card) { out.push({ card: card.id }); taken[card.id] = (taken[card.id] ?? 0) + 1; }
        else out.push({ parts: r });
      }
    });
    return out;
  }
  held(k: CrateKind, src: CrateSource, earnedAt: number, state: HeldCrateView['state'] = 'sealed', until = 0, contents?: Draw[], oddsVersion?: string): Held {
    const s = this.s;
    const h: Held = { uid: ++s.serial, crate: k, src, earnedAt, state, until, oddsVersion: oddsVersion ?? versionOf(k, s.live), contents: [] };
    h.contents = contents ?? this.seal(k);
    return h;
  }
  /** Mara's Counter: one card per rarity from the live pool, the same for everyone that day (or week) */
  offers(): CounterOfferView[] {
    const s = this.s, out: CounterOfferView[] = [];
    for (const r of RARITIES) {
      const o = (D as unknown as { counter: Record<Rarity, { copies: number; cash: number; weekly?: boolean }> }).counter[r];
      const list = s.live.map((id) => CARD[id]).filter((c) => c && c.r === r);
      if (!list.length) continue;
      const id = o.weekly ? `${r}:w${weekKey(NOW)}` : `${r}:${iso(NOW)}`;
      const card = list[hash('counter', id, this.id === 'new' ? 'n' : 'm') % list.length];
      out.push({ id, slot: r, card: card.id, copies: o.copies, cash: o.cash, period: o.weekly ? 'week' : 'day', bought: s.bought.includes(id) });
    }
    return out;
  }
  /** the fixtures' own set-up (the preview's "what if") */
  state() { return this.s; }
}

const info = (k: CrateKind) => crateInfo(k);

// ------------------------------------------------------------------ the four players
function build(id: FixtureId, a: FixtureAdapter): State {
  const blank: State = { hl: 1, cash: 0, slots: [], porch: [], mailbox: [], mara: { held: 0, nextAt: null }, cards: {}, collections: [], bought: [], pity: { E: 0, L: 0 }, live: ALL_LIVE, serial: 0 };
  // the adapter's helpers need the state in place while it is built
  (a as unknown as { s: State }).s = blank;
  const s = blank;
  if (id === 'new') {
    s.hl = 1; s.cash = 1240; s.live = SLICE3_LIVE;
    s.mara = { held: 1, nextAt: NOW + 3 * HOUR + 12 * MIN };
    s.slots.push(a.held('road', 'drive', NOW - 19 * MIN, 'unlocking', NOW + 2 * HOUR + 41 * MIN));
    return s;
  }

  // the mid player: house level 5, 46 cards found over a few months
  s.hl = 5; s.cash = 4210; s.pity = { E: 4, L: 17 };
  s.mara = { held: 2, nextAt: NOW + 1 * HOUR + 50 * MIN };
  const found: Record<string, number> = { 'tyre-shop': 10, 'diamond-nights': 9, 'game-night': 7, 'coast-patrol': 6, 'freeway-signs': 5, 'orange-groves': 4, 'golden-hour': 3, 'night-drive': 2 };
  const pick = rng(hash('mid-cards'));
  for (const col of COLLECTIONS) {
    // the commons and rares first, as a real book fills; Diamond Nights lacks its Legendary
    const list = CARDS.filter((c) => c.col === col.id).sort((x, y) => RARITIES.indexOf(x.r) - RARITIES.indexOf(y.r));
    for (const c of list.slice(0, found[col.id])) {
      const span = { C: 14, R: 9, E: 4, L: 2 }[c.r], base = { C: 3, R: 2, E: 1, L: 1 }[c.r];
      const copies = Math.min(maxCopies(c.r), base + Math.floor(pick() * span) + (col.id === 'tyre-shop' ? span : 0));
      const allowed = levelAllowed(c.r, copies);
      // most levels are paid; about one card in three waits for its cash
      const lvl = Math.max(1, allowed - (pick() < 0.34 ? 1 : 0)) as CardState['lvl'];
      s.cards[c.id] = { copies, lvl };
    }
  }
  s.collections = ['tyre-shop'];
  // two cards the screens should show: a Common at its maximum (level 5), and a Common whose copies allow level 3
  // while its 60 cash waits
  s.cards['tyre-shop.hubcap-clock'] = { copies: maxCopies('C'), lvl: 5 };
  s.cards['tyre-shop.shop-rag-curtains'] = { copies: 7, lvl: 2 };
  s.bought = [`R:${iso(NOW)}`];

  if (id === 'legendary') {
    // a Legend Crate ready in the first slot: four Commons (one new, two copies of the same card), two Rares, a new
    // Epic, then the Legendary Diamond Nights lacks (which completes the collection)
    const draws: Draw[] = [
      { card: cardOf('game-night', 'C', 0) }, { card: cardOf('night-drive', 'C', 3) },
      { card: 'tyre-shop.shop-rag-curtains' }, { card: cardOf('coast-patrol', 'R', 0) },
      { card: 'tyre-shop.shop-rag-curtains' }, { card: cardOf('night-drive', 'E', 0) },
      { card: cardOf('freeway-signs', 'R', 0) }, { card: 'diamond-nights.yard-string-light-canopy' },
    ];
    s.slots.push(a.held('legend', 'drive', NOW - 2 * DAY, 'ready', NOW - 3 * HOUR, draws));
    s.slots.push(a.held('road', 'drive', NOW - 20 * HOUR, 'unlocking', NOW + 1 * HOUR + 18 * MIN));
    s.slots.push(a.held('chrome', 'season', NOW - 9 * HOUR));
    s.slots.push(a.held('road', 'drive', NOW - 4 * HOUR));
    s.porch.push(a.held('road', 'drive', NOW - 2 * HOUR));
    return s;
  }

  // four slots full: a Chrome Crate ready, a Road Crate unlocking, a Road and a Legend Crate sealed
  s.slots.push(a.held('chrome', 'drive', NOW - 2 * DAY - 3 * HOUR, 'ready', NOW - 5 * HOUR));
  s.slots.push(a.held('road', 'drive', NOW - 26 * HOUR, 'unlocking', NOW + 1 * HOUR + 18 * MIN));
  s.slots.push(a.held('road', 'drive', NOW - 21 * HOUR));
  s.slots.push(a.held('legend', 'drive', NOW - 14 * HOUR));
  if (id === 'empty') {
    s.porch.push(a.held('road', 'drive', NOW - 3 * HOUR));
    return s;
  }
  // mid: the porch full and three crates in the mailbox; the Weekly Crate was sealed before the last pool change
  s.porch.push(a.held('road', 'drive', NOW - 9 * HOUR));
  s.porch.push(a.held('boulevard', 'venue', NOW - 7 * HOUR));
  s.porch.push(a.held('road', 'drive', NOW - 3 * HOUR));
  s.mailbox.push(a.held('weekly', 'weekly', NOW - 3 * DAY, 'sealed', 0, undefined, versionOf('weekly', SLICE3_LIVE)));
  s.mailbox.push(a.held('heat', 'heat', NOW - 26 * HOUR));
  s.mailbox.push(a.held('boulevard', 'rung', NOW - 50 * MIN));
  return s;
}

/** the n-th card of a rarity in a collection */
const cardOf = (col: string, r: Rarity, n: number): string => CARDS.filter((x) => x.col === col && x.r === r)[n].id;
