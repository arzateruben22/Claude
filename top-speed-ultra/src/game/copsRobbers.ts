// Cops & Robbers (owner, 2026-12-21: "make the 3rd game - cops and robbers and make it super easy and fast paced and
// fun to play"; owner-refs/briefs/cops-robbers-pov-2026-12-21.md). The Robber earns cash while driving with the bag.
// Three splashes by the Cop pop the bag loose (splash.ts). 'touch' keeps the first build's rule for its unit tests.
// Both the player and the computer driver use the same scoring rules. Game steps the clock.

import { LOT57_ROAD, isVenueRoad } from './venue-names';

/** the arena: a 500 m ring (TAG.RING) between the Platinum Triangle start and Diamond Boulevard's lot, so the start
 * streets, East Katella Avenue's stretch and the whole lot (its far corner 448 m out) are inside. The menu card's round
 * starts on South State College Boulevard, 200 m north of the Platinum Triangle start, 258 m from the centre, heading south toward the last turn at Orangewood. */
export const ARENA = { x: -5250, z: -8690 };
export const ARENA_START = { x: -5492, z: -8780, h: 0 };
export const TAG = {
  ROUND: 90,          // s, one round
  RATE: 10,           // $ a second for the Robber while moving
  BANK_S: 5,          // show a receipt for the last five driving seconds, including HOT and last-15 rates
  MOVING: 5 * 0.44704, // m/s: above 5 mph counts as moving
  HOT_M: 25,          // the Cop within this distance doubles the Robber's rate ("HOT")
  TAG_M: 5,           // a touch: centre to centre under this
  TAG_DY: 3,          // ... and a height difference under this (a deck above is not a touch)
  TAG_BONUS: 100,     // $ to the tagger
  GRACE: 3,           // s with no tag-back after the bag moves
  LAST: 15,           // s: the last stretch pays double
  END_BONUS: 50,      // $ to the bag holder at 0:00
  DROP: 150,          // $ for a cash drop
  LANE_M: 2.8,        // cash in a marked lane: reach from that lane, not the next one over
  DROP_M: 6,          // drive through: within this of the drop's centre
  DROP_NEAR: 80, DROP_FAR: 180,   // m from the Robber a new drop stands (tuning: the brief's 120-250 m gave one drop a round)
  // shaking the Cop off (the fun pass, 2026-12-22): it was right on the Robber, and within SHAKE_S it is well behind
  SHAKE: 50, SHAKE_NEAR: 14, SHAKE_FAR: 26, SHAKE_S: 5, SHAKES: 4,   // $; m; m; s; at most this many a side in a round
  OUT_S: 3,           // s outside the ring (or on a venue road that hands the bag over) before the bag is handed over
  MERCY_S: 10,        // s without the bag before the computer Robber goes easy
  CREDITS_WIN: 40, CREDITS_LOSS: 20,
  PAY_MIN_S: 60,      // s of the player's own driving before a round pays credits
  NOTICES: 3,         // at most this many notices a round
  RING: 500,          // m, the arena's radius (500: both the start streets and the Diamond Boulevard lot inside)
  // the Diamond Boulevard stash (the brief's step 7, the owner's addition 2026-12-21): once a round, on foot
  STASH: 500,         // $ for the stash
  STASH_EXTRA: 15,    // s added to the clock when it is taken (once), so the detour never ends a round on foot
  STASH_M: 1.6,       // m: standing this close to it (the walking body) takes it
  DOOR_S: 5,          // s the Cop waits at the lot entrance while the Robber is on foot before it takes the bag
  // (tuning, 2026-12-22) the Cop's drive to the lot entrance once you are on foot: a fixed time on the round's clock,
  // because the drive is held while you walk and its patrol car is not simulated. 20 s, so with the 5 s at the entrance
  // you have 25 s on foot. The way from the bay by the gate to the stash is 29.3 m: about 21 s there and back at a jog
  // (tests/cops-robbers.mjs, open ground), 43 s at a walk, so in a round a tap jogs (Player.tapPace). A prompt player
  // keeps the bag; one who strolls still reaches the stash, not the car. The first build took the Cop's straight line at
  // street pace with 4 s at least
  DOOR_TRIP: 20,
  // the lot itself (2026-12-22). The computer's car cannot drive into Diamond Boulevard's lot, and the Robber may be
  // there (the stash), so without a limit the lot was a place to bank cash where no Cop could ever touch you. In the
  // lot nothing is banked, and LOT_S seconds there in your car hand the bag over, as 3 s outside the ring do. The clock
  // is held while you are out of the car (there the Cop at the entrance is the risk) and starts again when the stash
  // is taken, so there is time to drive out
  LOT_S: 20,
  PARKED: 2,          // ... and it runs this many times as fast while you sit parked, where nobody can splash you
  PLAYED_S: 10,       // s on foot after a step or a splash that still count as playing (PAY_MIN_S)
} as const;

