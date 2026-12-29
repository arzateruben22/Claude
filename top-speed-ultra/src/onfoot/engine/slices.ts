// Work cut into pieces (2026-12-28; the owner, from an iPhone: "it takes like 15 seconds to get off"). The walk is built while you
// drive in and stand parked, a few milliseconds at a time, so whatever takes long gives way in between: it is a generator that
// yields where it can be left, and run() takes the next turn once this one's share is spent (embed.ts Embed.turn). finish() runs
// one straight through, for the pages of their own and for a change of quality.
export type Steps<T = void> = Generator<void, T>;
export function finish<T>(g: Steps<T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** `turn` resolves at once while there is time left in this turn */
export async function run<T>(g: Steps<T>, turn: () => Promise<void> | void): Promise<T> {
  try { for (;;) { const r = g.next(); if (r.done) return r.value; const w = turn(); if (w) await w; } }
  finally { g.return(undefined as T); }
}
/** a turn's share standing still, ms (parked, or already getting out) */
export const STILL = 20;
