// What one run has found, from the moment a gem is taken to the wallet's receipt (owner-refs/briefs/pursuit-drops-2026-12-21.md
// section 3). Nothing here decides how many gems a day pays: that is the wallet's rule (src/ultra/rules.ts FOUND), asked once
// when a line is laid (to show gold or silver) and again when the run is written.
//
//   begin(open)   a run starts. `open`: this run may find gems at all (Pursuit; never Free Drive or Cops and Robbers)
//   take(gem)     one taken on the road: a gem, or (false) a silver one, which pays in-game cash
//   settle()      the run ends, or stops being the player's own (a bust that an ad may continue, a page going away): what is
//                 in hand is written once, under an id of its own, and the hand is empty
//   ride(n, m)    a ride of the loop track ends with n gems and m silver ones: written at once, the same way
//   rideOn()      a ride begins
//   holdRide(n)   the page may go away in the middle of a ride
//   flush()       the page opens: claims an earlier page could not get an answer to are asked again, under their own ids
//
// A claim stays in the box (localStorage, each under a key of its own, so two tabs closing at the same moment never write over
// each other's) until the wallet answers, so closing the page loses nothing; the wallet knows a claim by its id, so asking twice
// pays once. Gems the wallet has no room for (another tab used up the day) turn into the silver ones'
// cash when the answer comes, once: only the page that takes the claim out of the box pays it (one page at a time: the
// browser's lock). No DOM and no imports but types
// and the table: tests/pursuit-gems.mjs runs this file under node.
import type { FindClaim } from '../../ultra/events';
import type { FindsLeft } from '../../ultra/bridge';
import { DROPS } from './drops-table';

export type Send = (claim: FindClaim, done: (paid: number | null) => void) => void;
export type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
export const BOX_KEY = 'tsu.finds.';         // and the claim's id
const BOX_MAX = 24;
// A ride is one claim, whole: the day has one, and the server's row for it has one number. So what a page puts by in the middle of a
// ride is its own for as long as that page lives (it holds the browser's lock for it, and a page that is gone holds none); another
// page writes it only then. In a browser without locks: once it has lain there this long (ms)
const LEFT = 10 * 60_000, HELD = '.held';
const locksOf = () => (typeof navigator !== 'undefined' ? navigator.locks : undefined);

export class Finds {
  open = false;                            // this run may find gems
  gems = 0;                                // in hand, not written yet
  silver = 0;
  run = { gems: 0, cash: 0 };              // the whole run's, for the end card (gems the wallet turned down become cash); a new one each run: a late answer belongs to the old
  private id = '';
  private part = 0;

