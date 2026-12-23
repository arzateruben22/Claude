// What one run has found, from the moment a gem is taken to the wallet's receipt (owner-refs/briefs/pursuit-drops-2026-12-21.md
// section 3). Nothing here decides how many gems a day pays: that is the wallet's rule (src/ultra/rules.ts FOUND), asked once
// when a line is laid (to show gold or silver) and again when the run is written.
//
//   begin(open)   a run starts. `open`: this run may find gems at all (Pursuit; never Free Drive or Cops and Robbers)
//   take(gem)     one taken on the road: a gem, or (false) a silver one, which pays in-game cash
//   settle()      the run ends, or stops being the player's own (a bust that an ad may continue, a page going away): what is
//                 in hand is written once, under an id of its own, and the hand is empty
//   ride(n, m)    a ride of the loop track ends with n gems and m silver ones: written at once, the same way
//   holdRide(n)   the page may go away in the middle of a ride
//   flush()       the page opens: claims an earlier page could not get an answer to are asked again, under their own ids
//
// A claim stays in the box (localStorage) until the wallet answers, so closing the page loses nothing; the wallet knows a claim
// by its id, so asking twice pays once. Gems the wallet has no room for (another tab used up the day) turn into the silver ones'
// cash when the answer comes, once: only the page that takes the claim out of the box pays it. No DOM and no imports but types
// and the table: tests/pursuit-gems.mjs runs this file under node.
import type { FindClaim } from '../../ultra/events';
import type { FindsLeft } from '../../ultra/bridge';
import { DROPS } from './drops-table';

export type Send = (claim: FindClaim, done: (paid: number | null) => void) => void;
type Box = Pick<Storage, 'getItem' | 'setItem'>;
export const BOX_KEY = 'tsu.finds';
const BOX_MAX = 24;

export class Finds {
  open = false;                            // this run may find gems
  gems = 0;                                // in hand, not written yet
  silver = 0;
  readonly run = { gems: 0, cash: 0 };     // the whole run's, for the end card (gems the wallet turned down become cash)
  private id = '';
  private part = 0;

  constructor(private box: Box | null, private send: Send, private left: () => FindsLeft, private pay: (cash: number) => void,
    private uuid: () => string = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)) {}

  begin(open: boolean) {
    this.settle();
    this.open = open; this.id = this.uuid(); this.part = 0;
    this.run.gems = this.run.cash = 0;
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
  ride(gems: number, silver = 0) {
    if (!this.open) return;
    // (what holdRide put by is replaced by the whole; if another page has written it meanwhile, only the rest is still to come)
    if (this.held) { const box = this.read(), i = box.findIndex((c) => c.id === this.heldId); if (i >= 0) { box.splice(i, 1); this.write(box); } else { this.run.gems += this.held; gems = Math.max(0, gems - this.held); } this.held = 0; }
    this.run.gems += gems; this.run.cash += silver * DROPS.gems.cash;
    if (silver) this.pay(silver * DROPS.gems.cash);
    if (gems) this.claim('ride', gems);
  }
  // the page may go away in the middle of a ride: what it has so far waits in the box under one id, for the next page to write.
  // A page that comes back after all takes it out again as the ride ends
  private held = 0;
  private get heldId() { return `found.ride.${this.id}.held`; }
  holdRide(gems: number) {
    if (!this.open || gems <= 0) return;
    this.held = gems;
    this.write([...this.read().filter((c) => c.id !== this.heldId), { id: this.heldId, from: 'ride' as const, gems, wallet: this.left().wallet }].slice(-BOX_MAX));
  }
  flush() { for (const c of this.read()) this.ask(c); }

  private claim(from: FindClaim['from'], gems: number) {
    const c: FindClaim = { id: `found.${from}.${this.id}.${++this.part}`, from, gems, wallet: this.left().wallet };
    this.write([...this.read(), c].slice(-BOX_MAX));
    this.ask(c, this.run);
  }
  private ask(c: FindClaim, run?: Finds['run']) {
    this.send(c, (paid) => {
      if (paid === null) return;                          // not now (a wallet still loading, storage full, another account): it waits in the box
      const box = this.read(), i = box.findIndex((x) => x.id === c.id);
      if (i < 0) return;                                  // another page has had this answer
      box.splice(i, 1); this.write(box);
      const over = Math.max(0, c.gems - paid);
      if (!over) return;
      this.pay(over * DROPS.gems.cash);
      if (run) { run.gems = Math.max(0, run.gems - over); run.cash += over * DROPS.gems.cash; }
    });
  }
  private read(): FindClaim[] {
    try {
      const a = JSON.parse(this.box?.getItem(BOX_KEY) ?? '[]') as unknown;
      return Array.isArray(a) ? a.filter((c) => c && typeof c.id === 'string' && (c.from === 'road' || c.from === 'ride') && Number.isSafeInteger(c.gems) && c.gems > 0 && typeof c.wallet === 'string') : [];
    } catch { return []; }
  }
  private write(a: FindClaim[]) { try { this.box?.setItem(BOX_KEY, JSON.stringify(a)); } catch { /* full or private: the claim is still asked now */ } }
}