/** where the stash stands, game coordinates: in Diamond Boulevard's fenced yard, 12 m inside the gate from the lot
 * (src/onfoot/lot57/coords.ts PLAN.southFence.gate, local x -8..-2 at z 10; the stash at local (-5, -2)), about 29 m on
 * foot from the reserved bay: 10 s at a jog each way */
export const STASH_AT = { x: -5105, z: -8352 };

/** 0: the player; 1: the computer driver */
export type Side = 0 | 1;
export interface Actor {
  x: number; z: number; y: number; v: number; venue: boolean;
  /** Diamond Boulevard's lot. true: this driver's car is in it (nothing banked; the lot's clock runs); false: it is
   *  not (the clock starts over); left out: as it was (the driver is out of the car: the clock is held) */
  lot?: boolean;
  /** sitting in the car on the parked screen: out of reach of the paint, so the lot's clock runs TAG.PARKED times as fast */
  parked?: boolean;
}
export interface Ring { x: number; z: number; r: number }
export type TagEvent =
  | { kind: 'tag'; by: Side; door?: true } // the Cop touched the Robber (or waited out the Robber on foot at the lot entrance)
  | { kind: 'bank'; by: Side; cash: number } // money already banked while driving with the bag
  | { kind: 'shake'; by: Side }            // the Robber shook the Cop off (+$50)
  | { kind: 'stash'; by: Side }            // the Robber took the Diamond Boulevard stash (+$500, +15 s)
  // the Robber stayed out of bounds (outside the ring, on Vega & Vinnie's aisle, or too long in Diamond Boulevard's lot):
  // the bag moved, no bonus
  | { kind: 'handover'; to: Side; why: 'ring' | 'lot' | 'camp' }
  | { kind: 'drop'; by: Side }             // the Robber drove through the cash drop
  | { kind: 'last' }                       // 0:15 left
  | { kind: 'end'; winner: Side };

/** Diamond Boulevard's lot is part of the arena (the on-foot stash, brief step 7); only the other venue road (Vega &
 * Vinnie's aisle, which the computer car cannot route into) hands the bag over */
export const handsOver = (label: string) => isVenueRoad(label) && label !== LOT57_ROAD;

