// HouseBook: the house the game holds (like Progress). PROJECT_OC_HOUSE.md section 16.1's API: the earning calls
// hooks.ts makes from what Progress emits, the at-home calls slice 3's screens will make, and the read-outs.
//
// What it never does: write cash except to SPEND it (card levels, rooms and levels, Mara's Counter) through the Wallet it
// is given (the profile's credits); the one cash credit of the whole house, the Orangewood refund, is in hooks.ts. No
// crate, draw or gem path adds cash, XP, active miles, Road Points, lived-in weeks or anything a car does. Nothing is
// sold here: allowed() is false for every paid feature in slice 1 (data.json `shipped`).
//
// Time is the injected clock (wall clock in the game), kept monotonic in a session: a clock moved back changes nothing
// already earned. (On the device a clock moved forward can at worst speed a free crate: section 10.1.)
import { dayKey, weekKey } from '../progress';
import { CARDS, D, cardDef, liveFromData, type Live } from './config';
import { addCopies, collectionDone, held, isOpen, levelUp as payLevel, masterwork, style as styleOf } from './cards';
import { advanceBench, driveCrate, earnCrate, maraTick, openCrate, refill, seal } from './crates';
import { buy as counterBuy, offers as counterOffers, type Offer } from './counter';
import { balance, earn as earnGems, legendaryCopiesOn, spend as spendGems } from './gems';
import { dueChromes, ensureCrews, finishBuilds, gatesFor, noteGoal, noteWeekly, seasonOf, seasonRoad, startBuild, tierReward, type Gates } from './house';
import { expectedValue, oddsSheet, oddsVersion, yourOdds, type OddsRow, type Worth, type YourOdds } from './odds';
import { allowed as policyAllowed, type Feature } from './policy';
import { randomSeed } from './rng';
import { loadGems, loadHouse, saveGems, saveHouse } from './save';
import type { AgeBand, CardId, CrateId, CrateSrc, Draw, GemSave, HeldCrate, HouseEvent, HouseSave, RoomId, StorageLike, VenueId, Wallet } from './types';

export interface HouseOpts {
  live?: Live;                       // which cards are in the pools (default: data.json's family flags and art state)
  seed?: number;                     // a new save's seed (default: random)
  hideCrates?: () => boolean;        // the "Hide gem crates" setting
  parentYes?: () => boolean;         // a parent's yes recorded on the device (teens' gem packs)
}
export interface Baseline { miles: number; points: number; rungs: Partial<Record<VenueId, number>>; heat4: boolean }

export class HouseBook {
  s: HouseSave;
  gems: GemSave;
  /** a save from a newer version: read, never written */
  readonly readonly: boolean;
  readonly live: Live;
  private listeners: ((e: HouseEvent) => void)[] = [];
  private store: StorageLike | null; private cashW: Wallet; private now: () => number;
  private age: () => AgeBand; private storefront: () => string | null; private hideCrates: () => boolean; private parentYes: () => boolean;
  private last = 0;                                  // the monotonic clock
  private lastRp: number | null = null;              // Road Points last seen (a new season starts from them)
  private milesSaved = 0; private waiting = false;
  private heatSpan = { from: 0, until: 0 }; private seasonSpan = { from: 0, until: 0, id: 0 };
  private batch: HouseEvent[] | null = null;

  constructor(store: StorageLike | null, cash: Wallet, now: () => number = Date.now, age: () => AgeBand = () => 'unknown', storefront: () => string | null = () => null, opts: HouseOpts = {}) {
    this.store = store; this.cashW = cash; this.now = now; this.age = age; this.storefront = storefront;
    this.hideCrates = opts.hideCrates ?? (() => false); this.parentYes = opts.parentYes ?? (() => false);
    this.live = opts.live ?? liveFromData;
    const t = this.t();
    const h = loadHouse(store, t, seasonOf(t), () => opts.seed ?? randomSeed()), g = loadGems(store);
    this.s = h.s; this.gems = g.s; this.readonly = h.readonly || g.readonly;
    this.milesSaved = this.s.drive.milesSeen;
  }

