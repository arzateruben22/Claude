// Lumevina — Supabase Edge Function: create-checkout
//
// The shop's real checkout. The website sends what's in the cart; this
// checks every price and count against the products table (never trusting
// the browser), saves a pending order, and opens a Stripe Checkout page:
// card, Apple Pay and Google Pay, and pay-over-time (Klarna, Afterpay,
// Affirm) when they're switched on in Stripe (PAY_LATER=off hides them). Sales tax is added by Stripe
// Tax when STRIPE_TAX=on. The Stripe webhook finishes the order (stock,
// gift codes, emails, Evelyn's alert).
//
// POST { items: [{ id, qty }], gifts: [{ amount, recipientName?, recipientEmail?,
//        message?, sendDate?, toBuyer? }], delivery: "ship" | "pickup",
//        email, name?, save_address?, zip?, returnUrl }   zip: for the live shipping price
//
// Drop shipping (Evelyn, Nov 30 2026; _shared/fulfillment.ts): a product her
// supplier ships sells past her shelf count; each line is marked pickup, spa
// (shipped from her shelf) or drop (the supplier ships it). When one line drops, every line the supplier can send
// drops too (Evelyn, Dec 9 2026: one shipment, not part from her shelf). Free pickup only
// when every line is on her shelf (reason "pickup_unavailable" otherwise).
// Signed in with save_address: Stripe keeps the address they type on their
// customer and fills it in next time (customer_update[shipping]=auto).
// → { url }   (the Stripe page)   or { reason } with a 4xx
//
// Glow members (v3), signed in (Authorization: Bearer <their token>), get
// their plan's skincare discount (10% Glow, 15% Ageless) and free shipping,
// as js/cart.js shows them.
//
// Deploy:  supabase functions deploy create-checkout
// Secrets: STRIPE_SECRET_KEY, SITE_URL (her website's address, for the
//          return links), STRIPE_TAX=on once Stripe Tax is set up

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { isLive, memberFor, PLANS } from "../_shared/membership.ts";
import { approvedFor, mayBuy } from "../_shared/consults.ts";
import { tooMany } from "../_shared/guard.ts";
import { payLaterOn } from "../_shared/paylater.ts";
import { CATALOG } from "../_shared/catalog.ts";
import { loadServiceSettings } from "../_shared/service-settings.ts";
import { BIRTHDAY_SHOP_CENTS, BIRTHDAY_SHOP_MIN_CENTS, birthdayAvailable, WELCOME_CENTS, WELCOME_MIN_CENTS, welcomeAvailable } from "../_shared/points.ts";
import { getContact } from "../_shared/contacts.ts";
import { customerFor, stripe } from "../_shared/stripe.ts";
import { dropships, EXPRESS_EMAIL, loadFulfillment, orderKind } from "../_shared/fulfillment.ts";
import { cleanZip, FLAT_CENTS, liveRates, type ShipOption } from "../_shared/shipping.ts";
import { open as pickupOpen, slots as pickupSlots } from "../_shared/pickup.ts";
import { alertFailure } from "../_shared/notify.ts";
import { giftBonusFor, isSkincare, skincarePct, skincareSale } from "../_shared/holiday.ts";   // Lumevina's First-Ever Holiday Sale (Dec 18–21: skincare)

// the facials that can be given as a certificate for that treatment (the website lists the same three)
const GIFT_FACIALS = ["new-client-consultation", "lumevina-custom-facial", "glow-premium-facial"];   // the Ageless Grace Facial came off the menu Dec 1 2026

// Shipping (Evelyn, Dec 2 2026): live carrier rates for the client's ZIP (_shared/shipping.ts, Shippo), falling back to the
// flat $6 when they aren't set up or don't answer; members ship free and pickup is free. FREE_OVER_CENTS = 0: no free-shipping
// line (Evelyn, Nov 11). Same rule as js/cart.js.
const SHIP_CENTS = FLAT_CENTS, FREE_OVER_CENTS = 0;
const GIFT_MIN = 25, GIFT_MAX = 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TAX_GOODS = "txcd_99999999", TAX_NONE = "txcd_00000000", TAX_SHIPPING = "txcd_92010001", TAX_SERVICES = "txcd_20030000";   // services: the online consult

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

