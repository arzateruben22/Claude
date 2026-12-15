// Spot Me: one clock for every edge function (SPEC D21).
//
// In production this is just Date.now(). The test database (server/scripts/test-policy/mock.mjs) moves
// globalThis.__now with db.at / db.tick, so the board filter, the review window, quiet hours and the rate limits in
// guard.ts all move with it. Nothing else in server/functions may call Date.now() or new Date() with no argument
// (server/scripts/test-lockin.mjs checks), and the shared rule helpers that default to the wall clock
// (reviewOpen, checkSession, whenLabel, todayIn, checkWorkout, upcoming, buildFeed) are always handed `now`.

// deno-lint-ignore no-explicit-any
const g = globalThis as any;

/** Milliseconds since 1970 on the one clock. */
export const nowMs = (): number => (typeof g.__now === "number" ? g.__now : Date.now());
/** The one clock as a Date (a fresh one each call, so callers may keep it). */
export const nowDate = (): Date => new Date(nowMs());
/** The one clock as an ISO string, for timestamps written to the database. */
export const nowIso = (): string => nowDate().toISOString();