export class TagRules {
  t = 0;
  cash: [number, number] = [0, 0];
  holder: Side;
  grace = 0;
  swaps = 0;
  done = false;
  winner: Side | -1 = -1;
  hot = false;
  /** how long each side has been out of bounds as Robber: [ring, lot] */
  out = 0; lot = 0;
  /** seconds since the player last held the bag (the computer Robber's mercy) */
  noBag = 0;
  drop: { x: number; z: number; lane?: boolean; roadId?: number; laneIndex?: number } | null = null;
  readonly drops: [number, number] = [0, 0];
  /** seconds the clock was extended (the stash, step 7); the round ends at ROUND + extra */
  extra = 0;
  /** the Diamond Boulevard stash (null: none this round, e.g. a ring that does not hold the lot) and whether it is gone */
  stash: { x: number; z: number } | null = null;
  stashTaken = false;
  /** seconds the Cop has waited at the lot entrance while the Robber is on foot */
  door = 0;
  /** seconds the Robber's car has been in Diamond Boulevard's lot on this stay (TAG.LOT_S hands the bag over) */
  camp = 0;
  /** 'touch': a touch moves the bag (the first build). 'splash': only paint does (splash.ts), so contact is just contact */
  mode: 'touch' | 'splash' = 'touch';
  /** the bag is on the road, popped loose: nothing is banked, nothing hands it over and nobody gets the end bonus */
  loose = false;
  private lastSaid = false;
  private bankTime = 0;
  private bankCash = 0;
  private chaseOut = 0;
  private readonly startX: number;
  private readonly startZ: number;
  /** When the last scoring or bag event happened. */
  quietSince = 0; longestQuiet = 0;
  constructor(first: Side, readonly ring: Ring) {
    this.holder = first; this.startX = ring.x; this.startZ = ring.z;
  }

  get left() { return Math.max(0, TAG.ROUND + this.extra - this.t); }
  get last() { return this.left <= TAG.LAST; }
  get cop(): Side { return this.holder === 0 ? 1 : 0; }
  rate(hot: boolean, last: boolean) { return TAG.RATE * (hot ? 2 : 1) * (last ? 2 : 1); }
  inRing(x: number, z: number) { return Math.hypot(x - this.ring.x, z - this.ring.z) <= this.ring.r; }
  static touching(a: Actor, b: Actor) { return Math.hypot(a.x - b.x, a.z - b.z) <= TAG.TAG_M && Math.abs(a.y - b.y) < TAG.TAG_DY; }

  private event(out: TagEvent[], e: TagEvent) {
    out.push(e);
    this.mark();
  }
  private mark() { this.longestQuiet = Math.max(this.longestQuiet, this.t - this.quietSince); this.quietSince = this.t; }
  /** times each side shook the Cop off */
  readonly shakes: [number, number] = [0, 0];
  private close = -1;   // s since the Cop was last right on the Robber (-1: it has not been, or that is over)
  private gap = 0;
  private shaken(r: Actor, c: Actor, dt: number): boolean {
    const d = Math.hypot(r.x - c.x, r.z - c.z), jumped = Math.abs(d - this.gap) > 8; this.gap = d;
    if (jumped || this.loose || r.lot || r.parked || Math.abs(r.v) <= TAG.MOVING) { this.close = -1; return false; }   // (jumped: the computer's car came back from another street)
    if (d < TAG.SHAKE_NEAR) { this.close = 0; return false; }
    if (this.close < 0) return false;
    this.close += dt;
    if (this.close > TAG.SHAKE_S) { this.close = -1; return false; }
    if (d < TAG.SHAKE_FAR || this.shakes[this.holder] >= TAG.SHAKES) return false;
    this.close = -1; this.shakes[this.holder]++;
    return true;
  }
  private swap(to: Side) {
    this.close = -1; this.holder = to; this.grace = TAG.GRACE; this.out = this.lot = this.camp = 0; this.swaps++;
    this.bankTime = this.bankCash = this.chaseOut = 0;
  }

