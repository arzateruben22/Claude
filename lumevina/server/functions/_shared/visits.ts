// Lumevina — checking out a visit at the studio (functions/studio-book →
// checkout, and stripe-webhook when the client pays by link on their phone).
//
// What's due: the services done (Evelyn can change them at the visit),
// less a membership facial, members' 15% off the rest, a flash opening's
// 10%, a friend's $15, her own discount, the deposit already paid and any
// gift certificate or Glow Points; plus products from her shelf (members
// get their plan's shelf discount), plus the tip. Paid by the card on file,
// cash, or a link the client pays on their phone. Then: the visit is
// completed, products come off the shelf, points are earned on what was
// paid (not the tip), a friend's referral pays out, and the receipt goes out.

// deno-lint-ignore-file no-explicit-any
import { CATALOG } from "./catalog.ts";
import { esc, money, page, sendEmail } from "./mail.ts";
import { getContact, norm } from "./contacts.ts";
import { addPoints, balance, blocksCents, blocksUnder, earn, REFERRAL_BONUS } from "./points.ts";
import { covers, excluded, extrasFor, memberFor, PLANS } from "./membership.ts";
import { fmtWhen, names } from "./bookings.ts";
import { notifyOwner } from "./notify.ts";
import { productTax, taxRate } from "./tax.ts";
import { holidayOf, holidayOff } from "./holiday-book.ts";
import { FACIALS } from "./catalog.ts";
import { isHolidayBonus } from "./gifts.ts";
import { closeHolidayBonus } from "./holiday-gift.ts";
import { giftBonusUsable, isSkincare, laDay, skincarePct, skincareSale } from "./holiday.ts";

const FLASH_OFF = 0.10, REFERRAL_OFF_CENTS = 1500;

export type VisitInput = {
  services?: string[]; products?: { id: string; qty: number }[]; tip_cents?: number; discount_cents?: number;
  product_discount_cents?: number;   // the part of discount_cents that was on products (Studio knows it); sets the taxable amount
  gift_code?: string; points?: number;
};

