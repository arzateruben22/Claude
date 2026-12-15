// Spot Me: a small brake on the public calls (carried over from the Lumevina backend).
//
// Members can post, join, comment and report. This counts recent calls per caller in request_log (schema.sql) and
// says when it's too many, so a script can't flood the board, spam joins or bury a moderator in reports. Real
// members never get near the limits.
//
//   if (await tooMany(db, req, "post", 6, 60, me?.id)) return json({ message: "..." }, 429);
//
// Who counts: a signed-in member by their member id only (never their email, never their address: everyone on one
// gym Wi-Fi has their own allowance); a signed-out caller by IP, and not at all when the platform gave no IP.
// Only calls that go ahead are written down, so refused calls don't keep the window shut and "try again later"
// comes true. Old rows are cleared on the way through, so the table stays small.

// deno-lint-ignore-file no-explicit-any
import { nowMs } from "./clock.ts";

/** The caller's address, as the platform saw it. */
export const ipOf = (req: Request) =>
  (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

/**
 * Wrong guesses at a secret (the studio key, the calendar link). `tooManyMisses` only looks; `noteMiss` writes one
 * down. Checked BEFORE the secret is looked at, so a caller who has missed `max` times in `minutes` is turned away
 * without a guess being weighed, even a right one: guessing can't be sped up by rotating through a wordlist.
 * Evelyn's own address is never near it. Fails open like tooMany (a backstop, not the lock: the key is the lock).
 */
export async function tooManyMisses(db: any, req: Request, what: string, max: number, minutes: number): Promise<boolean> {
  try {
    const since = new Date(nowMs() - minutes * 60_000).toISOString();
    const { count } = await db.from("request_log").select("key", { count: "exact", head: true }).eq("key", `${what}:miss:${ipOf(req)}`).gte("at", since);
    return (count ?? 0) >= max;
  } catch (e) {
    console.error("request_log", String(e));
    return false;
  }
}
export async function noteMiss(db: any, req: Request, what: string): Promise<void> {
  try { await db.from("request_log").insert({ key: `${what}:miss:${ipOf(req)}` }); } catch (e) { console.error("request_log", String(e)); }
}

/** The request_log key for a caller: `${what}:m:<member id>` signed in, `${what}:ip:<ip>` signed out, "" when unknown. */
export function limitKey(req: Request, what: string, memberId?: string | null): string {
  if (memberId) return `${what}:m:${memberId}`;
  const ip = ipOf(req);
  return ip === "unknown" ? "" : `${what}:ip:${ip}`;
}

/**
 * Say whether the caller has already made `max` calls of this kind in the last `minutes` (only looks).
 * Fails open: if the table is missing or the database is slow, the call goes through (a backstop, not the lock).
 */
export async function atLimit(db: any, req: Request, what: string, max: number, minutes: number, memberId?: string | null): Promise<boolean> {
  const key = limitKey(req, what, memberId);
  if (!key) return false;
  const since = new Date(nowMs() - minutes * 60_000).toISOString();
  try {
    const { count } = await db.from("request_log").select("key", { count: "exact", head: true }).eq("key", key).gte("at", since);
    return (count ?? 0) >= max;
  } catch (e) {
    console.error("request_log", String(e));
    return false;
  }
}

/** Write one call down. Used after the call went ahead, so a refusal (an open session, a full session) costs nothing. */
export async function noteCall(db: any, req: Request, what: string, memberId?: string | null): Promise<void> {
  const key = limitKey(req, what, memberId);
  if (!key) return;
  try {
    await db.from("request_log").insert({ key });
    if (Math.random() < 0.05) await db.from("request_log").delete().lt("at", new Date(nowMs() - 864e5).toISOString());
  } catch (e) {
    console.error("request_log", String(e));
  }
}

/** atLimit, and when not at it, note this call (for calls that can't be refused once they get this far). */
export async function tooMany(db: any, req: Request, what: string, max: number, minutes: number, memberId?: string | null): Promise<boolean> {
  if (await atLimit(db, req, what, max, minutes, memberId)) return true;
  await noteCall(db, req, what, memberId);
  return false;
}

/** What a 429 says: the wait the window really means. */
export const waitSentence = (minutes: number) => minutes >= 24 * 60 ? "That's a lot for one day. Try again tomorrow."
  : minutes >= 60 ? "That's a lot in a short time. Try again in an hour." : "That's a lot in a short time. Try again in a few minutes.";
