// Lumevina — who may use the studio functions (Evelyn's dashboard and checkout screen).
//
// One secret picks the mode:
//
//   STUDIO_SIGNIN_EMAILS unset   the old shared key: STUDIO_KEY (20+ characters) in the x-studio-key header. For the
//                        preview, and until the sign-in below is switched on.
//   STUDIO_SIGNIN_EMAILS set     a real sign-in. supabase secrets set STUDIO_SIGNIN_EMAILS=evelyn@example.com,ruben@example.com
//                        The dashboard signs her in with an emailed code and then a code from her authenticator
//                        app (Supabase Auth: js/studio-auth.js). Every call carries that session's access token in
//                        the same x-studio-key header, and this file lets it through only when ALL of these hold:
//                          1. Supabase Auth says the token is genuine and its session is still alive (auth.getUser:
//                             a device she signed out is refused here at once),
//                          2. the confirmed email on it is one of STUDIO_SIGNIN_EMAILS (a client who signs in on the site
//                             is a different person, and gets nothing),
//                          3. its assurance level is aal2: she also passed the authenticator code. Someone who
//                             only reached her inbox gets aal1 and is refused.
//                          4. the account has no second step but hers. Supabase's own docs don't say whether a
//                             session that has only passed the emailed code may add an authenticator of its own,
//                             and this file doesn't rely on it: if the account has more verified authenticators
//                             than STUDIO_MAX_FACTORS (default 1), someone added one, and nobody gets in until it
//                             is removed (GO-LIVE.md says how). STUDIO_FACTOR_CHECK=off skips this check.
//                        From then on the old STUDIO_KEY opens nothing here (remove it).
//
// The scheduled jobs (studio-digest, client-reminders) have no one to sign in, so they keep a secret of their
// own: CRON_KEY (or, if that isn't set, STUDIO_KEY), checked by cronGate.
//
// Wrong guesses are written down (request_log) and an address that has missed ten times in a quarter hour is
// turned away for the rest of it, before its guess is looked at (key modes). In sign-in mode a token can't be
// guessed, so that brake only caps the load from junk, at 60.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { noteMiss, tooManyMisses } from "./guard.ts";

/** What a function sends back when it turns a caller away: `reason` is what every page already understands
 *  ("studio_key", "too_many_tries"); `why` says which step failed, so the sign-in screen can say what to do. */
export type Denied = { status: number; reason: string; why?: string };

const sameText = (want: string, got: string) => {
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
};

/** The old shared key. A short key is no key: the functions stay shut. */
export const studioOk = (req: Request) => {
  const want = Deno.env.get("STUDIO_KEY") ?? "";
  const got = req.headers.get("x-studio-key") ?? "";
  if (want.length < 20) return false;
  return sameText(want, got);
};

/** The scheduled jobs' key: CRON_KEY, or STUDIO_KEY while there is no CRON_KEY. */
export const cronOk = (req: Request) => {
  const want = Deno.env.get("CRON_KEY") || Deno.env.get("STUDIO_KEY") || "";
  const got = req.headers.get("x-studio-key") ?? "";
  if (want.length < 20) return false;
  return sameText(want, got);
};

/** The people who may sign in as the owner (lower case). */
export const owners = (): string[] =>
  (Deno.env.get("STUDIO_SIGNIN_EMAILS") ?? "").split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => s.includes("@"));
export const ownerMode = () => owners().length > 0;

/** A token's claims, read without checking the signature. Only ever used on a token Supabase Auth has just vouched for. */
export function claimsOf(token: string): Record<string, any> | null {
  const p = token.split(".");
  if (p.length !== 3 || !p[1]) return null;
  try {
    const b64 = p[1].replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="));
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
    return claims && typeof claims === "object" ? claims : null;
  } catch {
    return null;
  }
}

const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function keyGate(db: any, req: Request, what: string, ok: (r: Request) => boolean): Promise<null | Denied> {
  if (await tooManyMisses(db, req, what, 10, 15)) return { status: 429, reason: "too_many_tries" };
  if (ok(req)) return null;
  await noteMiss(db, req, what);
  return { status: 401, reason: "studio_key" };
}

async function ownerGate(db: any, req: Request): Promise<null | Denied> {
  const token = (req.headers.get("x-studio-key") ?? "").trim();
  const claims = claimsOf(token);
  const turnedAway = async (status: number, why: string): Promise<Denied> => {
    await noteMiss(db, req, "studio");
    return { status, reason: "studio_key", why };
  };
  // not a sign-in session at all (the old key, junk)
  if (!claims) {
    if (await tooManyMisses(db, req, "studio", 60, 15)) return { status: 429, reason: "too_many_tries" };
    return await turnedAway(401, "sign_in");
  }
  // a session pass that ran out guesses nothing: the page refreshes it and asks again, and it is not counted
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) return { status: 401, reason: "studio_key", why: "expired" };
  if (await tooManyMisses(db, req, "studio", 60, 15)) return { status: 429, reason: "too_many_tries" };

  // 1. genuine, and its session still alive (a device that was signed out fails here)
  const got = await db.auth.getUser(token).catch(() => ({ data: { user: null }, error: true }));
  const user = got?.data?.user;
  if (got?.error || !user) return await turnedAway(401, "sign_in");
  if (!user.email_confirmed_at && !user.confirmed_at) return await turnedAway(401, "sign_in");
  // 2. one of the owners
  if (!owners().includes(String(user.email ?? "").toLowerCase())) return await turnedAway(403, "not_owner");
  // 3. and past the second step (the authenticator code)
  if (claims.aal !== "aal2") return { status: 401, reason: "studio_key", why: "second_step" };
  // 4. and hers is the only second step on the account
  if ((Deno.env.get("STUDIO_FACTOR_CHECK") ?? "on").toLowerCase() !== "off") {
    if (!Array.isArray(user.factors)) {
      console.error("studio gate: Supabase Auth returned no list of authenticators; set STUDIO_FACTOR_CHECK=off to skip this check");
      return { status: 403, reason: "studio_key", why: "factor_check" };
    }
    const max = Math.max(1, Number(Deno.env.get("STUDIO_MAX_FACTORS")) || 1);
    if (user.factors.filter((f: any) => f?.status === "verified").length > max) {
      console.error("studio gate: more verified authenticators than allowed on " + String(user.email));
      return { status: 403, reason: "studio_key", why: "extra_factor" };
    }
  }
  return null;
}

/** For the endpoints a person uses (the dashboard, the checkout screen). null = in. */
export async function studioGate(req: Request): Promise<null | Denied> {
  const db = admin();
  return ownerMode() ? await ownerGate(db, req) : await keyGate(db, req, "studio", studioOk);
}

/** For the scheduled jobs. null = in. */
export async function cronGate(req: Request): Promise<null | Denied> {
  return await keyGate(admin(), req, "cron", cronOk);
}