  /** one step; `actors[0]` is the player, `actors[1]` the computer car. Returns what happened (often nothing). */
  step(dt: number, actors: readonly [Actor, Actor]): TagEvent[] {
    const ev: TagEvent[] = [];
    if (this.done || dt <= 0) return ev;
    dt = Math.min(dt, this.left);
    this.t += dt;
    this.grace = Math.max(0, this.grace - dt);
    const r = actors[this.holder], c = actors[this.cop];
    this.hot = Math.hypot(r.x - c.x, r.z - c.z) < TAG.HOT_M;
    // (nothing is banked in Diamond Boulevard's lot: the computer's car cannot follow you in)
    if (Math.abs(r.v) > TAG.MOVING && !r.lot && !this.loose) {
      const earned = this.rate(this.hot, this.last) * dt;
      this.cash[this.holder] += earned;
      // Count only moving seconds in this possession. The dollars already went into the score above.
      this.bankCash += earned; this.bankTime += dt;
      if (this.bankTime >= TAG.BANK_S - 1e-9) {
        this.event(ev, { kind: 'bank', by: this.holder, cash: Math.round(this.bankCash) });
        this.bankTime = this.bankCash = 0;
      }
    }
    this.noBag = this.holder === 0 ? 0 : this.noBag + dt;
    if (!this.lastSaid && this.last && this.left > 0) { this.lastSaid = true; ev.push({ kind: 'last' }); }
    // the cash drop: the Robber drives through it
    if (this.drop && !this.loose && Math.hypot(r.x - this.drop.x, r.z - this.drop.z) < (this.drop.lane ? TAG.LANE_M : TAG.DROP_M)) {
      this.drops[this.holder]++;
      this.cash[this.holder] += TAG.DROP; this.drop = null;
      this.event(ev, { kind: 'drop', by: this.holder });
    }
    if (this.shaken(r, c, dt)) { this.cash[this.holder] += TAG.SHAKE; this.event(ev, { kind: 'shake', by: this.holder }); }
    // a touch moves the bag (not during the grace after the last move)
    if (this.mode === 'touch' && this.grace <= 0 && TagRules.touching(r, c)) {
      const by = this.cop;
      this.cash[by] += TAG.TAG_BONUS; this.swap(by);
      this.event(ev, { kind: 'tag', by });
    } else if (!this.loose) {
      // out of bounds: 3 s outside the ring or on a venue road that hands over moves the bag without the bonus
      this.out = this.inRing(r.x, r.z) ? 0 : this.out + dt;
      this.lot = r.venue ? this.lot + dt : 0;
      // Diamond Boulevard's lot: the clock runs with the Robber's car in it, starts over off it, and is held while the
      // Robber is out of the car (`lot` left out)
      if (r.lot !== undefined) this.camp = r.lot ? this.camp + dt * (r.parked ? TAG.PARKED : 1) : 0;
      // Follow the chase to the next block. Settle the old boundary first. Even if both drivers cross it
      // together there's a single handover, then a whole new stretch of road to run on. No car is moved.
      const player = actors[0], outside = !this.inRing(player.x, player.z);
      this.chaseOut = outside && this.holder !== 0 ? this.chaseOut + dt : 0;
      const follow = this.mode === 'splash' && outside && !player.lot && !player.venue &&
        (this.out >= TAG.OUT_S || (this.out === 0 && this.chaseOut >= TAG.OUT_S));
      if ((this.out >= TAG.OUT_S && (follow || this.inRing(c.x, c.z))) || (this.lot >= TAG.OUT_S && !c.venue) || (this.camp >= TAG.LOT_S && !c.lot)) {
        const why = this.lot >= TAG.OUT_S && !c.venue ? 'lot' : this.camp >= TAG.LOT_S && !c.lot ? 'camp' : 'ring', to = this.cop;
        this.swap(to);
        this.event(ev, { kind: 'handover', to, why });
      }
      if (follow) {
        // The driver, the map and the drop search share the round's ring. Replace any far-away drop.
        this.ring.x = player.x; this.ring.z = player.z;
        this.drop = null; this.out = this.chaseOut = 0;
      }
    }
    if (this.left <= 1e-9) {
      if (!this.loose) this.cash[this.holder] += TAG.END_BONUS;
      this.done = true;
      // Leave the shared arena at its original location for a fresh round.
      this.ring.x = this.startX; this.ring.z = this.startZ;
      this.mark();
      // a tie goes to the bag holder
      this.winner = this.cash[0] > this.cash[1] ? 0 : this.cash[1] > this.cash[0] ? 1 : this.holder;
      ev.push({ kind: 'end', winner: this.winner });
    }
    return ev;
  }

