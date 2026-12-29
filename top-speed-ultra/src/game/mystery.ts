// The OC Hypercar is a mystery at launch (owner, 2026-12-29: "Yes and also yes also put ???"; owner-refs/DECISIONS.md): until the
// first big update opens it with the 333 Founder Editions, it is a black shape called "???" that says "Locked". No name, no
// price, no way to get it is said anywhere, and nothing about it says "coming soon" (App Review rejects placeholders). The
// active miles and the longest Heat 5 chase are still counted and saved for everybody (progress.ts), so whoever has done both
// when it opens gets the car on their next mile. Somebody who has the car already (and owner mode) sees it as it is.
//
// `false` here opens the car again everywhere: Founders' Road, its card, its words and its place in the web store.
// Our own tests of the open car set window.__hyperOpen before the page loads.
export const HYPERCAR_MYSTERY: boolean = (globalThis as { __hyperOpen?: boolean }).__hyperOpen !== true;
export const MYSTERY_NAME = '???';
/** is this car the mystery, for a player who has (or hasn't) got it? */
export const isMystery = (car: { founder?: unknown; id: string }, has: boolean): boolean => HYPERCAR_MYSTERY && car.id === 'oc-hyper' && !has;