export async function quoteVisit(db: any, b: any, input: VisitInput) {
  const email = norm(b.guest_email);
  const services = (input.services?.length ? input.services : b.services).map(String).filter((id: string) => CATALOG[id]).slice(0, 8);
  const lines: { label: string; cents: number }[] = [];
  let servicesCents = 0;
  for (const id of services) { lines.push({ label: CATALOG[id].name, cents: CATALOG[id].price_cents }); servicesCents += CATALOG[id].price_cents; }

  // a membership facial (its credit was used when it was booked)
  let m: any = null;
  if (b.membership_id) {
    const { data } = await db.from("memberships").select("*").eq("id", b.membership_id).maybeSingle();
    m = data;
  }
  const coveredId = m ? services.find((id: string) => covers(m, id)) : null;
  let svc = servicesCents;
  if (coveredId) { lines.push({ label: `Membership facial (${PLANS[m.plan].name})`, cents: -CATALOG[coveredId].price_cents }); svc -= CATALOG[coveredId].price_cents; }
  if (b.flash && svc > 0) {
    // one of This Week's Openings: the amount it was priced at when booked (older bookings: 10% off)
    const off = b.offer_id ? Math.min(svc, Number(b.offer_cents) || 0) : Math.round(svc * FLASH_OFF);
    if (off > 0) { lines.push({ label: b.offer_label ? `This week's opening, ${b.offer_label}` : "Flash opening, 10% off", cents: -off }); svc -= off; }
  }
  // the holiday special (Dec 2026): the price locked into the booking when it was made, even after the sale ended or the menu
  // changed. It is the visit's one promo, so nothing else is added on top (it was never given one when booking).
  const holidayCents = holidayOff(b, services);
  if (holidayCents > 0 && svc > 0) { const off = Math.min(svc, holidayCents); lines.push({ label: "Holiday special (price locked when you booked)", cents: -off }); svc -= off; }
  const holidayOn = holidayCents > 0;
  // the member's 15% is the visit's one discount: not with a flash time or another reward
  const memberExtras = !!coveredId && !b.flash && !holidayOn && (b.reward === "member" || b.reward == null);
  // the memberships' 15% on the rest of the visit (Glow Premium's upgrades are in its facial), never on ProCell or a medium-depth peel
  const procell = services.filter((id: string) => excluded(id)).reduce((a: number, id: string) => a + (CATALOG[id]?.price_cents ?? 0), 0);
  let extrasOn = false;
  if (memberExtras && svc > procell && extrasFor(m) > 0) { const off = Math.round((svc - procell) * extrasFor(m)); lines.push({ label: "Member 15% off the rest of the visit", cents: -off }); svc -= off; extrasOn = off > 0; }
  if (b.referral_code && svc > 0) { const off = Math.min(REFERRAL_OFF_CENTS, svc); lines.push({ label: `A friend's code (${b.referral_code})`, cents: -off }); svc -= off; }
  // the reward chosen when booking (one per visit)
  if ((b.reward === "welcome" || b.reward === "birthday") && b.reward_cents > 0 && svc > 0) {
    const off = Math.min(b.reward_cents, svc);
    lines.push({ label: b.reward === "welcome" ? "Welcome reward" : "Birthday treat: free add-on", cents: -off }); svc -= off;
  }

  // products from her shelf, members at their plan's discount
  const live = await memberFor(db, email);
  const rate = live && live.status !== "cancelled" ? PLANS[live.plan]?.retail ?? 0 : 0;
  const products: { id: string; name: string; qty: number; price_cents: number }[] = [];
  let memberShelf = false, holidaySale = 0, holidayRefused: string | null = null;
  let shelf = 0;
  const wanted = (input.products ?? []).filter((p) => p && p.id && Number(p.qty) > 0).slice(0, 12);
  if (wanted.length) {
    const { data: rows } = await db.from("products").select("id, name, brand, price_cents, category, kind").in("id", wanted.map((p) => String(p.id)));
    const skin: { cents: number; qty: number }[] = [];
    for (const p of wanted) {
      const r = (rows ?? []).find((x: any) => x.id === p.id);
      if (!r) continue;
      const qty = Math.min(20, Math.round(Number(p.qty)));
      products.push({ id: r.id, name: `${r.brand ? r.brand + " " : ""}${r.name}`, qty, price_cents: r.price_cents });
      lines.push({ label: `${r.name} × ${qty}`, cents: r.price_cents * qty });
      shelf += r.price_cents * qty;
      if (isSkincare(r.category, r.kind)) skin.push({ cents: r.price_cents, qty });
    }
    // Lumevina's First-Ever Holiday Sale (Dec 18–21, California time; _shared/holiday.ts), at the studio too (Evelyn, Dec 19
    // 2026): skincare 20% off, or 25% off all of it from $200 of skincare at regular price, by itself, ending by itself. It is
    // the visit's one promotion: it takes the member's skincare % (like online), and a discount typed at checkout or Glow
    // Points aren't added on top. A visit that already has one (an opening's price, the holiday facial special, a friend's
    // code, the welcome or birthday reward, points used when booking) keeps that one, and the quote says why.
    const skinBase = skin.reduce((a, x) => a + x.cents * x.qty, 0);
    const salePct = skinBase > 0 ? skincarePct(skinBase) : 0;
    // (Dec 20 2026) the holiday facial special doesn't keep a client from the skincare sale: the special is on the facial, the sale on
    // the skincare, so no item gets two discounts. Anything else on the visit (an opening's price, a friend's code, a reward) still does.
    const otherOnVisit = !!(b.flash || b.referral_code || !(b.reward == null || b.reward === "member"));
    if (salePct && !otherOnVisit) {
      const off = skin.reduce((a, x) => a + (x.cents - skincareSale(x.cents, salePct)) * x.qty, 0);
      if (off > 0) { lines.push({ label: `Holiday sale: ${salePct}% off skincare`, cents: -off }); shelf -= off; holidaySale = salePct; }
    } else if (salePct) holidayRefused = b.flash ? "this week's opening price" : b.referral_code ? "a friend's code"
      : b.reward === "welcome" ? "the welcome reward" : b.reward === "birthday" ? "the birthday treat" : b.reward === "points" ? "Glow Points used when booking" : "a reward used when booking";
    // the member skincare discount counts as a discount too: only when nothing else is on this visit
    if (!holidaySale && rate && shelf && !b.flash && !holidayOn && !b.referral_code && (b.reward == null || b.reward === "member") && !(Number(input.discount_cents) > 0) && !(Number(input.points) > 0)) {
      const off = Math.round(shelf * rate); lines.push({ label: `Member ${Math.round(rate * 100)}% off skincare`, cents: -off }); shelf -= off; memberShelf = true;
    }
  }

  let due = Math.max(0, svc) + shelf;
  /* ONE discount per visit, never stacked (Ruben, Dec 8 2026): when the client already has one on this visit (an opening's
     price, a friend's code, the welcome reward, the birthday treat or the member 15%), a discount typed at checkout isn't
     added on top; the quote says which one is already on, and Studio shows it. */
  const onVisit = b.flash ? (b.offer_label ? `This week's opening, ${b.offer_label}` : "the flash opening price")
    : holidayOn && holidaySale ? `the holiday special and the holiday sale (${holidaySale}% off skincare)`
    : holidayOn ? "the holiday special" : holidaySale ? `the holiday sale (${holidaySale}% off skincare)`
    : b.referral_code ? `a friend's code (${b.referral_code})` : b.reward === "welcome" && b.reward_cents > 0 ? "the welcome reward"
    : b.reward === "birthday" && b.reward_cents > 0 ? "the birthday treat" : extrasOn ? "the member 15% off" : "";
  const asked = Math.max(0, Math.round(Number(input.discount_cents) || 0));
  const discountRefused = asked > 0 && onVisit ? onVisit : "";
  const discount = discountRefused ? 0 : Math.min(due, asked);
  if (discount) { lines.push({ label: "Discount", cents: -discount }); due -= discount; }
  // sales tax on the products (not the treatments), at her rate, after the discount on them
  const rateNow = shelf > 0 ? await taxRate(db) : 0;
  const tax = productTax(rateNow, shelf, Math.max(0, svc) + shelf, discount, discount ? input.product_discount_cents : 0);
  if (tax) { lines.push({ label: `Sales tax (${Math.round(rateNow * 100000) / 1000}% on products)`, cents: tax }); due += tax; }
  const deposit = Math.min(due, b.deposit_cents ?? 0);
  if (deposit) { lines.push({ label: "Deposit already paid", cents: -deposit }); due -= deposit; }

  // a gift certificate: the one used when booking, or one shown at the visit
  let gift: { code: string; cents: number; kind: string } | null = null;
  let giftRefused: string | null = null, bonusUsed = false;
  const code = String(input.gift_code || (b.gift_code && !b.gift_applied_cents ? b.gift_code : "") || "").trim().toUpperCase();
  if (code && due > 0) {
    const { data: g } = await db.from("gift_cards").select("*").eq("code", code).maybeSingle();
    // the holiday $25 bonus (_shared/holiday-gift.ts) is a promotion, not a balance: only Jan 1–Mar 31 2027, only on a full-price facial
    // with no other discount, reward, points, membership benefit or promo price on the visit. Otherwise it isn't taken (and not spent).
    if (g && isHolidayBonus(g)) {
      const fullFacial = services.some((id: string) => FACIALS.includes(id) && id !== coveredId);
      const other = !!(b.flash || holidayOn || holidaySale || b.referral_code || (b.reward && b.reward !== "points") || discount > 0 || extrasOn || memberShelf || coveredId
        || (b.points_redeemed > 0) || Number(input.points) > 0);
      giftRefused = !giftBonusUsable(laDay()) ? "bonus_dates" : !fullFacial ? "bonus_facial" : other ? "bonus_combine" : null;
      bonusUsed = !giftRefused;
    }
    if (g && !giftRefused && g.status === "active" && g.balance_cents > 0) {
      const cents = g.kind === "service"
        ? (services.includes(g.service_id) ? Math.min(due, CATALOG[g.service_id]?.price_cents ?? 0) : 0)
        : Math.min(due, g.balance_cents);
      if (cents) { gift = { code, cents, kind: g.kind }; lines.push({ label: `Gift certificate ${code.slice(-4)}`, cents: -cents }); due -= cents; }
    }
  }

  // Glow Points, in blocks of 100 ($5; points from before Nov 30 2026 still $10), only when no
  // other reward or promo is on this visit (one per transaction)
  let points = 0;
  const promo = !!(b.flash || holidayOn || holidaySale || b.referral_code || (b.reward && b.reward !== "points") || discount || memberExtras || memberShelf || bonusUsed);
  if (Number(input.points) > 0 && due > 0 && !promo) {
    const use = await blocksUnder(db, email, Number(input.points), due);
    points = use.points;
    if (points) { lines.push({ label: `Glow Points (${points})`, cents: -use.cents }); due -= use.cents; }
  }
  const tip = Math.max(0, Math.min(100000, Math.round(Number(input.tip_cents) || 0)));
  return { services, products, lines, due_cents: due, tip_cents: tip, tax_cents: tax, charge_cents: due + tip, gift, points, member_covered: coveredId ?? null,
    full_price: !promo && !points && !(b.points_redeemed > 0),
    points_balance: await balance(db, email),
    points_value_cents: await blocksCents(db, email, Math.floor((await balance(db, email)) / 100)),
    promo_on_visit: promo, discount_refused: discountRefused || null, gift_refused: giftRefused,
    holiday_sale_pct: holidaySale || null, holiday_refused: holidayRefused,
    points_refused: Number(input.points) > 0 && holidaySale ? `the holiday sale (${holidaySale}% off skincare)` : null };
}