  constructor(private box: Box | null, private send: Send, private left: () => FindsLeft, private pay: (cash: number) => void,
    private uuid: () => string = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)) {}

  begin(open: boolean) {
    this.settle();
    this.open = open; this.id = this.uuid(); this.part = 0;
    this.run = { gems: 0, cash: 0 };
  }
  /** a run an ad continued finds nothing more (what it held is written first) */
  close() { this.settle(); this.open = false; }

  /** how many of the next line are gems; the rest are silver */
  roadLeft() { return this.open ? Math.max(0, this.left().road - this.gems) : 0; }
  /** the gems a ride of the loop track pays today: a full ride's, or none */
  rideLeft() { return this.open ? this.left().ride : 0; }

  take(gem: boolean) {
    if (!this.open) return;
    if (gem) { this.gems++; this.run.gems++; } else { this.silver++; this.run.cash += DROPS.gems.cash; }
  }
  settle() {
    const { gems, silver } = this;
    this.gems = this.silver = 0;
    if (silver) this.pay(silver * DROPS.gems.cash);
    if (gems) this.claim('road', gems);
  }
  rideOn() {
    this.letGo?.(); this.letGo = null;
    const L = this.open ? locksOf() : undefined; if (!L) return;
    const over = new Promise<void>((done) => { this.letGo = done; });
    void L.request('tsu-' + this.heldId, () => over).catch(() => { /* no lock here: LEFT */ });
  }
  private letGo: (() => void) | null = null;
  ride(gems: number, silver = 0) {
    this.letGo?.(); this.letGo = null;
    if (!this.open) return;
    // (what holdRide put by is replaced by the whole; if another page has written it meanwhile, only the rest is still to come)
    if (this.held) {
      const k = BOX_KEY + this.heldId;
      if (this.box?.getItem(k)) this.box.removeItem(k); else { this.run.gems += this.held; gems = Math.max(0, gems - this.held); }
      this.held = 0;
    }
    this.run.gems += gems; this.run.cash += silver * DROPS.gems.cash;
    if (silver) this.pay(silver * DROPS.gems.cash);
    if (gems) this.claim('ride', gems);
  }
  // the page may go away in the middle of a ride: what it has so far waits in the box under one id, for the next page to write.
  // A page that comes back after all takes it out again as the ride ends
  private held = 0;
  private get heldId() { return `found.ride.${this.id}${HELD}`; }
  holdRide(gems: number) {
    if (!this.open || gems <= 0) return;
    this.held = gems;
    this.put({ id: this.heldId, from: 'ride', gems, wallet: this.left().wallet });
  }
  flush() {
    const L = locksOf();
    for (const { at, ...c } of this.read()) {
      if (!c.id.endsWith(HELD)) this.ask(c);
      else if (L) void L.request('tsu-' + c.id, { ifAvailable: true }, (mine) => { if (mine && this.box?.getItem(BOX_KEY + c.id)) this.ask(c); }).catch(() => { /* the next page */ });
      else if (Date.now() - (at || 0) > LEFT) this.ask(c);
    }
  }

  private claim(from: FindClaim['from'], gems: number) {
    const c: FindClaim = { id: `found.${from}.${this.id}.${++this.part}`, from, gems, wallet: this.left().wallet };
    this.put(c);
    this.ask(c, this.run);
  }
  private put(c: FindClaim) {
    try { this.box?.setItem(BOX_KEY + c.id, JSON.stringify({ ...c, at: Date.now() })); } catch { /* full or private: the claim is still asked now */ }
    for (const old of this.read().slice(0, -BOX_MAX)) this.box?.removeItem(BOX_KEY + old.id);
  }
  private ask(c: FindClaim, run?: Finds['run']) {
    this.send(c, (paid) => {
      if (paid === null) return;                          // not now (a wallet still loading, storage full, another account): it waits in the box
      const over = Math.max(0, c.gems - paid), key = BOX_KEY + c.id;
      const had = () => {
        if (!this.box?.getItem(key)) return;              // another page has had this answer
        this.box.removeItem(key);
        if (!over) return;
        this.pay(over * DROPS.gems.cash);
        if (run) { run.gems = Math.max(0, run.gems - over); run.cash += over * DROPS.gems.cash; }
      };
      // (nothing to pay in cash: whoever takes it out, no harm. Else looking and taking are one step, whatever the other tabs do)
      const locks = over ? locksOf() : undefined;
      if (locks) void locks.request('tsu-finds', had); else had();
    });
  }
  /** what waits in the box, the oldest first */
  private read(): (FindClaim & { at: number })[] {
    const all: (FindClaim & { at: number })[] = [], B = this.box;
    try {
      for (let i = 0; B && i < B.length; i++) {
        const k = B.key(i); if (!k?.startsWith(BOX_KEY)) continue;
        try {
          const c = JSON.parse(B.getItem(k) ?? 'null') as FindClaim & { at: number };
          if (c && BOX_KEY + c.id === k && (c.from === 'road' || c.from === 'ride') && Number.isSafeInteger(c.gems) && c.gems > 0 && typeof c.wallet === 'string') all.push(c);
        } catch { /* not one of ours */ }
      }
    } catch { /* no storage here */ }
    return all.sort((a, b) => (a.at || 0) - (b.at || 0)).map(({ id, from, gems, wallet, at }) => ({ id, from, gems, wallet, at }));
  }
}
