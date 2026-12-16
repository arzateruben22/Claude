// Lumevina — finishing a shop order once Stripe says it's paid (called from
// stripe-webhook), or a sale at the studio once Evelyn records it (_shared/
// sales.ts, orders.source "studio"). In one pass: mark it paid with the real
// totals, take the stock off, issue and email any gift certificates, put a
// shipped order on the Shipping list, email the receipt, land the Glow
// Points, and tell Evelyn (order + low stock).
// Safe to run twice: only the first delivery of an event claims the order.

// deno-lint-ignore-file no-explicit-any
import { issueGift } from "./gifts.ts";
import { GIFT_BONUS_LABEL, giftBonusCents } from "./promos.ts";
import { consultPaid, isConsultItem } from "./consults.ts";
import { esc, infoBox, money, page, sendEmail } from "./mail.ts";
import { pickupBlock, shortLabel } from "./pickup.ts";
import { notifyOwner } from "./notify.ts";
import { earn, useReward } from "./points.ts";
import { upsertContact } from "./contacts.ts";
import { EXPRESS_EMAIL } from "./fulfillment.ts";
import { HSA_NOTE, hsaItems, isHsa } from "./hsa.ts";

// a line's way to them (create-checkout sets it; older orders have none): pickup, spa or drop
const fulfillOf = (o: any, i: any) => i.fulfill ?? (o.delivery === "pickup" ? "pickup" : "spa");

const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

const addressOf = (s: any) => {
  const d = s.collected_information?.shipping_details ?? s.shipping_details ?? null;
  const a = d?.address;
  if (!a) return null;
  return { name: d.name ?? "", street: a.line1 ?? "", apt: a.line2 ?? "", city: a.city ?? "", state: a.state ?? "", zip: a.postal_code ?? "" };
};

// live shipping was priced for the ZIP typed in the cart (create-checkout → metadata.ship_zip); if Stripe's page got a different
// one, Evelyn hears it with the order, so she can check the postage before buying the label
const zipNote = (s: any, address: { zip: string } | null) => {
  const quoted = String(s?.metadata?.ship_zip ?? ""), got = String(address?.zip ?? "").slice(0, 5);
  return quoted && got && quoted !== got ? ` Shipping was priced for ZIP ${quoted}, but the address is in ${got}: check the postage before buying the label.` : "";
};

// two business days from now, for the Shipping list
const shipBy = () => {
  const d = new Date();
  for (let added = 0; added < 2;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) added++; }
  return d.toISOString();
};

// a business-day date from now, written for an email: "Tue, Dec 8" (Pacific time, weekends skipped)
const bizDay = (n: number) => {
  const d = new Date();
  for (let added = 0; added < n;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) added++; }
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
};
// the estimate for what ships from the spa: packed within 2 business days, then about 2–5 business days in the mail
const shipEstimate = () => `It ships from the spa by ${bizDay(2)}, and most orders arrive between ${bizDay(4)} and ${bizDay(7)}. That's an estimate: the tracking number comes by email when it ships.`;

const today = () => new Date().toISOString().slice(0, 10);