/** Records a paid visit and does everything that follows from it. */
export async function completeVisit(db: any, b: any, input: VisitInput, pay: { method: "card" | "cash" | "other" | "link" | "tap_app"; charge_id?: string | null; charged_cents?: number }) {
  const q = await quoteVisit(db, b, input);
  const email = norm(b.guest_email);
  const { data: claimed } = await db.from("bookings").update({
    status: "completed", completed_at: new Date().toISOString(), services: q.services,
    balance_paid_cents: q.due_cents, tip_cents: q.tip_cents,
    checkout: { lines: q.lines, products: q.products, method: pay.method, charge_id: pay.charge_id ?? null, gift: q.gift, points: q.points, charged_cents: pay.charged_cents ?? q.charge_cents },
  }).eq("id", b.id).in("status", ["held", "no_show"]).select("*");
  if (!claimed?.length) return { ok: false as const, reason: "status" };

  if (q.products.length) {
    const { error } = await db.rpc("take_stock", { p_items: q.products.map((p) => ({ id: p.id, qty: p.qty })) });
    if (error) console.error("take_stock", error);
  }
  if (q.gift) {
    const { error } = await db.rpc("redeem_gift", { p_code: q.gift.code, p_bill_cents: q.gift.cents, p_where: "studio", p_note: `Visit ${b.id}`, p_booking: b.id });
    if (error) console.error("gift", error);
    else await closeHolidayBonus(db, q.gift.code);   // the holiday $25 bonus is single use, whatever part of it the visit took
  }
  if (q.points) await addPoints(db, email, -q.points, "Used at the visit", { booking_id: b.id });
  const got = await earn(db, email, q.due_cents - (q.tax_cents || 0), { label: `Visit · ${names(q.services)}`, fullPrice: q.full_price, booking_id: b.id });

  // their record, and a friend's referral on their first completed visit
  const c = await getContact(db, email);
  if (c) {
    const patch: Record<string, unknown> = { visits: (c.visits ?? 0) + 1 };
    if (!c.last_visit || b.date > c.last_visit) patch.last_visit = b.date;
    if (c.referred_by && !c.referral_credited) {
      const { data: friend } = await db.from("contacts").select("email").eq("ref_code", c.referred_by).maybeSingle();
      if (friend) await addPoints(db, friend.email, REFERRAL_BONUS, `${b.guest_name || "A friend"}'s first visit (your link): $15 in points`, { booking_id: b.id });
      patch.referral_credited = true;
    }
    await db.from("contacts").update(patch).eq("email", email);
  }

  // the receipt
  const rows = q.lines.map((l) => `<tr><td style="padding:5px 0;border-bottom:1px solid #D8D4CD">${esc(l.label)}</td><td style="padding:5px 0;border-bottom:1px solid #D8D4CD;text-align:right">${l.cents < 0 ? "−" : ""}${money(Math.abs(l.cents))}</td></tr>`).join("");
  const tipRow = q.tip_cents ? `<tr><td style="padding:5px 0">Tip</td><td style="padding:5px 0;text-align:right">${money(q.tip_cents)}</td></tr>` : "";
  const paidWith = pay.method === "card" ? `Charged to ${esc(b.card_label ?? "your card on file")}` : pay.method === "link" ? "Paid on your phone" : pay.method === "tap_app" ? "Paid with Tap to Pay" : pay.method === "cash" ? "Paid in cash" : "Paid at the studio";
  await sendEmail(email, "Your Lumevina Aesthetics Spa receipt", page(`Thank you${b.guest_name ? ", " + String(b.guest_name).split(" ")[0] : ""}.`,
    `<p style="font-size:14px;color:#6B625A">${esc(fmtWhen(b.date, b.start_min))}</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:15px">${rows}${tipRow}<tr><td style="padding:10px 0;font-weight:700">Total</td><td style="padding:10px 0;font-weight:700;text-align:right">${money(q.charge_cents)}</td></tr></table>` +
    `<p style="font-size:14px">${paidWith}.${got.points ? ` ✦ ${got.points} Glow Points earned.` : ""}</p>`), Deno.env.get("OWNER_EMAIL") ?? undefined);
  // Evelyn, for every checkout at the studio (a pay link tells her from the Stripe webhook, "Visit paid")
  if (pay.method !== "link") {
    const HOW: Record<string, string> = { card: "card on file", tap_app: "Tap to Pay", cash: "cash", other: "paid another way", link: "pay link" };
    await notifyOwner(db, { kind: "booking", email: true, url: "dashboard.html#appointments",
      title: `Checked out: ${b.guest_name || email} · ${money(pay.charged_cents ?? q.charge_cents)}`,
      body: `${names(q.services)}. ${HOW[pay.method] ?? pay.method}${q.tip_cents ? `, with a ${money(q.tip_cents)} tip` : ""}.` }).catch((e) => console.error("notify", e));
  }
  return { ok: true as const, quote: q, points: got.points };
}