  // ------------------------------------------------------------------ events and saving
  on(fn: (e: HouseEvent) => void) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  private emit(e: HouseEvent) { this.batch?.push(e); for (const f of this.listeners) { try { f(e); } catch { /* a listener must not stop the game */ } } }
  save() { if (this.readonly) return; this.milesSaved = this.s.drive.milesSeen; saveHouse(this.store, this.s); saveGems(this.store, this.gems); }
  private t() { const n = this.now(); if (n > this.last) this.last = n; return this.last; }
  /** the first attach has run (the baseline): before it nothing is earned, so past miles can never earn a crate */
  get started() { return this.s.migrated.welcome; }
  get hasKey() { return this.s.keyAt != null; }
  private get active() { return !this.readonly && this.started && this.hasKey; }

  // ------------------------------------------------------------------ the first attach (migration, section 13.3)
  /** the player's progress so far, once: miles seen (past miles earn no crates), the Season Road's start, the passport
   *  rungs and Heat 4 reached (gate inputs; their gems and crates are not paid again), the key at 5 active miles, and one
   *  Legend Crate for 100 or more lifetime active miles. Returns the events it made. */
  baseline(b: Baseline): HouseEvent[] {
    if (this.readonly || this.started) return [];
    return this.collect(() => {
      const t = this.t();
      this.s.drive.milesSeen = Math.max(0, b.miles); this.s.drive.pending = 0;
      this.s.season = { id: seasonOf(t), rpAtStart: Math.max(0, b.points), tier: 0 }; this.lastRp = b.points;
      for (const v of ['lot57', 'stoppage'] as const) this.s.rungs[v] = Math.max(0, Math.min(3, Math.floor(b.rungs[v] ?? 0))) as 0 | 1 | 2 | 3;
      this.s.heat4 = this.s.heat4 || b.heat4;
      this.s.migrated.welcome = true;
      if (b.miles >= D.key.miles) this.giveKey(t);
      if (this.hasKey && b.miles >= D.migration.welcomeMiles) {
        const h = seal(this.s, D.migration.welcomeCrate, 'welcome', t, this.live);
        this.s.mailbox.push(h); this.emit({ type: 'crate', uid: h.uid, crate: h.crate, src: 'welcome', where: 'mailbox' });
        this.readyEvents(refill(this.s, t));
      }
      this.save();
    });
  }
  private giveKey(t: number) {
    if (this.s.keyAt != null) return;
    this.s.keyAt = t;
    this.s.maraBox = { held: 1, anchor: t };
    this.emit({ type: 'key', at: t });
    this.gemsIn(D.freeGems.housewarming, 'housewarming');
    this.save();
  }
  /** a plaque (earn-only): 'first-tenant' comes from hooks.ts with the Orangewood refund */
  addPlaque(id: string) {
    if (this.readonly || !D.plaques.includes(id) || this.s.plaques.includes(id)) return false;
    this.s.plaques.push(id); this.emit({ type: 'plaque', id }); this.save(); return true;
  }

