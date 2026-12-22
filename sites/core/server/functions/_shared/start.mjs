/* What the three functions share: read the environment once, open the database once, and hand
   every request to http.mjs, where all the rules are. Runs in Supabase Edge Functions (Deno).

   tools/package.sh --server copies this file next to the core and changes the one path that
   starts with "../../". Keep it the only one. */

import "./window.mjs";
import "./shop.js";
import postgres from "npm:postgres@3.4.11";
import { handle, readEnv } from "../../http.mjs";

/* The names that are missing go to the function's log, never a value. Every request is then
   answered with one fixed line, until the setting is there and the function starts again. */
function readOnce() {
  try {
    return readEnv((name) => Deno.env.get(name));
  } catch (err) {
    console.error(JSON.stringify({ level: "error", op: "start", message: err.message }));
    return null;
  }
}

/* Behind Supabase's pooler in transaction mode: no named statements, no question about types,
   and only a few connections, because many copies of this function may run at once
   (store-pg.mjs says why). Encrypted everywhere but on this computer. */
function connect(address) {
  const isHere = ["localhost", "127.0.0.1"].includes(new URL(address).hostname);
  return postgres(address, { prepare: false, fetch_types: false, max: 3, idle_timeout: 20, connect_timeout: 10, ssl: isHere ? false : "require", onnotice: () => {} });
}

/* Work that goes on after the answer is sent (a confirmation email). Without it the cron does it. */
function waiter() {
  const runtime = globalThis.EdgeRuntime;
  return runtime && typeof runtime.waitUntil === "function" ? (promise) => runtime.waitUntil(promise) : undefined;
}

/* route: "api", "stripe-webhook" or "cron". Each function answers its own and nothing else. */
export function serve(route) {
  const env = readOnce();
  const deps = { route, config: globalThis.SHOP, sql: env ? connect(env.CORE_DB_URL) : null, later: waiter() };
  Deno.serve((request) => handle(request, env, deps));
}
