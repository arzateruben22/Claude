// The bar's steady crowd (owner, 2026-12-08 ~8:00 PM PT, owner-refs/DECISIONS.md "settings style, a steady crowd, a
// 1st/3rd person button"): no crowd simulation by day and hour any more. While Vega & Vinnie's is open it is always
// busy but never packed: about 60 guests (two thirds of the 89 seats, plus people standing at the bar and the TVs),
// plus the staff. Parties still arrive and leave (crowd.ts keeps the room around this target), so it feels alive;
// closed hours still have nobody inside.
//
// The rule for later live servers (roadmap only: nothing in the game has other players today): each real player in the
// bar takes one guest's place, so a full room never goes past about 60 people plus the staff, and a room of real
// people still has a few guests about. Every caller passes 0 players today.

/** the guests while open, with nobody else in the room (the session's recommendation for 89 seats) */
export const GUESTS_AT_CAPACITY = 60;
/** the fewest guests a room full of players still keeps */
export const GUESTS_MIN = 15;

/** the guest target while the bar is open: max(15, 60 − players) */
export function crowdTarget(players = 0): number {
  const p = Number.isFinite(players) ? Math.max(0, Math.floor(players)) : 0;
  return Math.max(GUESTS_MIN, GUESTS_AT_CAPACITY - p);
}