/** The certificate email: to the recipient, or to the buyer when it's theirs to hand over. */
export async function emailGift(card: { code: string; amount_cents: number; recipient_name: string | null; recipient_email: string | null; buyer_email: string | null; message: string | null; deliver_to_buyer: boolean; kind?: string; label?: string | null }, fromName: string, bonus = false) {
  const to = card.deliver_to_buyer ? card.buyer_email : card.recipient_email;
  if (!to) return false;
  const hi = card.recipient_name ? `Hi ${esc(card.recipient_name)},` : "Hi,";
  const body =
    `<p style="font-size:15px;line-height:1.5">${hi}</p>` +
    `<p style="font-size:15px;line-height:1.5">${bonus ? "Thank you for giving the gift of glow this season. Here's a little something for you: a holiday bonus certificate, to use on your own visit between January 1 and March 31, 2027."
      : card.deliver_to_buyer ? "Here's the gift certificate you bought, ready to give." : `${esc(fromName || "Someone")} sent you a gift of glow.`}</p>` +
    (card.message ? `<p style="font-size:15px;line-height:1.5;padding:12px 14px;background:#fff;border-left:2px solid #9A8E82;border-radius:0 8px 8px 0">${esc(card.message)}</p>` : "") +
    // the certificate itself: the same sandy pearl as the one on the website
    `<div style="margin:18px 0 16px;padding:18px 20px;background:#F2E2D9;border:1px solid #E6CDBF;border-radius:16px">` +
    `<p style="margin:0 0 6px;font-size:13px;color:#403D39">Certificate</p>` +
    `<p style="margin:0;font-size:24px;font-weight:700;letter-spacing:.06em">${esc(card.code)}</p>` +
    `<p style="margin:4px 0 0;font-size:15px">${card.kind === "service" ? `One ${esc(card.label ?? "treatment")}, on the house` : `${money(card.amount_cents)} toward any treatment`}.</p>` +
    `</div>` +
    `<p style="font-size:14px;line-height:1.5;color:#403D39">Book your visit${site() ? ` at <a href="${esc(site())}#services" style="color:#171717">${esc(site().replace(/^https?:\/\//, ""))}</a>` : ""}, and show this code at your visit. Anything left stays on it for next time; if the visit costs more, you pay only the difference.</p>`;
  return sendEmail(to, bonus ? "Your holiday bonus from Lumevina Aesthetics Spa" : card.deliver_to_buyer ? "Your Lumevina Aesthetics Spa gift certificate" : "A gift for you from Lumevina Aesthetics Spa", page(bonus ? "A thank-you from us" : "A gift of glow", body));
}

export async function fulfillOrder(db: any, session: any): Promise<string> {
  const id = session.metadata?.order_id;
  if (!id) return "no order";
  const { data: order } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  if (!order) return "unknown order";
  if (order.status !== "pending") return "already handled";
  // started from the express button before an email was typed: the wallet's email is the order's
  if (order.email === EXPRESS_EMAIL) {
    const real = String(session.customer_details?.email ?? session.customer_email ?? "").toLowerCase().trim();
    if (real) { order.email = real; await db.from("orders").update({ email: real }).eq("id", id); }
  }

  const address = order.delivery === "ship" ? addressOf(session) : null;
  const name = address?.name || session.customer_details?.name || order.name || "";
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  const shipping = session.total_details?.amount_shipping ?? order.shipping_cents;
  // Stripe Tax's amount online; a studio sale's own tax (in its total) when it's paid by pay link
  const tax = session.total_details?.amount_tax || order.tax_cents || 0;
  const total = session.amount_total ?? order.subtotal_cents + shipping;

  // claim it: only one delivery of the event gets past this
  const { data: claimed } = await db.from("orders").update({
    status: "paid", paid_at: new Date().toISOString(), total_cents: total, tax_cents: tax, shipping_cents: shipping,
    address, name: name || null, stripe_payment_intent: pi,
  }).eq("id", id).eq("status", "pending").select("id");
  if (!claimed?.length) return "already handled";

  // the shelf: only what leaves her shelf comes off the count (the supplier ships the drop-shipped lines)
  let low: any[] = [];
  const shelf = order.items.filter((i: any) => !i.kind);                 // a studio sale also lists a treatment, a discount or a tip as items
  const fromShelf = shelf.filter((i: any) => fulfillOf(order, i) !== "drop");
  const dropped = shelf.filter((i: any) => fulfillOf(order, i) === "drop" && !isConsultItem(i.id));
  if (fromShelf.length) {
    const { data, error } = await db.rpc("take_stock", { p_items: fromShelf.map((i: any) => ({ id: i.id, qty: i.qty })) });
    if (error) console.error("take_stock", error);
    low = (data ?? []).filter((r: any) => r.low);
  }

  // gift certificates: issued now, emailed now or on their send date (studio-digest sends the dated ones)
  const codes: string[] = [];
  for (const g of order.gifts) {
    try {
      const card = await issueGift(db, {
        amountCents: g.amount_cents, recipientName: g.recipient_name, recipientEmail: g.recipient_email,
        buyerEmail: order.email, message: g.message, deliverToBuyer: g.to_buyer, sendDate: g.send_date, source: "sale", paymentIntent: pi ?? undefined,
        ...(g.service_id ? { kind: "service" as const, serviceId: g.service_id, label: g.label } : {}),
      });
      codes.push(card.code);
      if (!card.send_date || card.send_date <= today()) {
        if (await emailGift(card, name)) await db.from("gift_cards").update({ delivered_at: new Date().toISOString() }).eq("code", card.code);
      }
    } catch (e) { console.error("gift", e); }
  }
  // the holiday bonus (Dec 2026, ./promos.ts): $200+ in certificates bought online by Dec 31 brings the buyer a $25
  // certificate of their own. Once per order: only the delivery that claimed the order above gets here, and a bonus
  // already on this payment is never issued again.
  let bonusCode: string | null = null;
  const giftTotal = order.gifts.reduce((s: number, g: any) => s + Number(g.amount_cents || 0), 0);
  const bonusCents = order.source === "studio" ? 0 : giftBonusCents(giftTotal, order.created_at);
  if (bonusCents && codes.length) {
    try {
      const { data: had } = pi ? await db.from("gift_cards").select("code").eq("stripe_payment_intent", pi).eq("label", GIFT_BONUS_LABEL).limit(1) : { data: [] };
      if (!had?.length) {
        const card = await issueGift(db, {
          amountCents: bonusCents, recipientName: name || undefined, recipientEmail: order.email, buyerEmail: order.email,
          deliverToBuyer: true, source: "sale", paymentIntent: pi ?? undefined, label: GIFT_BONUS_LABEL,
        });
        bonusCode = card.code;
        if (await emailGift(card, name, true)) await db.from("gift_cards").update({ delivered_at: new Date().toISOString() }).eq("code", card.code);
      }
    } catch (e) { console.error("gift bonus", e); }
  }
  if (codes.length) await db.from("orders").update({ gift_codes: bonusCode ? [...codes, bonusCode] : codes }).eq("id", id);

  // the Personalized Skin Consultation: its row, the client's "what happens next", Evelyn's phone
  const consult = order.items.some((i: any) => isConsultItem(i.id));
  if (consult) await consultPaid(db, order, name).catch((e: unknown) => console.error("consult", e));

  // signed in and asked to: the address on their profile for next time (Stripe keeps it on their customer too)
  if (order.save_address && address) await db.from("contacts").update({ ship_address: address }).eq("email", order.email);

  // shipping list (dashboard → Shipping): what she packs, from her shelf
  const toPack = order.items.filter((i: any) => !i.kind && fulfillOf(order, i) === "spa" && !isConsultItem(i.id));
  if (order.delivery === "ship" && address && toPack.length) {
    const count = toPack.reduce((s: number, i: any) => s + i.qty, 0);
    const { error } = await db.from("shipments").insert({
      order_ref: pi ?? id, source: "shop", client_id: order.client_id, name: name || order.email, email: order.email,
      street: address.street, apt: address.apt || null, city: address.city, state: address.state, zip: address.zip,
      items: toPack.map((i: any) => ({ id: i.id, name: i.name, qty: i.qty })),
      package: count > 3 ? "small" : "mailer", weight_oz: Math.max(4, count * 6),
      charged_cents: shipping, est_cents: 900, ship_by: shipBy(),
    });
    if (error) console.error("shipment", error);
  }

  // the receipt
  const lines = [
    ...order.items.map((i: any) => [(i.kind ? i.name : `${i.name} × ${i.qty}`) + (!i.kind && isHsa(i.id) ? " · HSA/FSA eligible*" : ""), (i.price_cents < 0 ? "−" : "") + money(Math.abs(i.price_cents * i.qty))]),
    ...order.gifts.map((g: any, k: number) => [`Gift certificate${g.recipient_name ? " for " + g.recipient_name : ""}${codes[k] && g.to_buyer ? " · " + codes[k] : ""}`, money(g.amount_cents)]),
    ...(bonusCode ? [[`Holiday bonus certificate for you, ${money(bonusCents)} (Jan 1 – Mar 31, 2027) · ${bonusCode}`, "Free"]] : []),
    ...(order.delivery === "ship" ? [["Shipping", shipping ? money(shipping) : "Free"]] : []),
    ...(order.delivery === "pickup" ? [["Free local pickup", "Free"]] : []),
    ...(tax ? [["Sales tax", money(tax)]] : []),
  ];
  const table = `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px;line-height:1.4">` +
    lines.map(([a, b]) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #E7E4DE;vertical-align:top">${esc(a)}</td><td style="padding:10px 0;border-bottom:1px solid #E7E4DE;text-align:right;white-space:nowrap;vertical-align:top">${esc(b)}</td></tr>`).join("") +
    `<tr><td style="padding:14px 0 0;font-family:'Cormorant Garamond',Georgia,serif;font-size:21px">Total</td><td style="padding:14px 0 0;text-align:right;font-family:'Cormorant Garamond',Georgia,serif;font-size:21px;white-space:nowrap">${money(total)}</td></tr></table>`;
  // HSA/FSA: the lines that may be eligible, totalled, with the plan-decides note (functions/_shared/hsa.ts)
  const hsa = hsaItems(order.items);
  const hsaBlock = hsa.cents > 0
    ? `<p style="font-size:14px;line-height:1.5;margin:14px 0 0;padding:12px 14px;border:1px solid #E7E4DE;border-radius:10px;color:#403D39">` +
      `<strong style="color:#171717">HSA/FSA eligible items*: ${esc(money(hsa.cents))}</strong><br>${esc(HSA_NOTE)}</p>`
    : "";
  const studio = order.source === "studio";
  const next = studio ? `Bought at the studio with Evelyn${session.paid_how === "card" ? ", charged to the card on file" : session.paid_how === "cash" ? ", paid in cash" : session.paid_how === "link" ? ", paid on your phone" : session.paid_how === "tap_app" ? ", paid with Tap to Pay" : ""}.`
    : order.delivery === "ship" ? (dropped.length && dropped.length < shelf.length ? "Part of it ships from the spa by " + bizDay(2) + ", most arriving between " + bizDay(4) + " and " + bizDay(7) + " (an estimate), and part straight from the supplier; each tracking number comes by email."
      : dropped.length ? "It ships straight to you from the supplier, and the tracking number comes by email as soon as it's on its way."
      : shipEstimate())
    : order.delivery === "pickup" ? ""
    : consult ? "I message you within two business days to set your consultation, online or at the studio; the details are in the next email."
    : order.gifts.some((g: any) => !g.to_buyer) ? "Each certificate is emailed to its recipient (on the date you chose, if you picked one)." : "";
  const track = shelf.length && !studio ? ` Ask Lumevina on the website${site() ? ` (<a href="${esc(site())}" style="color:#171717">${esc(site().replace(/^https?:\/\//, ""))}</a>)` : ""} can tell you where it is any time with this number and your email.` : "";
  // the shelf products, back in the bag in one tap next time (js/cart.js reads ?reorder=; Buy again in My Profile does the same signed in)
  const shelfIds = shelf.map((i: any) => i.id).filter((id: string) => !isConsultItem(id));
  const again = shelfIds.length && site() ? `<p style="font-size:14px;line-height:1.5;margin-top:14px;color:#403D39">Running low later? <a href="${esc(site())}/?reorder=${encodeURIComponent(shelfIds.join(","))}#shop" style="color:#171717">Put these back in your bag</a> in one tap, or sign in and open Buy again under My Profile.</p>` : "";
  // pickup: when and where, in Evelyn's words, with "Change pickup time" (functions/_shared/pickup.ts)
  const pickup = !studio && order.delivery === "pickup" ? (pickupBlock(order) || infoBox("Pickup",
    `<p style="margin:0">We'll email you as soon as your order is ready at the front desk.</p>`)) : "";
  await sendEmail(order.email, studio ? "Your Lumevina Aesthetics Spa receipt" : `Your Lumevina Aesthetics Spa order ${order.ref}`, page(`Thank you${name ? ", " + name.split(" ")[0] : ""}!`,
    `<p style="margin:0 0 14px;font-size:13px;letter-spacing:.04em;color:#6B625A">Order number <strong style="color:#171717">${esc(order.ref)}</strong></p>` + table + hsaBlock + pickup +
    (next || track ? `<p style="font-size:15px;line-height:1.55;margin:18px 0 0">${esc(next)}${next ? " " : ""}${track.trim()}</p>` : "") + again));

  // Glow Points on full-price skincare and treatments (not gift certificates, shipping or tax; none when the
  // order used a reward or a promo code), the reward it used, and her client list
  await upsertContact(db, { email: order.email, name: name || undefined });
  if (order.reward) await useReward(db, order.email, order.reward);
  const itemsCents = (order.items ?? []).reduce((s: number, i: any) => s + (Number(i.price_cents) || 0) * (Number(i.qty) || 0), 0);
  const promo = !!order.reward || (session.total_details?.amount_discount ?? 0) > 0;
  const earned = itemsCents > 0
    ? await earn(db, order.email, itemsCents, { label: studio ? "At the studio" : "Shop order", fullPrice: !promo, order_id: order.id }).catch((e) => { console.error("points", e); return null; })
    : null;
  if (earned?.points) console.log(JSON.stringify({ order: order.id, points: earned.points }));

  // Evelyn
  const what = [...order.items.filter((i: any) => i.kind !== "adjust").map((i: any) => i.kind ? i.name : `${i.qty} × ${i.name}`), ...order.gifts.map((g: any) => `gift certificate ${money(g.amount_cents)}`)].join(", ");
  if (!studio) await notifyOwner(db, {
    kind: order.gifts.length && !order.items.length ? "gift" : "order",
    title: `New order ${order.ref}: ${money(total)}`,
    body: `${name || order.email}: ${what}. ${dropped.length ? "Drop ship: order " + dropped.map((i: any) => i.qty + " × " + i.name).join(", ") + " from the supplier. " : ""}${order.delivery === "ship" ? "Ship by " + new Date(shipBy()).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + "." : order.delivery === "pickup" ? "Pickup at the front desk: " + (shortLabel(order.pickup_day, order.pickup_window) || "time to set") + "." : ""}${zipNote(session, address)}`,
    url: "dashboard.html#orders-card", email: true,
  });
  if (studio) await notifyOwner(db, { kind: "order", email: true, url: "dashboard.html#orders",
    title: `Studio sale ${order.ref}: ${money(total)}`, body: `${name || order.email}: ${what}.` }).catch((e) => console.error("notify", e));
  for (const l of low) {
    await notifyOwner(db, { kind: "low_stock", title: `Low stock: ${l.name}`, body: l.stock === 0 ? "Sold out on the website now." : `${l.stock} left.`, url: "dashboard.html#inventory" });
  }
  return studio ? "sold" : "paid";
}

export async function cancelOrder(db: any, session: any) {
  const id = session.metadata?.order_id;
  if (id) await db.from("orders").update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
}
