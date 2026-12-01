// Lumevina — the studio key: what lets Evelyn's dashboard into the functions
// that change records (gift certificates, skin plans).
//
//   supabase secrets set STUDIO_KEY=<a long random phrase only Evelyn's dashboard knows: 20 characters at least>
//
// The dashboard sends it as the x-studio-key header. Compared in constant time.
//
// studioGate is what the functions call: it also turns away an address that has sent ten wrong keys in the
// last quarter hour (before it looks at the key at all), and writes down each wrong one (request_log).

import { createClient } from "npm:@supabase/supabase-js@2";
import { noteMiss, tooManyMisses } from "./guard.ts";

export const studioOk = (req: Request) => {
  const want = Deno.env.get("STUDIO_KEY") ?? "";
  const got = req.headers.get("x-studio-key") ?? "";
  if (want.length < 20 || got.length !== want.length) return false;   // a short key is no key: the function stays shut
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
};

/** null: in. Otherwise the answer to send: 401 for a wrong key, 429 for an address that keeps guessing. */
export async function studioGate(req: Request): Promise<null | { status: number; reason: string }> {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (await tooManyMisses(db, req, "studio", 10, 15)) return { status: 429, reason: "too_many_tries" };
  if (studioOk(req)) return null;
  await noteMiss(db, req, "studio");
  return { status: 401, reason: "studio_key" };
}
