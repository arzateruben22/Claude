/// <reference types="vite/client" />
// The store's one switch, read at build time. NOTHING IS SOLD on the web unless all three are set and VITE_PAYMENTS_LIVE is
// exactly "true":
//
//   VITE_SUPABASE_URL        https://<project>.supabase.co (the project's API URL)
//   VITE_SUPABASE_ANON_KEY   the project's anon (or publishable) key: public by design, row-level security guards
//                            the data. Never put the service-role or a secret key in a VITE_ variable: Vite bakes
//                            every VITE_ value into the page.
//   VITE_PAYMENTS_LIVE       "true" turns live mode on
//
// Until then the web store is CLOSED (owner, 2026-12-28): it shows each item, says where it will be sold (the iPhone app, or not
// on sale yet), and has no card form. Nothing leaves the browser. Live mode is the owner's decision (server/README.md).
// The demo checkout (TEST MODE in the older comments: practice cards only, what you "buy" kept in this browser) exists only in
// the build our own tests make (src/platform.ts DEMO_CHECKOUT, npm run build:test).
import { DEMO_CHECKOUT, IOS_APP } from '../platform';

export interface StoreConfig {
  live: boolean;
  supabaseUrl: string;
  anonKey: string;
  // why the store isn't live, for whoever builds it; empty when live
  why: string;
  // a live build opened from disk (file://) can't come back from Stripe's page or a sign-in link
  canRedirect: boolean;
  // the public launch build (VITE_PUBLIC_BUILD=true) before live mode: owner mode and the owner's switches are off too
  preview: boolean;
  // our own tests' build: the demo checkout
  demo: boolean;
  // a web page that sells nothing yet (the owner's copy and the public site): no Buy, no card form, no sign-in
  closed: boolean;
}

function read(): StoreConfig {
  let env: Record<string, unknown> = {};
  try { env = (import.meta.env ?? {}) as unknown as Record<string, unknown>; } catch { /* no env: test mode */ }
  const url = String(env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = String(env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const flag = String(env.VITE_PAYMENTS_LIVE ?? '').trim();
  let why = '';
  if (flag !== 'true') why = 'VITE_PAYMENTS_LIVE is not "true"';
  else if (!url) why = 'VITE_SUPABASE_URL is not set';
  else if (!anonKey) why = 'VITE_SUPABASE_ANON_KEY is not set';
  else {
    try { if (new URL(url).protocol !== 'https:') why = 'VITE_SUPABASE_URL must start with https://'; } catch { why = 'VITE_SUPABASE_URL is not a URL'; }
  }
  const live = !why;
  const proto = typeof location === 'object' ? location.protocol : '';
  const preview = !live && String(env.VITE_PUBLIC_BUILD ?? '').trim() === 'true';
  return { live, supabaseUrl: live ? url : '', anonKey: live ? anonKey : '', why, canRedirect: proto === 'https:' || proto === 'http:', preview, demo: DEMO_CHECKOUT && !live, closed: !live && !DEMO_CHECKOUT && !IOS_APP };
}

export const CONFIG: StoreConfig = read();
/** the demo checkout is on: a plain false in every player's page, so the build drops all of its words and fields */
export const DEMO_STORE = DEMO_CHECKOUT && !CONFIG.live;

/** how After Hours Cases are come by here: earned gems open them too only where cases can be bought (not in the app's first
 *  version, nor on a page that sells nothing yet) */
export const CASE_WAYS = IOS_APP || CONFIG.closed ? 'earned free' : 'earned free or opened with gems';

// The headers every Supabase call carries. The anon key always goes in `apikey`. A signed-in player's access token
// goes in Authorization; with no player, only a legacy anon key (a JWT) goes there too, since Supabase's newer
// publishable keys (sb_publishable_...) are not JWTs and belong in `apikey` alone (verify at launch).
export function sbHeaders(token?: string | null, json = true): Record<string, string> {
  const h: Record<string, string> = { apikey: CONFIG.anonKey };
  if (token) h.Authorization = `Bearer ${token}`;
  else if (CONFIG.anonKey.startsWith('eyJ')) h.Authorization = `Bearer ${CONFIG.anonKey}`;
  if (json) h['Content-Type'] = 'application/json';
  return h;
}