  // ------------------------------------------------------------------ earning (hooks.ts)
  /** after every Progress tick: total ACTIVE miles (progress.ts counts them, Auto-drive never, paid cars at the earnings
   *  cap). The key at 5; then one drive crate per 15, while there is room. */
  syncMiles(totalActiveMiles: number) {
    if (this.readonly || !this.started || !(totalActiveMiles >= 0)) return;
    const d = this.s.drive;
    if (totalActiveMiles <= d.milesSeen) { if (totalActiveMiles < d.milesSeen) { d.milesSeen = totalActiveMiles; this.save(); } return; }
    const delta = totalActiveMiles - d.milesSeen;
    d.milesSeen = totalActiveMiles;
    if (!this.hasKey) { if (totalActiveMiles >= D.key.miles) this.giveKey(this.t()); else if (d.milesSeen - this.milesSaved >= 1) this.save(); return; }
    d.pending += delta;
    if (this.flushDrive(this.t()) > 0 || d.milesSeen - this.milesSaved >= 1) this.save();
  }
  /** the drive cycle: a crate per 15 miles banked; when slots and porch are full it waits (nothing sealed, nothing lost
   *  but the miles past one crate's worth, which still paid their cash and Road Points) */
  private flushDrive(t: number): number {
    const d = this.s.drive, per = D.milesPerDriveCrate;
    let n = 0;
    while (d.pending >= per) {
      const got = earnCrate(this.s, driveCrate(d.idx), 'drive', t, this.live, true);
      if (!got) {
        d.pending = per;
        if (!this.waiting) { this.waiting = true; this.emit({ type: 'benchFull', text: 'Bench full: your next crate waits for room' }); }
        break;
      }
      this.waiting = false; d.idx++; d.pending -= per; n++;
      this.emit({ type: 'crate', uid: got.held.uid, crate: got.held.crate, src: 'drive', where: got.where });
    }
    return n;
  }
  /** a daily goal done (Progress 'goal'): counts toward a lived-in week; the venue goal brings a Boulevard Crate */
  goal(kind: 'miles' | 'fast' | 'venue') {
    if (!this.active) return;
    const t = this.t();
    this.rollWeeks(t);
    if (noteGoal(this.s, t)) this.emit({ type: 'lived', week: weekKey(t), by: 'goals' });
    if (kind === 'venue') this.crateIn('boulevard', 'venue', t);
    this.save();
  }
  /** all three daily goals done (Progress 'allthree'): 5 gems */
  allThree() { if (!this.active) return; this.gemsIn(D.freeGems.allThree, 'allThree'); this.save(); }
  /** the weekly challenge done (Progress 'weekly'): 30 gems, a Weekly Crate and a lived-in week */
  weekly() {
    if (!this.active) return;
    const t = this.t();
    this.rollWeeks(t);
    if (noteWeekly(this.s, t)) this.emit({ type: 'lived', week: weekKey(t), by: 'weekly' });
    this.gemsIn(D.freeGems.weekly, 'weekly');
    this.crateIn('weekly', 'weekly', t);
    this.save();
  }
  /** a passport rung (Progress 'stamp' first visit, 'ladder'): 20 / 40 / 80 gems and a Boulevard Crate, once each */
  rung(venue: VenueId, rung: 1 | 2 | 3) {
    if (this.readonly || !this.started || (venue !== 'lot57' && venue !== 'stoppage')) return;
    const before = this.s.rungs[venue];
    if (!(rung > before) || rung > 3) return;
    this.s.rungs[venue] = rung;
    if (this.hasKey) {
      const t = this.t();
      for (let k = before + 1; k <= rung; k++) { this.gemsIn(D.freeGems.rung[k - 1], 'rung', `${venue}:${k}`); this.crateIn('boulevard', 'rung', t); }
    }
    this.save();
  }
  /** a Pursuit step (Progress 'chase'): one Heat Crate a day for a run at Heat 4 or more. Game.ts never calls
   *  progress.chase for Auto-drive, the attract drive or an ad-continued run, so those earn nothing. */
  chase(heat: number) {
    if (!(heat >= D.heatCrate.minHeat) || this.readonly || !this.started) return;
    const t = this.t();
    if (!this.s.heat4) { this.s.heat4 = true; if (!this.hasKey) { this.save(); return; } }
    if (!this.hasKey) return;
    if (t >= this.heatSpan.from && t < this.heatSpan.until) return;          // today's is earned already (cheap path, every step)
    const day = dayKey(t);
    const d0 = new Date(t), from = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime(), until = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1).getTime();
    if (this.s.heatDay !== day) { this.s.heatDay = day; this.crateIn('heat', 'heat', t); this.save(); }
    this.heatSpan = { from, until };
  }
  /** Road Points (progress.ts s.points): the Season Road, 30 tiers of 25 earned this season */
  roadPoints(total: number) {
    if (!this.active || !(total >= 0)) return;
    const t = this.t();
    if (t >= this.seasonSpan.from && t < this.seasonSpan.until && this.seasonSpan.id === this.s.season.id) {
      const tier = Math.min(D.season.tiers, Math.floor((total - this.s.season.rpAtStart) / D.season.rpPerTier));
      if (tier <= this.s.season.tier) { this.lastRp = total; return; }
    }
    const r = seasonRoad(this.s, total, t, this.lastRp ?? total);
    this.lastRp = total;
    const id = this.s.season.id, ep = new Date(D.season.epoch + 'T00:00:00');
    this.seasonSpan = { id, from: new Date(ep.getFullYear(), ep.getMonth(), ep.getDate() + id * D.season.days).getTime(), until: new Date(ep.getFullYear(), ep.getMonth(), ep.getDate() + (id + 1) * D.season.days).getTime() };
    for (const k of r.tiers) {
      const rw = tierReward(k);
      if (rw.gems) this.gemsIn(rw.gems, 'season', `${id}:${k}`);
      if (rw.crate) this.crateIn(rw.crate, 'season', t);
      this.emit({ type: 'season', id, tier: k });
    }
    if (r.rolled || r.tiers.length) this.save();
  }

  // ------------------------------------------------------------------ at home (slice 3's screens)
  /** coming home: Mara's Box (opened at once), finished builds, the bench, the porch and mailbox moving up, the drive
   *  crate that waited for room, lived-in Chrome Crates due. Returns everything that happened. */
  checkin(): HouseEvent[] {
    if (!this.active) return [];
    return this.collect(() => {
      const t = this.t();
      this.rollWeeks(t);
      const n = maraTick(this.s, t);
      if (n > 0) {
        const draws: Draw[] = [];
        for (let i = 0; i < n; i++) { const h = seal(this.s, 'mara', 'mara', t, this.live); draws.push(...this.applyOpen(h, t)); }
        this.s.maraBox.held = 0;
        this.emit({ type: 'maraBox', draws });
      }
      for (const j of finishBuilds(this.s, t)) {
        if (j.kind === 'hl') {
          this.emit({ type: 'level', hl: this.s.hl });
          this.gemsIn(D.freeGems.houseLevel, 'houseLevel', String(this.s.hl));
          if (this.s.hl === 10) this.plaqueIn('landmark');
        } else this.emit({ type: 'room', room: j.room, tier: j.tier });
      }
      ensureCrews(this.s);
      this.readyEvents(advanceBench(this.s, t));
      this.readyEvents(refill(this.s, t));
      this.flushDrive(t);
      this.save();
    });
  }
  /** open a ready crate (or a bought one, which waits sealed until you tap Open): its sealed draws */
  open(uid: number): Draw[] | null {
    if (!this.active) return null;
    const t = this.t();
    this.readyEvents(advanceBench(this.s, t));
    const h = this.s.slots.find((c) => c.uid === uid && c.state === 'ready') ?? this.s.bought.find((c) => c.uid === uid);
    if (!h) return null;
    const draws = this.applyOpen(h, t);
    this.emit({ type: 'opened', uid, crate: h.crate, draws });
    this.readyEvents(refill(this.s, t));
    this.flushDrive(t);
    this.save();
    return draws;
  }
  private applyOpen(h: HeldCrate, t: number): Draw[] {
    const r = openCrate(this.s, h, t);
    for (const id of r.found) this.foundCard(id);
    return r.draws;
  }
  /** pay a card's next level with cash (the copies must allow it) */
  levelUp(card: CardId): boolean {
    if (!this.active || !payLevel(this.s, card, this.cashW)) return false;
    this.emit({ type: 'card', card, lvl: this.s.cards[card].lvl, found: false });
    if (masterwork(this.s)) this.plaqueIn('masterwork');
    this.save(); return true;
  }
  counterOffers(): Offer[] { return counterOffers(this.s, this.t(), this.live); }
  /** buy one of Mara's Counter's offers, with cash (each once) */
  buyOffer(id: string): boolean {
    if (!this.active) return false;
    const r = counterBuy(this.s, id, this.cashW, this.t(), this.live);
    if (!r) return false;
    if (r.found) this.foundCard(r.card);
    this.save(); return true;
  }
  /** the Workbench (HL3): Spare Parts buy one chosen copy of a found card at its gem price, in Parts */
  workbench(card: CardId): boolean {
    if (!this.active || this.s.hl < 3) return false;
    const c = cardDef(card);
    if (!c || held(this.s, card) === 0 || !isOpen(this.s, c)) return false;
    const price = D.directGems[c.r];
    if (this.s.parts < price) return false;
    this.s.parts -= price;
    addCopies(this.s, card, 1, this.t());
    this.save(); return true;
  }
  /** a chosen copy of a found card for gems (earned gems first; one Legendary a day) */
  chooseCopy(card: CardId): boolean {
    if (!this.active || !this.allowed('spendEarned')) return false;
    const c = cardDef(card), t = this.t();
    if (!c || held(this.s, card) === 0 || !isOpen(this.s, c)) return false;
    if (c.r === 'L' && legendaryCopiesOn(this.gems, dayKey(t), dayKey, (ref) => cardDef(ref)?.r === 'L') >= D.gems.legendDirectPerDay) return false;
    if (!spendGems(this.gems, D.directGems[c.r], 'copy', t, { bought: this.allowed('spendBought'), ref: card })) return false;
    addCopies(this.s, card, 1, t);
    this.emit({ type: 'gems', delta: -D.directGems[c.r], src: 'copy', balance: this.gemBalance() });
    this.save(); return true;
  }
  /** start a house level or a room's next tier (a free crew, every gate met, the cash paid now) */
  build(job: { kind: 'hl' } | { kind: 'room'; room: RoomId }): boolean {
    if (!this.active) return false;
    const r = startBuild(this.s, job, this.cashW, this.t());
    if (!r) return false;
    this.emit({ type: 'build', job: r.job, until: r.until });
    this.save(); return true;
  }
  /** "I've read the odds" for a crate's current odds version */
  ackOdds(crate: CrateId) { if (this.readonly) return; this.s.seenOdds[crate] = oddsVersion(crate, this.live); this.save(); }

  // ------------------------------------------------------------------ read-outs
  gates(n: number): Gates { return gatesFor(this.s, n, this.cashW.cash()); }
  style(): number { return styleOf(this.s); }
  oddsSheet(crate: CrateId): OddsRow[] { return oddsSheet(crate, this.live); }
  yourOdds(crate: CrateId): YourOdds { return yourOdds(crate, this.s, this.live); }
  worth(crate: CrateId): Worth { return expectedValue(crate); }
  oddsVersion(crate: CrateId) { return oddsVersion(crate, this.live); }
  /** Mara's Boxes waiting now (read only: the anchor moves only when you come home) */
  maraHeld(): number {
    const m = this.s.maraBox, every = D.maraBox.everyMin * 60000;
    return this.hasKey ? Math.min(D.maraBox.max, m.held + Math.max(0, Math.floor((this.t() - m.anchor) / every))) : 0;
  }
  gemBalance() { return balance(this.gems, this.allowed('spendBought')); }
  /** the policy table's answer (age, storefront, "Hide gem crates") AND what has shipped: every paid feature is false in
   *  slice 1. A gem crate also needs every card of its pool live (R12). */
  allowed(feature: Feature): boolean {
    if (!policyAllowed(feature, { age: this.age(), storefront: this.storefront(), hideCrates: this.hideCrates(), parentYes: this.parentYes() })) return false;
    switch (feature) {
      case 'gemPacks': return D.shipped.gemPacks;
      case 'gemCrates': return D.shipped.gemCrates && CARDS.every((c) => this.live(c));
      case 'paidTime': return D.shipped.paidTime;
      case 'spendBought': return D.shipped.boughtGems;
      default: return true;
    }
  }

  // ------------------------------------------------------------------ inside
  private collect(fn: () => void): HouseEvent[] {
    const outer = this.batch, mine: HouseEvent[] = [];
    this.batch = mine;
    try { fn(); } finally { this.batch = outer; if (outer) outer.push(...mine); }
    return mine;
  }
  private rollWeeks(t: number) { const n = dueChromes(this.s, t).length; for (let i = 0; i < n; i++) this.crateIn('chrome', 'livedin', t); }
  private crateIn(crate: CrateId, src: CrateSrc, t: number) {
    const got = earnCrate(this.s, crate, src, t, this.live)!;        // never null: only drive crates wait
    this.emit({ type: 'crate', uid: got.held.uid, crate, src, where: got.where });
  }
  private readyEvents(list: HeldCrate[]) { for (const h of list) this.emit({ type: 'ready', uid: h.uid, crate: h.crate }); }
  private gemsIn(n: number, src: string, ref?: string) {
    if (earnGems(this.gems, n, src, this.t(), ref)) this.emit({ type: 'gems', delta: n, src, balance: this.gemBalance() });
  }
  private plaqueIn(id: string) { if (!this.s.plaques.includes(id)) { this.s.plaques.push(id); this.emit({ type: 'plaque', id }); } }
  private foundCard(id: CardId) {
    const c = cardDef(id);
    if (!c) return;
    this.emit({ type: 'card', card: id, lvl: this.s.cards[id]?.lvl ?? 1, found: true });
    if (!this.s.collections.includes(c.col) && collectionDone(this.s, c.col)) {
      this.s.collections.push(c.col);
      this.emit({ type: 'collection', col: c.col });
      this.gemsIn(D.freeGems.collectionFound, 'collection', c.col);
    }
  }
}

