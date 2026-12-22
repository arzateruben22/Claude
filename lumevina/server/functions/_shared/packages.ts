// Lumevina — one order, several packages (Evelyn, Dec 22 2026: "half the items will be drop shipped and the other half will be sold
// from her inventory... she wants to select and send tracking info for each package").
//
// Each line on a shipped order says who ships it (fulfill: "spa" her shelf, "drop" the supplier), and, once it goes out, which package
// it was in:  ship: { p, tracking, carrier, at }.  Lines with the same p are one package. A line's own step ("packed", "ordered") is
// kept on it too. The order's fulfill_status follows from its lines: "shipped" only once every line has gone out.
//
// Everything lives in orders.items, so there's no new table or column. Evelyn's Orders card (js/studio-orders.js) and her Shipping card
// both go through here, so her packing list (shipments), her count and the client's emails stay in step.
// Prices, tax and the total are never touched: money goes back with Refund.

// deno-lint-ignore-file no-explicit-any
import { isConsultItem } from "./consults.ts";
import { orderKind } from "./fulfillment.ts";
import { button, esc, page, sendEmail } from "./mail.ts";

export const CARRIERS = ["USPS", "UPS", "FedEx", "Other"];
export const cleanTracking = (v: unknown) => String(v ?? "").replace(/\s+/g, "").slice(0, 60);
export const trackingLink = (t: string, carrier: string | null) =>
  carrier === "UPS" ? `https://www.ups.com/track?tracknum=${encodeURIComponent(t)}`
  : carrier === "FedEx" ? `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(t)}`
  : carrier === "Other" ? "" : `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(t)}`;

const now = () => new Date().toISOString();
const shipRef = (o: any) => String(o.stripe_payment_intent ?? o.id);
const physical = (i: any) => !i.kind && i.fulfill !== "none" && !isConsultItem(i.id);
/** A line that goes by mail (her shelf or the supplier). */
export const mails = (i: any) => physical(i) && (i.fulfill === "spa" || i.fulfill === "drop");
const waiting = (i: any) => mails(i) && !i.ship;
export const keyOf = (i: any) => `${i.fulfill}:${i.id}`;
const label = (i: any) => `${i.qty} × ${i.name}`;

/** The order's lines with who ships each filled in. Orders sent before packages existed read as one package. */
export function linesOf(o: any): any[] {
  const lines = (o.items ?? []).map((i: any) => physical(i) ? { ...i, fulfill: i.fulfill ?? (o.delivery === "pickup" ? "pickup" : "spa") } : { ...i });
  if (o.delivery !== "ship" || lines.some((i: any) => i.ship || i.step)) return lines;
  const s = o.fulfill_status;
  if (s === "shipped" || s === "delivered") {
    const at = [...(o.status_history ?? [])].reverse().find((h: any) => h?.status === "shipped")?.at ?? o.paid_at ?? now();
    for (const i of lines) if (mails(i)) i.ship = { p: "1", tracking: o.tracking ?? "", carrier: o.carrier ?? null, at };
  } else if (s === "ordered" || s === "packed") for (const i of lines) if (mails(i) && i.fulfill === (s === "ordered" ? "drop" : "spa")) i.step = s;
  return lines;
}

