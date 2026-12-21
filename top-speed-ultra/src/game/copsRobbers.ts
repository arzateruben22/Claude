// Cops & Robbers (owner, 2026-12-21: "make the 3rd game - cops and robbers and make it super easy and fast paced and
// fun to play"; owner-refs/briefs/cops-and-robbers-2026-12-21.md). Tag with cars: whoever holds the cash bag is the
// Robber and banks cash every second; the other driver is the Cop and steals the bag by touching the Robber's car.
// One set of rules for both drivers (two Actors), so the player and the computer car are judged the same way, and a
// person could later take the computer's seat. Pure: no three.js, no DOM, no clock of its own (Game steps it).

import { LOT57_ROAD, isVenueRoad } from './venue-names';

/** the arena: a 500 m ring (TAG.RING) between the Platinum Triangle start and Diamond Boulevard's lot, so the start
 * streets, East Katella Avenue's stretch and the whole lot (its far corner 448 m out) are inside. The menu card's round
 * starts on South State College Boulevard, 200 m north of the Platinum Triangle start, 243 m from the centre. */
export const ARENA = { x: -5250, z: -8690 };
export const ARENA_START = { x: -5480, z: -8780, h: Math.PI };
export const TAG = {
  ROUND: 90,          // s, one round
  RATE: 10,           // $ a second for the Robber while moving
  MOVING: 5 * 0.44704, // m/s: above 5 mph counts as moving
  HOT_M: 25,          // the Cop within this distance doubles the Robber's rate ("HOT")
  TAG_M: 5,           // a touch: centre to centre under this
  TAG_DY: 3,          // ... and a height difference under this (a deck above is not a touch)
  TAG_BONUS: 100,     // $ to the tagger
  GRACE: 3,           // s with no tag-back after the bag moves
  LAST: 15,           // s: the last stretch pays double
  END_BONUS: 50,      // $ to the bag holder at 0:00
  DROP: 150,          // $ for a cash drop
  DROP_M: 6,          // drive through: within this of the drop's centre
  DROP_NEAR: 80, DROP_FAR: 180,   // m from the Robber a new drop stands (tuning: the brief's 120-250 m gave one drop a round)
  OUT_S: 3,           // s outside the ring (or on a venue road that hands the bag over) before the bag is handed over
  MERCY_S: 10,        // s without the bag before the computer Robber goes easy (tuning: the brief said 25)
  CREDITS_WIN: 40, CREDITS_LOSS: 20,
  PAY_MIN_S: 60,      // s of the player's own driving before a round pays credits
  NOTICES: 3,         // at most this many notices a round
  RING: 500,          // m, the arena's radius (500: both the start streets and the Diamond Boulevard lot inside)
} as const;

/** 0: the player; 1: the computer driver */
export type Side = 0 | 1;
export interface Actor { x: number; z: number; y: number; v: number; venue: boolean }
export interface Ring { x: number; z: number; r: number }
export type TagEvent =
  | { kind: 'tag'; by: Side }              // the Cop touched the Robber: the bag moved to `by`
  | { kind: 'handover'; to: Side; why: 'ring' | 'lot' }   // the Robber stayed out of bounds: the bag moved, no bonus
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
  drop: { x: number; z: number } | null = null;
  /** seconds the clock was extended (the stash, step 7); the round ends at ROUND + extra */
  extra = 0;
  private lastSaid = false;
  /** when anything last happened (a tag, a handover, a drop), for the fun check */
  quietSince = 0; longestQuiet = 0;
  constructor(first: Side, readonly ring: Ring) { this.holder = first; }

  get left() { return Math.max(0, TAG.ROUND + this.extra - this.t); }
  get last() { return this.left <= TAG.LAST; }
  get cop(): Side { return this.holder === 0 ? 1 : 0; }
  rate(hot: boolean, last: boolean) { return TAG.RATE * (hot ? 2 : 1) * (last ? 2 : 1); }
  inRing(x: number, z: number) { return Math.hypot(x - this.ring.x, z - this.ring.z) <= this.ring.r; }
  static touching(a: Actor, b: Actor) { return Math.hypot(a.x - b.x, a.z - b.z) <= TAG.TAG_M && Math.abs(a.y - b.y) < TAG.TAG_DY; }

  private event(out: TagEvent[], e: TagEvent) {
    out.push(e);
    if (e.kind === 'tag' || e.kind === 'handover' || e.kind === 'drop') this.mark();
  }
  private mark() { this.longestQuiet = Math.max(this.longestQuiet, this.t - this.quietSince); this.quietSince = this.t; }
  private swap(to: Side) { this.holder = to; this.grace = TAG.GRACE; this.out = this.lot = 0; this.swaps++; }

  /** one step; `actors[0]` is the player, `actors[1]` the computer car. Returns what happened (often nothing). */
  step(dt: number, actors: readonly [Actor, Actor]): TagEvent[] {
    const ev: TagEvent[] = [];
    if (this.done || dt <= 0) return ev;
    dt = Math.min(dt, this.left);
    this.t += dt;
    this.grace = Math.max(0, this.grace - dt);
    const r = actors[this.holder], c = actors[this.cop];
    this.hot = Math.hypot(r.x - c.x, r.z - c.z) < TAG.HOT_M;
    if (Math.abs(r.v) > TAG.MOVING) this.cash[this.holder] += this.rate(this.hot, this.last) * dt;
    this.noBag = this.holder === 0 ? 0 : this.noBag + dt;
    if (!this.lastSaid && this.last && this.left > 0) { this.lastSaid = true; ev.push({ kind: 'last' }); }
    // the cash drop: the Robber drives through it
    if (this.drop && Math.hypot(r.x - this.drop.x, r.z - this.drop.z) < TAG.DROP_M) {
      this.cash[this.holder] += TAG.DROP; this.drop = null;
      this.event(ev, { kind: 'drop', by: this.holder });
    }
    // a touch moves the bag (not during the grace after the last move)
    if (this.grace <= 0 && TagRules.touching(r, c)) {
      const by = this.cop;
      this.cash[by] += TAG.TAG_BONUS; this.swap(by);
      this.event(ev, { kind: 'tag', by });
    } else {
      // out of bounds: 3 s outside the ring or on a venue road that hands over moves the bag without the bonus
      this.out = this.inRing(r.x, r.z) ? 0 : this.out + dt;
      this.lot = r.venue ? this.lot + dt : 0;
      // (only to a Cop inside the ring: two drivers outside it would pass the bag back and forth every 3 s)
      const nearer = this.inRing(c.x, c.z);
      if ((this.out >= TAG.OUT_S && nearer) || (this.lot >= TAG.OUT_S && !c.venue)) {
        const why = this.lot >= TAG.OUT_S && !c.venue ? 'lot' : 'ring', to = this.cop;
        this.swap(to);
        this.event(ev, { kind: 'handover', to, why });
      }
    }
    if (this.left <= 1e-9) {
      this.cash[this.holder] += TAG.END_BONUS;
      this.done = true;
      this.mark();
      // a tie goes to the bag holder
      this.winner = this.cash[0] > this.cash[1] ? 0 : this.cash[1] > this.cash[0] ? 1 : this.holder;
      ev.push({ kind: 'end', winner: this.winner });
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