// the Stripe API version the in-form payment box (js/pay-inline.js) is built for; Stripe.js loads the same one
const INLINE_STRIPE_VERSION = "2026-11-18.endive";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Max-Age": "86400" };

// anything that throws reaches Evelyn as an alert, and the page gets { reason: "failed" } instead of a bare error (Dec 9 2026)
Deno.serve(async (req) => {
  try { return await handle(req); }
  catch (e) {
    console.error("checkout", e);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await alertFailure(db, "The shop checkout hit an error", `A client's checkout failed before payment.\n\n${String((e as Error)?.message ?? e).slice(0, 300)}`);
    return new Response(JSON.stringify({ reason: "failed" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  // the Apple Pay / Google Pay button on the checkout's first screen (js/cart.js, Dec 9 2026) starts before an email
  // is typed: the wallet gives Stripe the email, and the paid order takes it from there (_shared/orders.ts)
  const express = body.express === true && body.elements === true;
  let email = clip(body.email, 200).toLowerCase();
  if (!EMAIL.test(email)) {
    if (!express) return json({ reason: "email" }, 400);
    email = EXPRESS_EMAIL;
  }
  let noEmail = email === EXPRESS_EMAIL;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // the lookups below don't depend on each other: they run at the same time, not one after another, so the
  // Apple Pay button at checkout waits less (Dec 10 2026)
  const want = new Map<string, number>();
  for (const it of Array.isArray(body.items) ? body.items.slice(0, 50) : []) {
    const id = clip(it?.id, 80), qty = Math.round(Number(it?.qty));
    if (id && qty > 0 && qty <= 20) want.set(id, (want.get(id) ?? 0) + qty);
  }
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  // a signed-in member buying for themselves: their plan's shelf discount, free shipping
  const signedInP = jwt && jwt !== Deno.env.get("SUPABASE_ANON_KEY")
    ? db.auth.getUser(jwt).then(async ({ data }) => {
        const who = String(data.user?.email ?? "").toLowerCase();
        const mail = noEmail && EMAIL.test(who) ? who : email;   // signed in: the express order is theirs
        return { who, member: who === mail ? await memberFor(db, mail) : null };
      })
    : Promise.resolve(null);
  const [, limited, signin, fulfillment, rowsRes] = await Promise.all([
    loadServiceSettings(db).catch(() => null),   // a facial certificate is priced at her current price
    // each call opens a Stripe page and a pending order: a handful per person is plenty
    tooMany(db, req, "checkout", express ? 40 : 20, 15, noEmail ? null : email),
    signedInP,
    loadFulfillment(db),
    want.size ? db.from("products").select("id, name, brand, category, weight_oz, price_cents, stock, hidden, kind, consult").in("id", [...want.keys()]) : Promise.resolve({ data: [] as any[] }),
  ]);
  if (limited) return json({ reason: "slow_down" }, 429);
  let rate = 0, signedIn = "";
  if (signin) {
    signedIn = signin.who;
    if (noEmail && EMAIL.test(signedIn)) { email = signedIn; noEmail = false; }
    if (isLive(signin.member)) rate = PLANS[signin.member.plan]?.retail ?? 0;
  }
  // the member's skincare discount is the order's one discount: a reward picked instead turns it off
  const memberRate = rate;   // their plan's rate, before a reward turned it off (the holiday sale needs it)
  if (rate && (body.reward === "welcome" || body.reward === "birthday")) rate = 0;

  // ── what's in the cart, priced by the server ──
  const items: { id: string; name: string; qty: number; price_cents: number; fulfill?: string; base_cents?: number; holiday_pct?: number }[] = [];
  const baseOf = new Map<string, number>(), skinIds = new Set<string>();   // regular price, and which lines are skincare (the holiday sale)
  const canDrop = new Set<string>();   // products the supplier can send
  const services = new Set<string>();
  const shipInfo = new Map<string, { category: string | null; weight_oz: number | null }>();   // for the live shipping price
  if (want.size) {
    const rows = rowsRes.data;
    const gated = (rows ?? []).filter((r: any) => r.consult && want.has(r.id));
    const approval = gated.length ? await approvedFor(db, email) : null;
    for (const [id, qty] of want) {
      const p = (rows ?? []).find((r: any) => r.id === id);
      if (!p || p.hidden) return json({ reason: "unavailable", id }, 409);
      // not enough on her shelf: the supplier ships it when the brand or product drop ships, otherwise it can't be sold
      const short = p.stock != null && qty > p.stock;
      if (short && !dropships(fulfillment, p)) return json({ reason: "stock", id, left: p.stock, name: p.name }, 409);
      // an active Evelyn checks first: only with her yes for this email (the shop asks before it gets here)
      if (p.consult && approval && !mayBuy(approval, id)) return json({ reason: "consult_needed", id, name: p.name }, 409);
      if (p.kind === "consult") services.add(id);
      if (dropships(fulfillment, p)) canDrop.add(id);
      shipInfo.set(id, { category: p.category ?? null, weight_oz: p.weight_oz ?? null });
      baseOf.set(id, p.price_cents);
      if (isSkincare(p.category, p.kind)) skinIds.add(id);
      items.push({ id, name: p.name, qty: p.kind === "consult" ? 1 : qty, price_cents: p.price_cents,   // priced just below, once the holiday sale is settled
        fulfill: p.kind === "consult" ? "none" : short ? "drop" : "shelf" });
    }
  }

  // ── Holiday sale (Dec 18–21, California time; _shared/holiday.ts): skincare lines 20% off, or 25% off the WHOLE skincare order when it
  // is $200+ before discounts, tax and shipping. Automatic, shipping or pickup. It is the order's one promotion: a member gets it INSTEAD of
  // their usual 10% (Evelyn's final spec: ONE promotion or reward per order, so not even on a supplement in the same cart; their free
  // shipping stays, it isn't a discount), no welcome or birthday reward, no Glow Points, no promotion code. Outside the sale, and for a
  // cart with no skincare, this is exactly as it was.
  const skinBase = items.filter((i) => skinIds.has(i.id)).reduce((s, i) => s + (baseOf.get(i.id) ?? 0) * i.qty, 0);
  const holidayPct = skinBase > 0 ? skincarePct(skinBase) : 0;
  const holiday = holidayPct > 0;
  const memberShip = holiday ? memberRate > 0 : rate > 0;   // members ship free, sale or not (a benefit, not a discount)
  if (holiday) rate = 0;
  for (const i of items) {
    const base = baseOf.get(i.id) ?? i.price_cents;
    if (services.has(i.id)) i.price_cents = base;
    else if (holiday && skinIds.has(i.id)) { i.price_cents = skincareSale(base, holidayPct); i.base_cents = base; i.holiday_pct = holidayPct; }
    else i.price_cents = rate ? Math.round(base * (1 - rate)) : base;
  }
  const holidayOff = items.reduce((s, i) => s + (i.holiday_pct ? ((i.base_cents ?? i.price_cents) - i.price_cents) * i.qty : 0), 0);
  const memberLines = rate > 0 && items.some((i) => !i.holiday_pct && !services.has(i.id));
  const physical = items.filter((i) => !services.has(i.id));
  const gifts: any[] = [];
  for (const g of Array.isArray(body.gifts) ? body.gifts.slice(0, 10) : []) {
    // a certificate for one facial: the price and name come from the server's own list, never the page
    const svc = clip(g?.serviceId, 80);
    if (svc && !GIFT_FACIALS.includes(svc)) return json({ reason: "gift_service" }, 400);
    const amount = svc ? Math.round(CATALOG[svc].price_cents / 100) : Math.round(Number(g?.amount));
    if (!(amount >= GIFT_MIN && amount <= GIFT_MAX)) return json({ reason: "gift_amount" }, 400);
    const toBuyer = !!g?.toBuyer;
    const recipientEmail = clip(g?.recipientEmail, 200).toLowerCase();
    if (!toBuyer && !EMAIL.test(recipientEmail)) return json({ reason: "gift_email" }, 400);
    gifts.push({
      amount_cents: amount * 100, to_buyer: toBuyer,
      ...(svc ? { service_id: svc, label: CATALOG[svc].name } : {}),
      recipient_name: toBuyer ? null : clip(g?.recipientName, 120) || null,
      recipient_email: toBuyer ? null : recipientEmail,
      message: clip(g?.message, 500) || null,
      send_date: /^\d{4}-\d{2}-\d{2}$/.test(String(g?.sendDate)) ? g.sendDate : null,
    });
  }
  if (!items.length && !gifts.length) return json({ reason: "empty" }, 400);

  const retailCents = items.reduce((s, i) => s + i.price_cents * i.qty, 0);
  const physicalCents = physical.reduce((s, i) => s + i.price_cents * i.qty, 0);
  const delivery = !physical.length ? "none" : body.delivery === "pickup" ? "pickup" : "ship";
  // pickup: the day and window they chose (functions/_shared/pickup.ts); one that's no longer open → the soonest that is
  let pickupDay: string | null = null, pickupWindow: string | null = null;
  if (delivery === "pickup") {
    const want = body.pickup && typeof body.pickup === "object" ? body.pickup : {};
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(want.day ?? "")) ? String(want.day) : "", w = want.window === "pm" ? "pm" : "am";
    if (d && pickupOpen(d, w)) { pickupDay = d; pickupWindow = w; }
    else { const first = pickupSlots()[0]; if (first) { pickupDay = first.day; pickupWindow = first.window; } }
  }
  if (delivery === "pickup" && physical.some((i) => i.fulfill === "drop")) return json({ reason: "pickup_unavailable" }, 409);
  // Evelyn, Dec 9 2026: when anything has to come from the supplier, the whole order does (every product the supplier can
  // send), not part from her shelf and part from the supplier; only a product the supplier can't send stays on her shelf
  if (delivery === "ship" && physical.some((i) => i.fulfill === "drop")) for (const i of physical) if (canDrop.has(i.id)) i.fulfill = "drop";
  for (const i of physical) i.fulfill = delivery === "pickup" ? "pickup" : i.fulfill === "drop" ? "drop" : "spa";
  const freeOver = FREE_OVER_CENTS > 0 && physicalCents >= FREE_OVER_CENTS;
  let shippingCents = delivery === "ship" && !memberShip && !freeOver ? SHIP_CENTS : 0;
  // live carrier rates for their ZIP (the cart sends the one it quoted); up to two choices on Stripe's page, cheapest first
  const shipZip = cleanZip(body.zip);
  let shipOptions: ShipOption[] | null = null;
  if (shippingCents > 0 && shipZip) {
    shipOptions = await liveRates(physical.map((i) => ({ qty: i.qty, ...(shipInfo.get(i.id) ?? {}) })), shipZip);
    if (shipOptions) shippingCents = shipOptions[0].cents;
  }
  const subtotal = retailCents + gifts.reduce((s, g) => s + g.amount_cents, 0);

  // ── one reward on a skincare order (signed in, buying for themselves) ──
  // welcome: $10 off a first $75+ skincare order; birthday: $10 off skincare over $40 in the birthday month.
  // A reward takes the order's one discount, so Stripe's promotion-code box is off when one applies.
  let reward: "welcome" | "birthday" | null = null, rewardCents = 0;
  const wantReward = clip(body.reward, 20);
  if ((wantReward === "welcome" || wantReward === "birthday") && signedIn === email && physicalCents > 0 && !holiday) {   // the holiday sale is the one promotion
    const c = await getContact(db, email);
    if (wantReward === "welcome" && welcomeAvailable(c) && physicalCents >= WELCOME_MIN_CENTS) { reward = "welcome"; rewardCents = Math.min(WELCOME_CENTS, physicalCents); }
    if (wantReward === "birthday" && birthdayAvailable(c) && physicalCents > BIRTHDAY_SHOP_MIN_CENTS) { reward = "birthday"; rewardCents = Math.min(BIRTHDAY_SHOP_CENTS, physicalCents); }
  }

  // ── the holiday gift bonus (Dec 18–24, _shared/holiday-gift.ts): $200+ of certificates earns the buyer a $25 bonus, but only on an
  // order with no other promotion or reward in it (Evelyn's final spec: one per order). The skincare sale, a member's 10% or a welcome or
  // birthday reward on the same order means no bonus (the cart says so, and to check the certificate out on its own). An order that
  // does earn it gets no promotion-code box: the bonus is its one promotion. orders.ts fulfillOrder makes the same check when paid.
  const giftCents = gifts.reduce((s, g) => s + g.amount_cents, 0);
  const otherPromo = holiday || !!reward || (rate > 0 && memberLines);
  const giftBonus = !otherPromo && giftBonusFor(giftCents) > 0;

  // ── the pending order ──
  const { data: order, error } = await db.from("orders").insert({
    email, name: clip(body.name, 120) || null, items, gifts, delivery,
    fulfillment: orderKind(physical), fulfill_status: "new", save_address: delivery === "ship" && !!body.save_address && signedIn === email,
    subtotal_cents: subtotal, shipping_cents: shippingCents, reward: reward ?? (rate && memberLines ? "member" : null), reward_cents: rewardCents,
    ...(pickupDay ? { pickup_day: pickupDay, pickup_window: pickupWindow, pickup_token: crypto.randomUUID().replace(/-/g, "") } : {}),
  }).select("id").single();
  if (error || !order) {
    console.error(error);
    await alertFailure(db, "A client couldn't check out in the shop", `${email} tried to check out and the order didn't save. Reach out to help them.\n\nTechnical detail: ${String(error?.message ?? "no order").slice(0, 300)}`);
    return json({ reason: "failed" }, 500);
  }

  // ── the Stripe page ──
  // back to the page that called, on her site (or, before SITE_URL is set, the page's own origin)
  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
  const home = site || req.headers.get("origin") || "";
  const ret = String(body.returnUrl ?? "");
  const back = /^https:\/\//.test(ret) && home && ret.startsWith(home) ? ret.split(/[?#]/)[0] : (site || home) + "/";
  const tax = Deno.env.get("STRIPE_TAX") === "on";
  const f = new URLSearchParams();
  f.set("mode", "payment");
  // signed in and saving the address: their Stripe customer keeps it and fills it in next time
  let customer: string | null = null;
  if (delivery === "ship" && signedIn === email) {
    const c = await getContact(db, email);
    if (c?.stripe_customer || body.save_address) customer = await customerFor(email, clip(body.name, 120), c?.stripe_customer);
    if (customer && !c?.stripe_customer) await db.from("contacts").update({ stripe_customer: customer }).eq("email", email);
  }
  if (customer) {
    f.set("customer", customer);
    if (body.save_address) f.set("customer_update[shipping]", "auto");
  } else if (!noEmail) f.set("customer_email", email);
  // the payment box inside the site's own checkout form (js/pay-inline.js, Dec 7 2026): Stripe's "elements" mode,
  // pinned to the API version the page's Stripe.js is (js.stripe.com/endive). No cancel page, and no custom_text in this mode.
  const inline = body.elements === true;
  if (inline) {
    f.set("ui_mode", "elements");
    f.set("return_url", back + "?order=done&session={CHECKOUT_SESSION_ID}");
  } else if (body.embedded === true) {
    // on lumevina.com (js/pay-embed.js): one return address, no cancel page (closing the form is the cancel)
    f.set("ui_mode", "embedded");
    f.set("return_url", back + "?order=done&session={CHECKOUT_SESSION_ID}");
  } else {
    f.set("success_url", back + "?order=done&session={CHECKOUT_SESSION_ID}");
    f.set("cancel_url", back + "?order=cancelled#shop");
  }
  f.set("metadata[order_id]", order.id);
  f.set("payment_intent_data[metadata][order_id]", order.id);
  if (holiday) {   // a holiday-sale order, marked for Evelyn's Stripe too (the lines carry base_cents and holiday_pct in the saved order)
    for (const pre of ["metadata", "payment_intent_data[metadata]"]) { f.set(`${pre}[holiday_pct]`, String(holidayPct)); f.set(`${pre}[holiday_off_cents]`, String(holidayOff)); }
  }
  f.set("payment_intent_data[description]", "Lumevina Aesthetics Spa order");
  let n = 0;
  const line = (name: string, cents: number, qty: number, code: string) => {
    f.set(`line_items[${n}][quantity]`, String(qty));
    f.set(`line_items[${n}][price_data][currency]`, "usd");
    f.set(`line_items[${n}][price_data][unit_amount]`, String(cents));
    f.set(`line_items[${n}][price_data][product_data][name]`, name);
    f.set(`line_items[${n}][price_data][product_data][tax_code]`, code);
    if (tax) f.set(`line_items[${n}][price_data][tax_behavior]`, "exclusive");
    n++;
  };
  items.forEach((i) => services.has(i.id) ? line(i.name, i.price_cents, i.qty, TAX_SERVICES)
    : line(i.name + (i.holiday_pct ? ` (Holiday sale ${i.holiday_pct}% off)` : rate ? ` (member ${Math.round(rate * 100)}% off)` : ""), i.price_cents, i.qty, TAX_GOODS));
  gifts.forEach((g) => line(`Lumevina Aesthetics Spa e-gift certificate · $${g.amount_cents / 100}` + (g.recipient_name ? ` for ${g.recipient_name}` : ""), g.amount_cents, 1, TAX_NONE));
  if (delivery === "ship") {
    f.set("shipping_address_collection[allowed_countries][0]", "US");
    const opts = shipOptions ?? [{ label: shippingCents ? "Shipping (USPS)" : memberShip ? "Free shipping (members)" : `Free shipping (orders over $${FREE_OVER_CENTS / 100})`, cents: shippingCents, days: null }];
    opts.forEach((o, k) => {
      const sr = `shipping_options[${k}][shipping_rate_data]`;
      f.set(`${sr}[type]`, "fixed_amount");
      f.set(`${sr}[fixed_amount][amount]`, String(o.cents));
      f.set(`${sr}[fixed_amount][currency]`, "usd");
      f.set(`${sr}[display_name]`, o.label.slice(0, 100));
      if (o.days) {
        f.set(`${sr}[delivery_estimate][minimum][unit]`, "business_day");
        f.set(`${sr}[delivery_estimate][minimum][value]`, String(o.days));
        f.set(`${sr}[delivery_estimate][maximum][unit]`, "business_day");
        f.set(`${sr}[delivery_estimate][maximum][value]`, String(o.days + 1));
      }
      if (tax) {
        f.set(`${sr}[tax_behavior]`, "exclusive");
        f.set(`${sr}[tax_code]`, TAX_SHIPPING);
      }
    });
    // the ZIP the price was worked out for: Evelyn's order alert says so if Stripe's page got a different one
    if (shipOptions) f.set("metadata[ship_zip]", shipZip);
  }
  if (tax) {
    f.set("automatic_tax[enabled]", "true");
    if (delivery !== "ship") f.set("billing_address_collection", "required");   // tax needs an address
  }
  if (delivery === "pickup" && !inline) f.set("custom_text[submit][message]", "Free pickup at Lumevina Aesthetics Spa in Woodland Hills. We'll email you when it's ready.");

  if (!payLaterOn()) f.set("payment_method_types[0]", "card");   // PAY_LATER=off: no Klarna / Afterpay / Affirm (_shared/paylater.ts)
  if (holiday) {
    // the holiday sale is already in the prices, and it is the order's one promotion: no coupon, no promotion-code box
  } else if (giftBonus) {
    // the $25 holiday gift bonus is this order's one promotion: no promotion-code box
    for (const pre of ["metadata", "payment_intent_data[metadata]"]) f.set(`${pre}[holiday_gift_bonus]`, "1");
  } else if (rate && !reward) {
    // a member's discount is already in the prices: no promotion codes on top
  } else if (reward) {
    // a one-time coupon for this order's reward (one reward or promo per transaction)
    const cp = await stripe("coupons", { amount_off: rewardCents, currency: "usd", duration: "once", max_redemptions: 1,
      name: reward === "welcome" ? "Welcome reward" : "Birthday treat" });
    if (!cp.ok) { console.error("coupon", cp); return json({ reason: "failed" }, 500); }
    f.set("discounts[0][coupon]", String(cp.data?.id));
  } else {
    f.set("allow_promotion_codes", "true");     // any code she makes in Stripe later (WELCOME10 was dropped Dec 2 2026: the $10 profile reward is the welcome offer); never in an ad
  }
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY")}`, "Content-Type": "application/x-www-form-urlencoded",
      ...(inline ? { "Stripe-Version": INLINE_STRIPE_VERSION } : {}) },
    body: f,
  });
  const session = await res.json().catch(() => ({}));
  if (!res.ok || !(session.url || session.client_secret)) {
    console.error("stripe", session?.error ?? res.status);
    await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    await alertFailure(db, "A client couldn't reach the shop's payment step", `${email} tried to check out, but Stripe didn't open the payment page. Reach out to help them.\n\nTechnical detail: ${String(session?.error?.message ?? res.status).slice(0, 300)}`);
    return json({ reason: "payment_unavailable" }, 502);
  }
  await db.from("orders").update({ stripe_session: session.id }).eq("id", order.id);
  if (inline) return json({ client_secret: session.client_secret, inline: true });
  return json(session.client_secret && !session.url ? { client_secret: session.client_secret } : { url: session.url });
}