/** The packages already sent, oldest first. */
export function packagesOf(o: any): { p: string; tracking: string; carrier: string | null; at: string; items: any[] }[] {
  const m = new Map<string, any>();
  for (const i of linesOf(o)) if (i.ship) { if (!m.has(i.ship.p)) m.set(i.ship.p, { ...i.ship, items: [] }); m.get(i.ship.p).items.push(i); }
  return [...m.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
/** What still has to go out. */
export const leftOf = (o: any): any[] => o.delivery === "ship" ? linesOf(o).filter(waiting) : [];

const statusFrom = (lines: any[]) => {
  const left = lines.filter(waiting);
  if (!left.length) return "shipped";
  if (!left.every((i) => i.step)) return "new";
  return left.some((i) => i.fulfill === "drop") ? "ordered" : "packed";
};

async function save(db: any, o: any, lines: any[], event: any, more: any = {}) {
  const sent = lines.filter((i) => i.ship).map((i) => i.ship).sort((a, b) => String(a.at).localeCompare(String(b.at))).at(-1);
  const patch: any = { items: lines, fulfillment: orderKind(lines.filter(physical)), status_history: [...(o.status_history ?? []), { at: now(), ...event }],
    ...((more.delivery ?? o.delivery) === "ship" ? { fulfill_status: statusFrom(lines), tracking: sent?.tracking || null, carrier: sent?.carrier ?? null } : {}), ...more };
  const { data, error } = await db.from("orders").update(patch).eq("id", o.id).select("*").single();
  if (error) throw error;
  return data;
}

const shipBy = () => { const d = new Date(); for (let n = 0; n < 2;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n++; } return d.toISOString(); };
const forList = (lines: any[]) => lines.map((i) => ({ id: i.id, name: i.name, qty: i.qty }));

/** Her packing list follows the order: exactly the shelf lines that haven't gone out. */
async function syncShipping(db: any, o: any) {
  const ref = shipRef(o), left = leftOf(o).filter((i) => i.fulfill === "spa"), a = o.address;
  const { data } = await db.from("shipments").select("*").eq("order_ref", ref);
  const all: any[] = data ?? [], open = all.filter((r) => r.status === "to_ship");
  if (!left.length || !a) { for (const r of open) await db.from("shipments").delete().eq("id", r.id).eq("status", "to_ship"); return; }
  const count = left.reduce((s, i) => s + i.qty, 0), items = forList(left);
  const size = { package: count > 3 ? "small" : "mailer", weight_oz: Math.max(4, count * 6) };
  const to = { name: a.name || o.name || o.email, street: a.street, apt: a.apt || null, city: a.city, state: a.state, zip: a.zip };
  if (open.length) {
    const same = JSON.stringify(forList(open[0].items ?? [])) === JSON.stringify(items);
    await db.from("shipments").update({ ...to, ...(same ? {} : { items, ...size }) }).eq("id", open[0].id);
    for (const r of open.slice(1)) await db.from("shipments").delete().eq("id", r.id).eq("status", "to_ship");
    return;
  }
  const { error } = await db.from("shipments").insert({ order_ref: ref, source: "shop", status: "to_ship", client_id: o.client_id ?? null, email: o.email, ...to, items, ...size,
    charged_cents: all.length ? 0 : o.shipping_cents ?? 0, est_cents: 900, ship_by: shipBy() });
  if (error) throw error;
}

const orderNo = (o: any) => `<p style="margin:0 0 12px;font-size:13px;color:#6B625A">Order number <strong style="color:#171717">${esc(o.ref)}</strong></p>`;
const P = (h: string) => `<p style="font-size:15px;line-height:1.55">${h}</p>`;
const list = (lines: any[]) => `<ul style="font-size:15px;line-height:1.6;margin:0 0 14px;padding-left:20px">${lines.map((i) => `<li>${esc(label(i))}</li>`).join("")}</ul>`;

/** The client's email for one package: what's in it, its tracking, and what's still to come. */
async function emailPackage(o: any, p: { tracking: string; carrier: string | null; items: any[] }, fixed = false) {
  const left = leftOf(o), several = left.length > 0 || packagesOf(o).length > 1, first = String(o.name ?? "").split(" ")[0];
  const link = trackingLink(p.tracking, p.carrier);
  const subject = fixed ? `New tracking number for your order ${o.ref}` : left.length ? `Part of your order ${o.ref} has shipped` : several ? `The rest of your order ${o.ref} has shipped` : `Your order ${o.ref} has shipped`;
  const body = orderNo(o) +
    P(`${fixed ? "Here's the corrected tracking number for your package." : several ? "This package shipped" : "Your order shipped"}${!fixed ? (p.carrier && p.carrier !== "Other" ? " by " + p.carrier : "") + "." : ""} Tracking number: <strong>${esc(p.tracking)}</strong>`) +
    (several ? P("In this package:") + list(p.items) : "") + (link ? button(link, "Track your package") : "") +
    (left.length ? `<div style="margin-top:18px">` + P("Still on its way to you, in a separate package. You'll get its tracking number by email too:") + list(left) + `</div>` : "");
  return await sendEmail(o.email, subject, page(fixed ? "Your new tracking number" : `It's on its way${first ? ", " + esc(first) : ""}`, body)).catch(() => false);
}

type Bad = { ok: false; reason: string; [k: string]: unknown };
const bad = (reason: string, more: any = {}): Bad => ({ ok: false, reason, ...more });
const closed = (o: any) => o.status === "refunded" || o.fulfill_status === "cancelled";

/** One package goes out: the lines in it (null: everything left), its tracking, the client's email. */
export async function sendPackage(db: any, o: any, keys: string[] | null, tracking: string, carrier: string | null, label_: { row?: string; postage_cents?: number | null; supplies_cents?: number | null } = {}) {
  if (closed(o)) return bad("closed");
  if (o.delivery !== "ship") return bad("not_shipped");
  if (!tracking) return bad("tracking");
  const lines = linesOf(o), going = lines.filter((i) => waiting(i) && (!keys || keys.includes(keyOf(i))));
  if (!going.length) return bad("nothing");
  const at = now(), p = crypto.randomUUID().slice(0, 8);
  for (const i of going) { i.ship = { p, tracking, carrier, at }; delete i.step; }
  const part = lines.some(waiting);
  const after = await save(db, o, lines, { status: "shipped", tracking, carrier, ...(part ? { part: true } : {}), items: going.map(label) });
  // her packing list: this package's row is done, and whatever is left on her shelf stays on the list
  const shelf = going.filter((i) => i.fulfill === "spa");
  if (shelf.length) {
    const { data } = await db.from("shipments").select("*").eq("order_ref", shipRef(o)).eq("status", "to_ship");
    const row = (data ?? []).find((r: any) => r.id === label_.row) ?? (data ?? [])[0];
    if (row) await db.from("shipments").update({ status: "shipped", shipped_at: at, tracking, carrier: carrier === "UPS" ? "UPS" : "USPS", items: forList(shelf),
      ...(label_.postage_cents != null ? { postage_cents: label_.postage_cents } : {}), ...(label_.supplies_cents != null ? { supplies_cents: label_.supplies_cents } : {}) }).eq("id", row.id);
  }
  await syncShipping(db, after);
  return { ok: true as const, order: after, part, emailed: await emailPackage(after, { tracking, carrier, items: going }) };
}

/** Sent with the wrong number: fix it, and (unless she says not to) email the client the right one. */
export async function fixPackage(db: any, o: any, p: string, tracking: string, carrier: string | null, tell: boolean) {
  if (!tracking) return bad("tracking");
  const lines = linesOf(o), mine = lines.filter((i) => i.ship?.p === p);
  if (!mine.length) return bad("nothing");
  const old = mine[0].ship.tracking;
  for (const i of mine) i.ship = { ...i.ship, tracking, carrier };
  const after = await save(db, o, lines, { status: "edited", what: "tracking corrected", tracking, carrier }, { fulfill_status: o.fulfill_status });
  if (old && mine.some((i) => i.fulfill === "spa")) await db.from("shipments").update({ tracking, carrier: carrier === "UPS" ? "UPS" : "USPS" }).eq("order_ref", shipRef(o)).eq("tracking", old);
  return { ok: true as const, order: after, emailed: tell ? await emailPackage(after, { tracking, carrier, items: mine }, true) : false };
}

/** Marked sent by mistake: the package's lines are waiting again (the client isn't emailed). */
export async function undoPackage(db: any, o: any, p: string) {
  const lines = linesOf(o), mine = lines.filter((i) => i.ship?.p === p);
  if (!mine.length) return bad("nothing");
  const old = mine[0].ship.tracking;
  for (const i of mine) delete i.ship;
  // a line split across packages comes back together
  const after = await save(db, o, together(lines), { status: "edited", what: "package undone" });
  if (mine.some((i) => i.fulfill === "spa")) {
    let q = db.from("shipments").update({ status: "to_ship", shipped_at: null, tracking: null, carrier: null, postage_cents: null, supplies_cents: null }).eq("order_ref", shipRef(o));
    q = old ? q.eq("tracking", old) : q.eq("status", "shipped");
    await q;
  }
  await syncShipping(db, after);
  return { ok: true as const, order: after };
}

/** Packed (her shelf) or ordered (the supplier): a step on the lines, no email. */
export async function markStep(db: any, o: any, keys: string[] | null, step: "packed" | "ordered") {
  if (closed(o)) return bad("closed");
  const lines = linesOf(o), mine = lines.filter((i) => waiting(i) && i.fulfill === (step === "ordered" ? "drop" : "spa") && (!keys || keys.includes(keyOf(i))));
  if (!mine.length) return bad("nothing");
  for (const i of mine) i.step = step;
  return { ok: true as const, order: await save(db, o, lines, { status: step, ...(lines.some((i) => waiting(i) && !i.step) ? { part: true } : {}), items: mine.map(label) }) };
}

const tookOf = (i: any) => i.took ?? i.qty;   // how many really came off her count (fewer when it said 0)
/** Lines of the same product, waiting, with the same shipper: one line again. */
function together(lines: any[]) {
  const out: any[] = [];
  for (const i of lines) {
    const had = waiting(i) && out.find((x) => waiting(x) && keyOf(x) === keyOf(i) && x.price_cents === i.price_cents && x.base_cents === i.base_cents);
    if (!had) { out.push(i); continue; }
    if (i.fulfill === "spa") had.took = tookOf(had) + tookOf(i);
    had.qty += i.qty;
    if (had.step !== i.step) delete had.step;
  }
  return out;
}

const US = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" ");
export function cleanAddress(v: any, name: string) {
  const s = (x: unknown, n = 120) => String(x ?? "").trim().replace(/\s+/g, " ").slice(0, n);
  const a = { name: s(v?.name) || name, street: s(v?.street), apt: s(v?.apt, 60), city: s(v?.city, 80), state: s(v?.state, 20).toUpperCase(), zip: s(v?.zip, 10) };
  const wrong = a.street.length < 4 ? "street" : a.city.length < 2 ? "city" : !US.includes(a.state) ? "state" : !/^\d{5}(-\d{4})?$/.test(a.zip) ? "zip" : "";
  return { a, wrong };
}

/** Edit order: who ships each product that hasn't gone out ({ id: how many from her shelf }), the address, or mail ↔ pickup. */
export async function editOrder(db: any, o: any, input: { shelf?: Record<string, number>; address?: any; delivery?: string }) {
  if (closed(o)) return bad("closed");
  if (o.delivery !== "ship" && o.delivery !== "pickup") return bad("not_shipped");
  let lines = linesOf(o);
  const more: any = {}, did: string[] = [], to = input.delivery === "ship" || input.delivery === "pickup" ? input.delivery : o.delivery;
  const swap = to !== o.delivery;
  if (swap && (lines.some((i) => i.ship) || o.fulfill_status === "picked_up")) return bad("already_sent");
  if (to === "ship" && (input.address || swap)) {
    const { a, wrong } = cleanAddress(input.address, o.address?.name || o.name || "");
    if (wrong) return bad("address", { field: wrong });
    if (JSON.stringify(a) !== JSON.stringify({ name: "", street: "", apt: "", city: "", state: "", zip: "", ...(o.address ?? {}) })) { more.address = a; did.push("address"); }
  }
  if (swap && to === "ship") { for (const i of lines) if (physical(i)) i.fulfill = "spa"; more.delivery = "ship"; did.push("ship it instead of pickup"); }

  // who ships what
  const want: Record<string, number> = {};
  lines = together(lines);
  for (const id of new Set(lines.filter(waiting).map((i) => i.id))) {
    const total = lines.filter((i) => waiting(i) && i.id === id).reduce((s, i) => s + i.qty, 0);
    const n = swap && to === "pickup" ? total : Object.prototype.hasOwnProperty.call(input.shelf ?? {}, id) ? Number(input.shelf![id]) : NaN;
    if (Number.isNaN(n)) continue;
    if (!Number.isInteger(n) || n < 0 || n > total) return bad("quantity", { id });
    want[id] = n;
  }
  const take: { id: string; qty: number }[] = [], give: { id: string; qty: number }[] = [], short: string[] = [];
  const { data: rows } = Object.keys(want).length ? await db.from("products").select("id, name, stock").in("id", Object.keys(want)) : { data: [] };
  const stock = new Map<string, any>((rows ?? []).map((r: any) => [r.id, r.stock]));
  for (const [id, n] of Object.entries(want)) {
    const mine = lines.filter((i) => waiting(i) && i.id === id), spa = mine.filter((i) => i.fulfill === "spa");
    const had = spa.reduce((s, i) => s + i.qty, 0), took = spa.reduce((s, i) => s + tookOf(i), 0), total = mine.reduce((s, i) => s + i.qty, 0);
    if (n === had) continue;
    if (mine.some((i) => i.price_cents !== mine[0].price_cents)) return bad("mixed_price", { id });
    let nowTook = took;
    if (n > had) {
      const s = stock.get(id), got = s == null ? 0 : Math.min(s, n - had);
      if (s != null && got < n - had) short.push(mine[0].name);
      if (got) take.push({ id, qty: got });
      nowTook += got;
    } else {
      const back = Math.max(0, had - n - (had - took));   // units that never came off the count leave first
      if (back) give.push({ id, qty: back });
      nowTook -= back;
    }
    const base = { ...mine[0] }; delete base.step; delete base.took;
    const next = [...(n ? [{ ...base, fulfill: "spa", qty: n, took: nowTook }] : []), ...(total - n ? [{ ...base, fulfill: "drop", qty: total - n }] : [])];
    const at = lines.indexOf(mine[0]);
    lines = [...lines.slice(0, at), ...next, ...lines.slice(at)].filter((i) => !mine.includes(i));
    did.push(`${base.name}: ${n === total ? "from your shelf" : n === 0 ? "supplier ships it" : n + " from your shelf, " + (total - n) + " from the supplier"}`);
  }
  if (swap && to === "pickup") {
    for (const i of lines) if (mails(i)) { i.fulfill = "pickup"; delete i.step; }
    Object.assign(more, { delivery: "pickup", fulfill_status: "new", tracking: null, carrier: null }); did.push("pickup instead of shipping");
  }
  if (!did.length) return { ok: true as const, order: o, changed: [] as string[], short };
  const after = await save(db, o, lines, { status: "edited", what: did.join("; ").slice(0, 600) }, more);
  // her count follows: what now leaves her shelf comes off, what doesn't goes back on
  if (take.length) { const { error } = await db.rpc("take_stock", { p_items: take }); if (error) console.error("take_stock", error); }
  for (const g of give) { const s = stock.get(g.id); if (s != null) await db.from("products").update({ stock: s + g.qty, updated_at: now() }).eq("id", g.id); }
  await syncShipping(db, after);
  return { ok: true as const, order: after, changed: did, short };
}

/** One step back, quietly: delivered → shipped, picked up → ready → new, cancelled → new. */
export async function stepBack(db: any, o: any) {
  if (o.status === "refunded") return bad("closed");
  const s = o.fulfill_status, ship = o.delivery === "ship";
  const to = s === "delivered" ? "shipped" : s === "picked_up" ? "ready" : s === "ready" ? "new" : s === "cancelled" ? (ship ? statusFrom(linesOf({ ...o, fulfill_status: "new" })) : "new") : "";
  if (!to) return bad("nothing");
  const { data } = await db.from("orders").update({ fulfill_status: to, status_history: [...(o.status_history ?? []), { status: "edited", what: "moved back a step", at: now() }] }).eq("id", o.id).select("*").single();
  if (s === "delivered") await db.from("shipments").update({ status: "shipped" }).eq("order_ref", shipRef(o)).eq("status", "delivered");
  return { ok: true as const, order: data };
}
