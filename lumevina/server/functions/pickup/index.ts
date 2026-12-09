// Lumevina — Supabase Edge Function: pickup (Dec 7 2026)
//
// "Change pickup time" from the pickup email (js/pickup.js). The link carries the order's private pickup code.
//   POST { action: "slots" }                     → { slots: [...] } the open windows, for checkout
//   POST { action: "get", token }                → { ref, name, current: {day, window, ...}, slots: [...] }
//   POST { action: "set", token, day, window }   → { ok, current }: saves it, emails the client the new details,
//                                                  and tells Evelyn (Studio alert)
// The windows and the 24-hour rule: ../_shared/pickup.ts.
// Deploy: supabase functions deploy pickup --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";
import { tooMany } from "../_shared/guard.ts";
import { page, sendEmail } from "../_shared/mail.ts";
import { notifyOwner } from "../_shared/notify.ts";
import { describe, open, pickupBlock, shortLabel, slots } from "../_shared/pickup.ts";

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ reason: "method" }, 405);
  const body = await req.json().catch(() => ({}));
  // the open windows for checkout (no order yet): one source of truth for the rules
  if (body.action === "slots") return json({ slots: slots().slice(0, 24).map((s) => ({ ...s, ...(describe(s.day, s.window) ?? {}) })) });
  const token = String(body.token ?? "");
  if (!/^[0-9a-f]{32}$/.test(token)) return json({ reason: "not_found" }, 404);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (await tooMany(db, req, "pickup", 30, 15, token)) return json({ reason: "slow_down" }, 429);
  const { data: o } = await db.from("orders").select("*").eq("pickup_token", token).maybeSingle();
  if (!o || o.status !== "paid") return json({ reason: "not_found" }, 404);
  const done = ["picked_up", "cancelled"].includes(o.fulfill_status ?? "");
  const current = (r: any) => ({ day: r.pickup_day, window: r.pickup_window, ...(describe(r.pickup_day, r.pickup_window) ?? {}) });
  const view = (r: any) => ({ ref: r.ref, name: String(r.name ?? "").split(" ")[0], done, current: current(r),
    slots: done ? [] : slots().slice(0, 24).map((s) => ({ ...s, ...(describe(s.day, s.window) ?? {}) })) });

  if (body.action === "get") return json(view(o));

  if (body.action === "set") {
    if (done) return json({ reason: "done" }, 409);
    const day = String(body.day ?? ""), win = body.window === "pm" ? "pm" : "am";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !open(day, win)) return json({ reason: "taken" }, 409);
    const before = shortLabel(o.pickup_day, o.pickup_window);
    const history = [...(o.status_history ?? []), { status: "pickup_changed", at: new Date().toISOString(), from: before, to: shortLabel(day, win) }];
    const { data: after, error } = await db.from("orders").update({ pickup_day: day, pickup_window: win, status_history: history }).eq("id", o.id).select("*").single();
    if (error || !after) return json({ reason: "failed" }, 500);
    const first = String(o.name ?? "").split(" ")[0];
    await sendEmail(o.email, `Your new pickup time · order ${o.ref}`, page(`You're all set${first ? ", " + first : ""}`,
      `<p style="margin:0 0 14px;font-size:13px;letter-spacing:.04em;color:#6B625A">Order number <strong style="color:#171717">${o.ref}</strong></p>` +
      `<p style="margin:0;font-size:15px;line-height:1.55">Your pickup time is updated.</p>` + pickupBlock(after)));
    await notifyOwner(db, { kind: "order", email: true, title: `Pickup moved · ${o.name || o.email}`, body: `Order ${o.ref}: now ${shortLabel(day, win)}${before ? " (was " + before + ")" : ""}.`, url: "dashboard.html#orders-card" });
    return json({ ok: true, ...view(after) });
  }
  return json({ reason: "action" }, 400);
});
