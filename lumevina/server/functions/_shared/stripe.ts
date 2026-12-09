// Lumevina — calling Stripe's REST API (no SDK needed in Deno).
//
//   stripe("checkout/sessions", { mode: "payment", ... })   POST, form-encoded
//   stripe("payment_intents/pi_123")                         GET
//
// Nested objects and arrays are flattened the way Stripe expects:
// { line_items: [{ price_data: { currency: "usd" } }] } → line_items[0][price_data][currency]=usd
// Resolves { ok, status, data }; data.error carries Stripe's message when ok is false.
//
// Secrets: STRIPE_SECRET_KEY

// deno-lint-ignore-file no-explicit-any
export type StripeReply = { ok: boolean; status: number; data: any };

const flatten = (f: URLSearchParams, key: string, v: unknown) => {
  if (v === undefined || v === null) return;
  if (Array.isArray(v)) v.forEach((x, i) => flatten(f, `${key}[${i}]`, x));
  else if (typeof v === "object") for (const [k, x] of Object.entries(v as Record<string, unknown>)) flatten(f, `${key}[${k}]`, x);
  else f.append(key, String(v));
};

// Checkout on lumevina.com (Dec 7 2026): with { embedded: true } from the page, the same session opens inside the
// site (Stripe's embedded checkout, js/pay-embed.js) instead of on checkout.stripe.com. Embedded sessions take a
// return_url (where Stripe sends the client once paid) instead of success_url and cancel_url: closing the form is
// the "cancel". Everything else about the session (prices, tax, shipping, metadata, the webhook) is unchanged.
export function embedOn(params: Record<string, unknown>, embedded: unknown): Record<string, unknown> {
  if (embedded !== true) return params;
  const out: Record<string, unknown> = { ...params, ui_mode: "embedded", return_url: params.success_url };
  delete out.success_url; delete out.cancel_url;
  return out;
}

// what the page gets back: a link to Stripe's page, or the embedded session's client secret
export const sessionReply = (s: { url?: string | null; client_secret?: string | null }) =>
  s.client_secret && !s.url ? { client_secret: s.client_secret } : { url: s.url };

export async function stripe(path: string, params?: Record<string, unknown>, opts: { method?: string; idempotency?: string } = {}): Promise<StripeReply> {
  const method = opts.method ?? (params ? "POST" : "GET");
  const f = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) flatten(f, k, v);
  const headers: Record<string, string> = { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY") ?? ""}` };
  if (method !== "GET") headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (opts.idempotency) headers["Idempotency-Key"] = opts.idempotency;
  const url = `https://api.stripe.com/v1/${path}` + (method === "GET" && params ? "?" + f.toString() : "");
  try {
    const res = await fetch(url, { method, headers, body: method === "GET" ? undefined : f });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) console.error("stripe", path, data?.error?.code ?? res.status, data?.error?.message ?? "");
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    console.error("stripe", path, String(e));
    return { ok: false, status: 0, data: { error: { message: "unreachable" } } };
  }
}

/** "Visa •••• 4242" for a payment method, or "" */
export async function cardLabel(paymentMethod: string | null | undefined) {
  if (!paymentMethod) return "";
  const r = await stripe(`payment_methods/${paymentMethod}`);
  const c = r.data?.card;
  return c ? `${String(c.brand ?? "card").replace(/^\w/, (x: string) => x.toUpperCase())} •••• ${c.last4}` : "";
}

/** A Stripe customer for this email: the one on file, or a new one. */
export async function customerFor(email: string, name: string, existing?: string | null) {
  if (existing) return existing;
  const r = await stripe("customers", { email, name: name || undefined, metadata: { source: "lumevina" } });
  return r.ok ? String(r.data.id) : null;
}

/**
 * Charge the card on file now (the visit, a tip, a fee). Resolves
 * { ok, id } or { ok: false, reason } where reason is Stripe's decline code
 * ("card_declined", "authentication_required", …): Evelyn then sends a pay link.
 */
export async function chargeOnFile(o: { customer: string; paymentMethod: string; cents: number; description: string; metadata: Record<string, string>; key: string }) {
  const r = await stripe("payment_intents", {
    amount: o.cents, currency: "usd", customer: o.customer, payment_method: o.paymentMethod,
    off_session: "true", confirm: "true", description: o.description, metadata: o.metadata,
  }, { idempotency: o.key });
  if (r.ok && r.data.status === "succeeded") return { ok: true as const, id: String(r.data.id) };
  const err = r.data?.error ?? {};
  return { ok: false as const, reason: String(err.decline_code ?? err.code ?? r.data?.status ?? "failed") };
}

/**
 * Tap to Pay in the Stripe app (Dec 9 2026). Evelyn charges the client in Stripe's own app (+ → Tap to Pay), then
 * taps "Paid with Tap to Pay" in Studio's Checkout. This finds that payment: an in-person payment (a card or phone
 * tapped, so a "_present" method) of exactly this amount, from the last 30 minutes, that no order or visit has
 * claimed yet (web payments and charges to a card on file carry an order or booking id, so they never match).
 * Resolves { found, id, card } | { found: false, checked } (checked false: Stripe couldn't be reached).
 */
export async function findTap(cents: number) {
  const since = Math.floor(Date.now() / 1000) - 30 * 60;
  const r = await stripe("payment_intents", { "created[gte]": since, limit: 100, "expand[]": "data.latest_charge" }, { method: "GET" });
  if (!r.ok || !Array.isArray(r.data?.data)) return { found: false as const, checked: false };
  const p = r.data.data.find((x: any) => x?.status === "succeeded" && Number(x.amount_received ?? x.amount) === cents &&
    (x.payment_method_types ?? []).some((t: string) => /_present$/.test(String(t))) &&
    !x.invoice && !x.metadata?.order_id && !x.metadata?.booking_id && !x.metadata?.kind);
  if (!p) return { found: false as const, checked: true };
  const d = p.latest_charge?.payment_method_details ?? {};
  const c = d.card_present ?? d.interac_present ?? d.card ?? null;
  const brand = String(c?.brand ?? "card").replace(/^\w/, (x: string) => x.toUpperCase());
  return { found: true as const, id: String(p.id), card: c?.last4 ? `${brand} •••• ${c.last4}` : "" };
}

/** Puts who paid and for what on that Stripe payment, so Stripe's app and Studio say the same thing (best effort). */
export async function claimTap(id: string, o: { description: string; metadata: Record<string, string> }) {
  const r = await stripe(`payment_intents/${id}`, { description: o.description.slice(0, 900), metadata: o.metadata });
  if (!r.ok) console.error("claimTap", id, r.data?.error?.message ?? r.status);
  return r.ok;
}