  /** `side` picked up the loose bag (splash.ts): +$100 and the roles flip, as a touch did */
  grab(side: Side): TagEvent[] {
    if (this.done || side === this.holder) return [];
    this.cash[side] += TAG.TAG_BONUS; this.loose = false; this.swap(side);
    const ev: TagEvent[] = [];
    this.event(ev, { kind: 'tag', by: side });
    return ev;
  }
  /** can `side` take the stash now? Only the bag holder, once a round, while the round is on */
  canStash(side: Side) { return !!this.stash && this.inRing(this.stash.x, this.stash.z) && !this.stashTaken && !this.done && !this.loose && this.holder === side; }
  /** `side` touched the stash: +$500 and +15 s on the clock, once a round; nothing for the Cop. The lot's clock starts
   *  over, so there is time to drive out with it */
  takeStash(side: Side): TagEvent[] {
    if (!this.canStash(side)) return [];
    this.stashTaken = true;
    this.cash[side] += TAG.STASH;
    this.extra += TAG.STASH_EXTRA;
    this.camp = 0;
    const ev: TagEvent[] = [];
    this.event(ev, { kind: 'stash', by: side });
    return ev;
  }
  /**
   * one step while `foot` is out of the car (the Diamond Boulevard stash). The clock runs, nothing is banked (the
   * walker's car stands still: `actors[foot].v` is 0), and a Cop that has waited `DOOR_S` at the lot entrance
   * (`copAtDoor`) while the Robber is on foot takes the bag: +$100, roles flip, as a touch would.
   */
  footStep(dt: number, actors: readonly [Actor, Actor], foot: Side, copAtDoor: boolean): TagEvent[] {
    const ev = this.step(dt, actors);
    if (this.done || dt <= 0) return ev;
    this.door = copAtDoor && !this.loose && this.holder === foot ? this.door + dt : 0;
    if (this.door >= TAG.DOOR_S) {
      const by = this.cop;
      this.cash[by] += TAG.TAG_BONUS; this.swap(by); this.door = 0;
      this.event(ev, { kind: 'tag', by, door: true });
    }
    return ev;
  }

  /** the round's credits for the player (paid once by Game): a win 40, a loss 20 */
  static credits(win: boolean) { return win ? TAG.CREDITS_WIN : TAG.CREDITS_LOSS; }
}

/** "$2,340" */
export const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
/** "1:12" */
export const clock = (s: number) => { const n = Math.ceil(Math.max(0, s)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };

// On-device best (the most cash in one round) and the win streak. No leaderboard.
const BEST = 'oc.tag.best.v1', STREAK = 'oc.tag.streak.v1';
export function tagRecord(): { best: number; streak: number } {
  try {
    const b = Number(localStorage.getItem(BEST)), s = Number(localStorage.getItem(STREAK));
    return { best: Number.isFinite(b) && b > 0 ? b : 0, streak: Number.isSafeInteger(s) && s > 0 ? s : 0 };
  } catch { return { best: 0, streak: 0 }; }
}
export function saveTagRecord(cash: number, win: boolean) {
  const r = tagRecord();
  const out = { best: Math.max(r.best, Math.round(cash)), streak: win ? r.streak + 1 : 0, newBest: Math.round(cash) > r.best };
  try { localStorage.setItem(BEST, String(out.best)); localStorage.setItem(STREAK, String(out.streak)); } catch { /* storage is optional */ }
  return out;
}

// Keep the opening lesson until the first completed round on this device.
const TAUGHT = 'oc.tag.taught.v1';
export function tagTaught(set?: true) {
  try { if (set) localStorage.setItem(TAUGHT, '1'); return localStorage.getItem(TAUGHT) === '1'; } catch { return false; }
}
