// Lumevina — Supabase Edge Function: studio
//
// What Evelyn's dashboard (Lumevina Studio, on her phone) asks the server
// for. Everything but "vapid" and "auth_mode" takes her sign-in (x-studio-key; _shared/studio.ts).
//
// POST { action: "vapid" }                         → { key }  the public key her phone subscribes with
// POST { action: "push_subscribe", subscription, label? }     this phone gets notifications
// POST { action: "push_unsubscribe", endpoint }
// POST { action: "push_test" }                     → { sent }  a test notification to every phone
// POST { action: "stripe_balance" }              → { available_cents, pending_cents, live }  Stripe's balance (read-only), for the Home card
// POST { action: "stripe_payments", days? }       → { payments, refunds, payouts, live, more }  what the balance is made of: each
//                                                    payment named (deposit, visit, sale, order, membership, fee, Tap to Pay) with
//                                                    who paid and for what, refunds, and bank deposits (read-only; _shared/payments.ts)
// POST { action: "alerts", limit? }                → { alerts }  the feed (orders, questions, low stock)
// POST { action: "orders", limit? }                → { orders }  paid orders, newest first
// POST { action: "shelf_set", id, stock?, price?, cost?, low_at?, hidden? }   a recount, a new price, her cost (private),
//                                                    the count she wants a low-stock alert at, on/off the site
// POST { action: "shelf_private" }                 → { rows: [{ id, cost_cents, low_at }] }  what only she sees: costs and low-stock points
// POST { action: "sell", id, qty }                 → { stock }  an in-person sale takes stock off (no receipt, no client)
// POST { action: "sale", email, name?, phone?, items: [{ id, qty }], services?: [ids], discount_cents?, tip_cents?,
//        method: "card" | "cash" | "link" | "other" }   a sale at the studio to a client (_shared/sales.ts): the
//                                                    same finish as a web order: stock, receipt, Glow Points, Buy again.
//                                                    → { order, points } or { url } (a pay link) or { reason }
// POST { action: "sale_tip", id, tip_cents, signature_png?, method?, unmatched? }  sign & tip after the sale is paid (_shared/tips.ts)
// POST { action: "client_orders", email }           → { orders }  what that client bought, newest first
// POST { action: "shelf_add", id, name, brand?, category?, price, stock?, cost?, low_at? }   a product she brings in
// POST { action: "questions", limit? }             → { questions }  Client questions: every one waiting, and the
//                                                    last 30 days answered, each photo as an hour-long link
// POST { action: "answer", id, reply }             her reply, emailed to the client (reply-to: her), and the
//                                                    question marked answered; reply "" = handled another way
// v3, her clients and her hours:
// POST { action: "contacts", q? }                  → { contacts }  her client list (search by name, email, phone)
// POST { action: "contact_note", email, notes }    her private notes on a client
// POST { action: "import_clients", rows }          → { added, updated, skipped }  the GlossGenius client export
//                                                    (dashboard → Clients → Import parses the CSV)
// POST { action: "invite", dry? }                  → { count } or { sent }: "book with me on the website now",
//                                                    to imported clients who haven't booked here or been invited
// POST { action: "sales_tax_set", rate_pct }        sales tax on studio product sales (site_settings "sales_tax"); 0 turns it off
// POST { action: "hours_get" } / { action: "hours_set", value }   her hours (site_settings → js/hours.js)
// POST { action: "day_notes_get", from, to } / { action: "day_note_set", date, slot, reason }   why a day is closed or hours
//                                                    are blocked (studio_day_notes, private); an empty reason removes it
// POST { action: "service_settings_set", value, base? }   her deposits per service and her forms (site_settings →
//                                                    js/service-settings.js; functions/book charges the deposits).
//                                                    base: the `at` of the saved copy this change started from; when the
//                                                    saved copy is a newer one → { conflict: true, value } and nothing is written
// POST { action: "reviews" } → { reviews }  every website review, hidden ones too
// POST { action: "review_reply", id, reply } / { action: "review_hide", id, hidden, reason }  (hide only for spam, abuse or private details)
// POST { action: "openings_set", value }           This Week's Openings: on, banner and each opening (site_settings "openings")
// POST { action: "fulfillment_set", value }        drop shipping by brand and product (site_settings "fulfillment")
// POST { action: "order_status", id } → { status, total_cents, paid_at }   a studio sale paid by link: paid yet?
// POST { action: "report", from, to } → Studio → Analytics: money in, bookings, clients, promotions, members, recommendations and
//                                                    every sale, for those California dates and the same span before (_shared/report.ts)
// POST { action: "books", from, to } → Bookkeeping & profit: money in, Stripe's fees and refunds, product cost, postage, her
//                                                    expenses, month by month and every line (_shared/books.ts)
// POST { action: "expense_add", expense: { date, what, category, amount_cents } } or { expenses: [...] } (a browser's older list, once)
// POST { action: "expense_delete", id }
//   (Dec 20 2026) an entry is { kind: "out" | "in", date, what, category, amount_cents, repeat?: "monthly", miles?, rate? }:
//   a cost, money that came in outside the site (GlossGenius, cash…), a monthly cost, or a drive (miles × the IRS rate)
// POST { action: "expense_stop", id, until }              → a monthly entry stops after `until` (the months before stay)
// POST { action: "expense_receipt", id, data, type }      → a receipt photo or PDF (base64, up to 6 MB), kept privately
// POST { action: "books_settings", tax_rate?, payout?, checked? } → the share of profit to set aside; a payout ticked off as in the bank
// POST { action: "visits", days } → { days[], views, visitors, sources, devices, sections, pages, ... }   her Website visits card
// POST { action: "product_requests" } → { requests }   the shop's Request a product form, newest first (her tally card)
// POST { action: "product_request_set", id, status } → { ok }   new | replied | ordered | stocked | declined
// POST { action: "order_update", id, status, tracking?, carrier? } → { order, emailed }  her Orders card: ready,
//                                                    picked_up, packed, ordered, shipped (needs tracking), delivered, cancelled;
//                                                    the client is emailed at ready, shipped and delivered
// POST { action: "order_package" | "order_package_fix" | "order_package_undo" | "order_mark" | "order_edit" | "order_back", id, ... }
//                                                    one order in several packages, and Edit order (../_shared/packages.ts)
// POST { action: "shipments" } → { shipments }   her Shipping card: to pack, and the last 60 days shipped
// POST { action: "shipment_set", id, package?, weight_oz? } / { action: "shipment_cost", id, postage_cents, supplies_cents? }
// POST { action: "shipment_ship", id, tracking, postage_cents?, supplies_cents? } → { shipment, emailed }  the order is
//                                                    marked shipped and the client emailed, as on Online orders
// POST { action: "shipment_unship", id }           marked shipped by mistake: back to To pack
// POST { action: "form_responses", email?, limit? } → { responses }  what clients filled in and signed
// POST { action: "extra_mondays_set", every: 0 | 1 | 2 }  extra Mondays (site_settings → js/extra-days.js)
// POST { action: "members" }                       → { members }  every membership with its facials and billing
// POST { action: "client_profile", email }         → { profile, updated_at, memories }  what a client told us, and the chat
// POST { action: "client_profile_save", email, profile } → { profile, updated_at }  Evelyn edits it; the client sees it in their portal
// POST { action: "lessons" }                       → { lessons }  suggested and approved answers (Teach the chat)
// POST { action: "lesson_save", id, question?, answer?, status? }   edit, approve ("approved") or dismiss ("dismissed")
// POST { action: "lesson_add", question, answer }  one of her own, approved
// the consult gate and the online consult (../_shared/consults.ts):
// POST { action: "consults" }                      → { consults }  waiting and paid first, then the last 30 days decided
// POST { action: "consult_decide", id, status: "approved" | "declined", reply?, products? }   emailed to the client
// POST { action: "consult_done", id }              → { code: null }  every active unlocked for that email (no certificate since Nov 16)
// "answer" also suggests a general answer from her reply (teach: false to skip): ../_shared/learn.ts
//
// Deploy:  supabase functions deploy studio --no-verify-jwt
// Secrets: STUDIO_SIGNIN_EMAILS (or, before the sign-in is on, STUDIO_KEY), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, OWNER_EMAIL (+ RESEND_API_KEY for replies)

// deno-lint-ignore-file no-explicit-any
import { refundOrder } from "../_shared/refunds.ts";
import { loadServiceSettings } from "../_shared/service-settings.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanServiceSettings } from "../_shared/service-settings.ts";
import { cleanFulfillment } from "../_shared/fulfillment.ts";
import { cleanOpenings } from "../_shared/openings.ts";
import { notifyOwner, pushAll } from "../_shared/notify.ts";
import { priorities } from "../_shared/priorities.ts";
import { stripe } from "../_shared/stripe.ts";
import { recentPayments } from "../_shared/payments.ts";
import { ownerMode, studioGate } from "../_shared/studio.ts";
import { recordSale } from "../_shared/sales.ts";
import { BUCKET } from "../_shared/photos.ts";
import { button, esc, infoBox, page, sendEmail } from "../_shared/mail.ts";
import { EMAIL, norm, unsubscribeUrl } from "../_shared/contacts.ts";
import { cleanHours, cleanMondays } from "../_shared/hours.ts";
import { pickupBlock } from "../_shared/pickup.ts";
import { CARRIERS, cleanTracking, editOrder, fixPackage, keyOf, leftOf, markStep, packagesOf, sendPackage, stepBack, undoPackage } from "../_shared/packages.ts";
import { WELCOME_CENTS, WELCOME_MIN_CENTS } from "../_shared/points.ts";
import { PLANS } from "../_shared/membership.ts";
import { cleanProfile, getProfile, memories, profileText } from "../_shared/profiles.ts";
import { addPhoto, applyShare, chartFor, draftFromNote, reminders as chartReminders, saveEntry } from "../_shared/chart.ts";
import { cleanPlan, planText } from "../_shared/plans.ts";
import { cleanRate } from "../_shared/tax.ts";
import { requestsFor, sendRequest } from "../_shared/form-requests.ts";
import { blueprintText, cleanBlueprint, draftReply, library, publish as publishBlueprint, shareGuide, templateFor, thread } from "../_shared/blueprint.ts";
import { suggestLesson } from "../_shared/learn.ts";
import { site } from "../_shared/bookings.ts";
import { addOrderTip } from "../_shared/tips.ts";
import { consultDone, decideConsult } from "../_shared/consults.ts";
import { buildReport, cleanRange } from "../_shared/report.ts";
import { addExpenses, buildBooks, cleanExpense, deleteExpense, saveReceipt, saveSettings, stopExpense } from "../_shared/books.ts";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "May 14", "05/14/1990", "1990-05-14" → 4 (May), or null */
const monthOf = (v: unknown) => {
  const t = String(v ?? "").trim().toLowerCase();
  const named = MONTHS.findIndex((m) => t.startsWith(m) || t.includes(" " + m));
  if (named !== -1) return named;
  const iso = /^\d{4}-(\d{1,2})-\d{1,2}/.exec(t), us = /^(\d{1,2})\/\d{1,2}/.exec(t);
  const n = Number(iso?.[1] ?? us?.[1]);
  return n >= 1 && n <= 12 ? n - 1 : null;
};
const dayOf = (v: unknown) => {
  const t = String(v ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
  if (us) return `${us[3].length === 2 ? "20" + us[3] : us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  return null;
};

Deno.serve(async (req) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-studio-key",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  if (body.action === "vapid") return json({ key: Deno.env.get("VAPID_PUBLIC_KEY") ?? "" });
  // which door the dashboard shows: "owner" = the sign-in (STUDIO_SIGNIN_EMAILS is set), "key" = the old shared key
  if (body.action === "auth_mode") return json({ mode: ownerMode() ? "owner" : "key" });
  { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  await loadServiceSettings(db).catch(() => null);   // her prices and lengths (dashboard → Services) onto CATALOG
  const limit = Math.min(Math.max(Number(body.limit) || 30, 1), 200);

  switch (body.action) {
    case "push_subscribe": {
      const sub = body.subscription;
      if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint)) return json({ reason: "subscription" }, 400);
      await db.from("studio_push").upsert({ endpoint: sub.endpoint, subscription: sub, label: String(body.label ?? "").slice(0, 60) || null });
      return json({ ok: true });
    }
    case "push_unsubscribe": {
      await db.from("studio_push").delete().eq("endpoint", String(body.endpoint ?? ""));
      return json({ ok: true });
    }
    case "push_test": {
      const sent = await pushAll(db, { title: "Lumevina Studio", body: "Notifications are on for this phone. ✨", url: "dashboard.html" });
      return json({ sent });
    }
    case "priorities": {                          // the Today card: what needs her, ranked (_shared/priorities.ts)
      return json({ items: await priorities(db) });
    }
    case "stripe_balance": {                      // Home: what Stripe says is available to pay out, and what is still on its way
      const r = await stripe("balance");
      if (!r.ok) return json({ reason: "unavailable" }, 502);
      const usd = (list: any) => (Array.isArray(list) ? list : []).filter((x: any) => x?.currency === "usd").reduce((a: number, x: any) => a + Number(x.amount || 0), 0);
      return json({ available_cents: usd(r.data.available), pending_cents: usd(r.data.pending), live: !!r.data.livemode });
    }
    case "stripe_payments": {                     // Payments: where the money came from (each payment named, with the client)
      const r = await recentPayments(db, Math.max(1, Math.min(90, Math.round(Number(body.days) || 30))));
      if (!r) return json({ reason: "unavailable" }, 502);
      return json(r);
    }
    case "alerts": {
      const { data } = await db.from("studio_alerts").select("*").order("created_at", { ascending: false }).limit(limit);
      return json({ alerts: data ?? [] });
    }
    case "orders": {
      // refunded ones stay in the list (marked), so she can see what happened (Dec 9 2026)
      const { data } = await db.from("orders").select("*").in("status", ["paid", "refunded"]).order("paid_at", { ascending: false }).limit(limit);
      // the client's signature stays in the order (sign & tip); the list only says it's there, to keep it light
      const orders = (data ?? []).map((o: any) => ({ ...o, status_history: (o.status_history ?? []).map((h: any) => h?.signature ? { ...h, signature: undefined, signed: true } : h) }));
      return json({ orders });
    }
    // her Product requests card: what clients asked her to carry or restock (the shop's Request a product form)
    case "product_requests": {
      const { data, error } = await db.from("product_requests").select("id, question_id, name, email, product, brand, prefer, note, source, status, created_at")
        .order("created_at", { ascending: false }).limit(1000);
      if (error) { console.error("product_requests", error); return json({ reason: "not_loaded" }, 500); }
      return json({ requests: data ?? [] });
    }
    // her Website visits card: the site's own counter (functions/track), added up by day in Los Angeles time
    case "report": {
      const r = cleanRange(body.from, body.to);
      if (!r) return json({ reason: "bad_dates" }, 400);
      try { return json(await buildReport(db, r.from, r.to)); }
      catch (e) { console.error("report", e); return json({ reason: "not_loaded" }, 500); }
    }
    case "books": {
      const r = cleanRange(body.from, body.to);
      if (!r) return json({ reason: "bad_dates" }, 400);
      try { return json(await buildBooks(db, r.from, r.to)); }
      catch (e) { console.error("books", e); return json({ reason: "not_loaded" }, 500); }
    }
    case "expense_add": {
      const rows = Array.isArray(body.expenses) ? body.expenses : [body.expense];
      if (!rows.length || !rows.every((x: any) => x && typeof x === "object")) return json({ reason: "bad_request" }, 400);
      if (!Array.isArray(body.expenses) && !cleanExpense(body.expense)) return json({ reason: "bad_expense" }, 400);
      const r = await addExpenses(db, rows);
      return r.ok ? json({ added: r.added, count: r.list.length, ids: r.ids }) : json({ reason: "not_saved" }, 500);
    }
    case "expense_stop": {
      const r = await stopExpense(db, String(body.id ?? ""), String(body.until ?? ""));
      if (!r.found) return json({ reason: "not_found" }, 404);
      return r.ok ? json({ ok: true }) : json({ reason: "not_saved" }, 500);
    }
    case "expense_receipt": {
      const r = await saveReceipt(db, String(body.id ?? ""), String(body.data ?? ""), String(body.type ?? ""));
      if (r.ok) return json({ ok: true });
      return json({ reason: r.reason }, r.reason === "not_saved" ? 500 : r.reason === "not_found" ? 404 : 400);
    }
    case "books_settings": {
      const r = await saveSettings(db, { tax_rate: body.tax_rate, payout: body.payout, checked: !!body.checked });
      return r.ok ? json({ settings: r.settings }) : json({ reason: "not_saved" }, 500);
    }
    case "expense_delete": {
      const r = await deleteExpense(db, String(body.id ?? ""));
      return r.ok ? json({ ok: true }) : json({ reason: "not_saved" }, 500);
    }
    case "visits": {
      const days = Math.max(1, Math.min(90, Math.round(Number(body.days) || 7)));
      const dayOf = (t: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
      const today = dayOf(new Date());
      const keys: string[] = [];
      for (let i = days - 1; i >= 0; i--) keys.push(dayOf(new Date(Date.now() - i * 864e5)));
      const first = keys[0];
      const { data, error } = await db.from("page_views").select("at, page, source, device, visitor, is_return, sections, seconds")
        .gte("at", new Date(Date.now() - (days + 1) * 864e5).toISOString()).order("at", { ascending: true }).limit(50000);
      if (error) { console.error("visits", error); return json({ reason: "not_loaded" }, 500); }
      const rows = (data ?? []).filter((r: any) => dayOf(r.at) >= first);
      const perDay: Record<string, { views: number; who: Set<string> }> = {};
      for (const k of keys) perDay[k] = { views: 0, who: new Set() };
      const tally = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };
      const sources: Record<string, number> = {}, devices: Record<string, number> = {}, sections: Record<string, number> = {}, pages: Record<string, number> = {};
      let secs = 0, timed = 0, ret = 0;
      for (const r of rows as any[]) {
        const d = perDay[dayOf(r.at)];
        if (d) { d.views++; d.who.add(r.visitor); }
        tally(sources, r.source); tally(devices, r.device); tally(pages, r.page);
        for (const sec of r.sections ?? []) tally(sections, sec);
        if (r.seconds > 0) { secs += r.seconds; timed++; }
        if (r.is_return) ret++;
      }
      const list = (m: Record<string, number>) => Object.entries(m).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
      const { data: firstRow } = await db.from("page_views").select("at").order("at", { ascending: true }).limit(1).maybeSingle();
      return json({
        today, since: firstRow?.at ?? null,
        days: keys.map((k) => ({ day: k, views: perDay[k].views, visitors: perDay[k].who.size })),
        views: rows.length, visitors: keys.reduce((n, k) => n + perDay[k].who.size, 0),
        avg_seconds: timed ? Math.round(secs / timed) : null, returning: rows.length ? Math.round((ret / rows.length) * 100) : 0,
        sources: list(sources), devices: list(devices), sections: list(sections), pages: list(pages),
      });
    }
    case "product_request_set": {
      const id = String(body.id ?? ""), status = String(body.status ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id) || !["new", "replied", "ordered", "stocked", "declined"].includes(status)) return json({ reason: "bad_request" }, 400);
      const { error } = await db.from("product_requests").update({ status }).eq("id", id);
      if (error) { console.error("product_request_set", error); return json({ reason: "not_saved" }, 500); }
      return json({ ok: true });
    }
    case "shelf_set": {
      const id = String(body.id ?? "");
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.stock !== undefined) patch.stock = body.stock === null || body.stock === "" ? null : Math.max(0, Math.round(Number(body.stock)));
      if (body.price !== undefined) {
        const cents = Math.round(Number(body.price) * 100);
        if (!(cents >= 0 && cents < 1e6)) return json({ reason: "price" }, 400);
        patch.price_cents = cents;
      }
      if (body.hidden !== undefined) patch.hidden = !!body.hidden;
      if (body.cost !== undefined) {   // her own cost: blank clears it
        if (body.cost === null || body.cost === "") patch.cost_cents = null;
        else {
          const c = Math.round(Number(body.cost) * 100);
          if (!(c >= 0 && c < 1e6)) return json({ reason: "cost" }, 400);
          patch.cost_cents = c;
        }
      }
      if (body.low_at !== undefined) {
        const n = Math.round(Number(body.low_at));
        if (!(n >= 0 && n <= 999)) return json({ reason: "low_at" }, 400);
        patch.low_at = n;
      }
      const { data, error } = await db.from("products").update(patch).eq("id", id).select("id, stock, price_cents, hidden, cost_cents, low_at").maybeSingle();
      if (error || !data) return json({ reason: "not_found" }, 404);
      return json(data);
    }
    case "shelf_add": {
      const id = String(body.id ?? "").slice(0, 80), name = String(body.name ?? "").trim().slice(0, 120);
      const cents = Math.round(Number(body.price) * 100);
      if (!/^[a-z0-9-]+$/.test(id) || !name || !(cents >= 0)) return json({ reason: "product" }, 400);
      const { data, error } = await db.from("products").insert({
        id, name, brand: body.brand ? String(body.brand).slice(0, 60) : null, category: body.category ? String(body.category).slice(0, 60) : null,
        price_cents: cents, stock: body.stock == null || body.stock === "" ? null : Math.max(0, Math.round(Number(body.stock))),
        cost_cents: body.cost == null || body.cost === "" || !(Number(body.cost) >= 0) ? null : Math.round(Number(body.cost) * 100),
        ...(body.low_at != null && Number(body.low_at) >= 0 && Number(body.low_at) <= 999 ? { low_at: Math.round(Number(body.low_at)) } : {}),
      }).select("id, stock, price_cents, hidden, cost_cents, low_at").single();
      if (error) return json({ reason: error.code === "23505" ? "exists" : "failed" }, 400);
      return json(data);
    }
    case "shelf_private": {   // what only she sees: each product's cost and its low-stock point
      const { data } = await db.from("products").select("id, cost_cents, low_at");
      return json({ rows: data ?? [] });
    }
    case "sell": {
      const qty = Math.round(Number(body.qty) || 1);
      const { data, error } = await db.rpc("take_stock", { p_items: [{ id: String(body.id ?? ""), qty }] });
      if (error || !data?.length) return json({ reason: "not_found" }, 404);
      const row = data[0];
      if (row.low) await notifyOwner(db, { kind: "low_stock", title: `Low stock: ${row.name}`, body: row.stock === 0 ? "Sold out on the website now." : `${row.stock} left.`, url: "dashboard.html#inventory" });
      return json({ id: row.id, stock: row.stock });
    }
    case "sale": {
      const r = await recordSale(db, body);
      if (!r.ok) return json({ reason: r.reason, id: (r as any).id, name: (r as any).name, left: (r as any).left, cents: (r as any).cents, checked: (r as any).checked },
        r.reason === "failed" || r.reason === "payment_unavailable" ? 502 : r.reason === "tap_not_found" ? 409 : 400);
      return json(r.url ? { url: r.url, order: r.order } : { order: r.order, points: Math.round((r.order?.subtotal_cents ?? 0) / 100), tap: (r as any).tap ?? null });
    }
    // sign & tip after a studio sale is paid (_shared/tips.ts)
    case "sale_tip": {
      const { data: o } = await db.from("orders").select("*").eq("id", String(body.id ?? "")).maybeSingle();
      if (!o || o.source !== "studio") return json({ reason: "not_found" }, 404);
      const r = await addOrderTip(db, o, body);
      return json(r, r.ok ? 200 : r.reason === "declined" || r.reason === "no_card" ? 402 : 409);
    }
    // the Checkout's New sale, paid by pay link or tap to pay: has the order been paid yet? (the screen asks every few seconds)
    case "order_status": {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ reason: "bad_request" }, 400);
      const { data } = await db.from("orders").select("status, total_cents, paid_at").eq("id", id).maybeSingle();
      if (!data) return json({ reason: "not_found" }, 404);
      return json({ status: data.status, total_cents: data.total_cents, paid_at: data.paid_at });
    }
    case "client_orders": {
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const { data } = await db.from("orders").select("id, ref, status, source, items, total_cents, paid_at, created_at").eq("email", email).eq("status", "paid").order("paid_at", { ascending: false }).limit(50);
      return json({ orders: data ?? [] });
    }
    case "questions": {
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const { data } = await db.from("questions").select("*").or(`status.eq.waiting,answered_at.gte."${since}"`)
        .order("created_at", { ascending: false }).limit(limit);
      const rows = data ?? [];
      const paths = rows.flatMap((q: any) => q.photos ?? []);
      const links = new Map<string, string>();
      if (paths.length) {
        const { data: signed } = await db.storage.from(BUCKET).createSignedUrls(paths, 3600);
        for (const s of signed ?? []) if (s.signedUrl && s.path) links.set(s.path, s.signedUrl);
      }
      return json({ questions: rows.map((q: any) => ({ ...q, photo_urls: (q.photos ?? []).map((p: string) => links.get(p)).filter(Boolean) })) });
    }
    case "answer": {
      const reply = String(body.reply ?? "").trim().slice(0, 4000);
      const { data: q } = await db.from("questions").update({ status: "answered", reply: reply || null, answered_at: new Date().toISOString() })
        .eq("id", String(body.id ?? "")).eq("status", "waiting").select("*").maybeSingle();
      if (!q) return json({ reason: "not_found" }, 404);
      let emailed = false;
      if (reply) {
        const first = String(q.name ?? "").split(" ")[0];
        emailed = await sendEmail(q.email, "I replied to your question", page(first ? `Hi ${first},` : "Hi,",
          reply.split(/\n{2,}/).map((para) => `<p style="font-size:15px;line-height:1.55">${esc(para).replace(/\n/g, "<br>")}</p>`).join("") +
          `<p style="margin-top:20px;font-size:13px;color:#6B625A">You asked: “${esc(q.text)}”<br>Reply to this email to write back to me.</p>`),
          Deno.env.get("OWNER_EMAIL") ?? undefined);
      }
      /* a general answer for the chat, from her reply, for her to approve */
      const lesson = reply && body.teach !== false ? await suggestLesson(db, q, reply) : null;
      return json({ ok: true, emailed, lesson });
    }
    case "consults": {
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const { data } = await db.from("consults").select("*").or(`status.in.(waiting,paid),decided_at.gte."${since}"`)
        .order("created_at", { ascending: false }).limit(limit);
      const ids = [...new Set((data ?? []).flatMap((c: any) => c.products ?? []))];
      const { data: prods } = ids.length ? await db.from("products").select("id, name, brand").in("id", ids) : { data: [] };
      const names = new Map<string, string>((prods ?? []).map((p: any) => [p.id, `${p.brand ? p.brand + " " : ""}${p.name}`]));
      return json({ consults: (data ?? []).map((c: any) => ({ ...c, product_names: (c.products ?? []).map((p: string) => names.get(p) ?? p) })) });
    }
    case "consult_decide": {
      const { data: prods } = await db.from("products").select("id, name, brand").eq("consult", true);
      const names = new Map<string, string>((prods ?? []).map((p: any) => [p.id, `${p.brand ? p.brand + " " : ""}${p.name}`]));
      const r = await decideConsult(db, body, names);
      if (!r) return json({ reason: "not_found" }, 404);
      return json({ ok: true, status: r.consult.status, emailed: r.emailed });
    }
    case "consult_done": {
      const r = await consultDone(db, String(body.id ?? ""));
      if (!r) return json({ reason: "not_found" }, 404);
      return json({ ok: true, code: r.code });
    }
    case "contacts": {
      const q = String(body.q ?? "").trim().toLowerCase().replace(/[%,()]/g, "");
      // paged (Clients list loads them all, 500 at a time): { offset }
      const from = Math.max(0, Math.floor(Number(body.offset) || 0)), size = Math.min(limit * 10, 500);
      let query = db.from("contacts").select("*").order("last_visit", { ascending: false, nullsFirst: false }).order("email").range(from, from + size - 1);
      if (q) query = query.or(`email.ilike.%${q}%,name.ilike.%${q}%,phone.ilike.%${q}%`);
      const { data } = await query;
      return json({ contacts: (data ?? []).map((c: any) => ({ ...c, stripe_customer: undefined, payment_method: undefined })) });
    }
    case "contact_note": {
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      await db.from("contacts").update({ notes: String(body.notes ?? "").slice(0, 4000) || null }).eq("email", email);
      return json({ ok: true });
    }
    case "import_clients": {
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000) : [];
      let added = 0, updated = 0, skipped = 0;
      const now = new Date().toISOString();
      for (const r of rows) {
        const email = norm(r?.email);
        if (!EMAIL.test(email)) { skipped++; continue; }
        const row: Record<string, unknown> = {
          name: String(r.name ?? "").trim().slice(0, 120) || null, phone: String(r.phone ?? "").trim().slice(0, 40) || null,
          birthday: String(r.birthday ?? "").trim().slice(0, 40) || null, birth_month: monthOf(r.birthday),
          notes: String(r.notes ?? "").trim().slice(0, 2000) || null, last_visit: dayOf(r.last_visit),
          visits: Math.max(0, Math.round(Number(r.visits) || 0)), sms_ok: !!r.sms_ok, imported_at: now,
        };
        const { data: had } = await db.from("contacts").select("*").eq("email", email).maybeSingle();
        if (!had) {
          const { error } = await db.from("contacts").insert({ email, source: "glossgenius", ...row });
          if (error) skipped++; else added++;
          continue;
        }
        const patch: Record<string, unknown> = { imported_at: now };
        for (const k of ["name", "phone", "birthday", "birth_month", "notes"]) if (row[k] != null && had[k] == null) patch[k] = row[k];
        if (row.last_visit && (!had.last_visit || String(row.last_visit) > had.last_visit)) patch.last_visit = row.last_visit;
        if (Number(row.visits) > (had.visits ?? 0)) patch.visits = row.visits;
        await db.from("contacts").update(patch).eq("email", email);
        updated++;
      }
      return json({ added, updated, skipped });
    }
    case "invite": {
      const { data: list } = await db.from("contacts").select("email, name").eq("source", "glossgenius")
        .eq("email_ok", true).is("invited_at", null).is("first_booked_at", null).limit(body.dry ? 2000 : Math.min(Number(body.limit) || 50, 200));
      if (body.dry) return json({ count: (list ?? []).length });
      let sent = 0;
      for (const c of list ?? []) {
        const first = String(c.name ?? "").split(" ")[0];
        const ok = await sendEmail(c.email, "Book with Evelyn on her new website", page(`Hi${first ? " " + esc(first) : ""},`,
          `<p style="font-size:15px;line-height:1.55">I've moved my booking to my own website. It takes about a minute: pick your treatment, a day and a time, and your card stays on file for next time. Reminders come by email (and text, if you'd like), and you can move or cancel from the link in them.</p>` +
          `<p style="font-size:15px;line-height:1.55">Create your free profile there for <strong>$${WELCOME_CENTS / 100} toward your first $${WELCOME_MIN_CENTS / 100}+ booking</strong> or skincare order, and full-price visits earn Glow Points after that.</p>` +
          `<p style="margin:22px 0 8px"><a href="${esc(site())}/#book" style="background:#171717;color:#F6F4EF;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">Book my next visit</a></p>` +
          `<p style="font-size:14px;line-height:1.5">Already booked on GlossGenius? That appointment stands, nothing to do.</p>` +
          `<p style="font-size:15px">— Evelyn</p>` +
          `<p style="font-size:12px;color:#6B625A;margin-top:24px"><a href="${esc(await unsubscribeUrl(c.email))}" style="color:#6B625A">Stop these emails</a></p>`),
          Deno.env.get("OWNER_EMAIL") ?? undefined);
        if (ok) { sent++; await db.from("contacts").update({ invited_at: new Date().toISOString() }).eq("email", c.email); }
      }
      return json({ sent });
    }
    case "sales_tax_set": {                       // her sales-tax rate on studio product sales, checked on CDTFA's lookup (_shared/tax.ts)
      const rate_pct = cleanRate(body.rate_pct);
      const value = { rate_pct, verified_on: rate_pct ? new Date().toISOString().slice(0, 10) : null };
      await db.from("site_settings").upsert({ key: "sales_tax", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "hours_get": {
      const { data } = await db.from("site_settings").select("value").eq("key", "hours").maybeSingle();
      return json({ value: data?.value ? cleanHours(data.value) : null });
    }
    case "hours_set": {
      const value = cleanHours(body.value);
      await db.from("site_settings").upsert({ key: "hours", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "day_notes_get": {
      const DAY = /^\d{4}-\d{2}-\d{2}$/;
      const from = String(body.from ?? ""), to = String(body.to ?? "");
      if (!DAY.test(from) || !DAY.test(to)) return json({ reason: "date" }, 400);
      const { data, error } = await db.from("studio_day_notes").select("date, slot, reason").gte("date", from).lte("date", to).limit(2000);
      if (error) return json({ reason: "needs_setup" }, 500);   // the table isn't there yet (schema.sql not re-run)
      return json({ notes: (data ?? []).map((n: any) => ({ date: String(n.date).slice(0, 10), slot: n.slot, reason: n.reason })) });
    }
    case "day_note_set": {
      const date = String(body.date ?? ""), slot = String(body.slot ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(slot === "day" || /^\d{1,4}-\d{1,4}$/.test(slot))) return json({ reason: "slot" }, 400);
      const reason = String(body.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
      const { error } = reason
        ? await db.from("studio_day_notes").upsert({ date, slot, reason, updated_at: new Date().toISOString() })
        : await db.from("studio_day_notes").delete().eq("date", date).eq("slot", slot);
      if (error) return json({ reason: "needs_setup" }, 500);
      return json({ ok: true, reason });
    }
    case "photo_set":
    case "photo_reset": {
      // her photos (js/site-photos.js): a web-sized image as a data URL → the public "site-photos" bucket → site_settings "site_photos"
      const slot = String(body.slot ?? "");
      if (!/^(about\.(evelyn|approach|spa)|services\.(newClients|custom|procell|peels|acne|brazilian|bodyWax|faceWax))$/.test(slot)) return json({ reason: "slot" }, 400);
      const { data: row } = await db.from("site_settings").select("value").eq("key", "site_photos").maybeSingle();
      const photos: Record<string, string> = { ...(row?.value ?? {}) };
      if (body.action === "photo_reset") delete photos[slot];
      else {
        const m = /^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data ?? ""));
        if (!m) return json({ reason: "image" }, 400);
        const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
        if (bytes.length > 5 * 1024 * 1024) return json({ reason: "too_big" }, 413);
        const path = `${slot}-${Date.now()}.${m[1] === "image/jpeg" ? "jpg" : m[1].slice(6)}`;
        const { error } = await db.storage.from("site-photos").upload(path, bytes, { contentType: m[1], upsert: true });
        if (error) { console.error(error); return json({ reason: "upload" }, 500); }
        photos[slot] = db.storage.from("site-photos").getPublicUrl(path).data.publicUrl;
      }
      await db.from("site_settings").upsert({ key: "site_photos", value: photos, updated_at: new Date().toISOString() });
      return json({ value: photos });
    }
    case "plan_prices_set": {
      // her membership prices for new members (js/plan-prices.js, _shared/membership.ts loadPlanPrices)
      const value: Record<string, number> = {};
      for (const k of ["glow", "ageless"]) { const n = Number(body.value?.[k]); if (n >= 50 && n <= 1000) value[k] = Math.round(n * 100) / 100; }
      await db.from("site_settings").upsert({ key: "plan_prices", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "site_text_set": {
      // her wording for the website (js/site-text.js): { key: text }, plain text with **bold**, [links](url) and "- " bullets
      const value: Record<string, string> = {};
      for (const [k, t] of Object.entries(body.value ?? {}).slice(0, 300)) {
        if (/^[a-z0-9.-]{1,80}$/.test(k) && typeof t === "string" && t.trim()) value[k] = t.trim().slice(0, 6000);
      }
      await db.from("site_settings").upsert({ key: "site_text", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "service_settings_set": {
      const value = cleanServiceSettings(body.value);
      /* Two devices (Dec 8 2026). A save says which saved copy it started from (`base`: that copy's `at`). When the saved
         copy is no longer that one (her phone saved in between), nothing is written: she gets the current copy back, the
         page lays her change over it and saves again (js/service-settings.js). A tab left open all day used to put its
         old copy over everything changed since. Pages from before this send no base and save as they did. */
      if (typeof body.base === "string" && body.base) {
        const { data: cur } = await db.from("site_settings").select("value").eq("key", "service_settings").maybeSingle();
        const curAt = String(cur?.value?.at ?? "");
        if (curAt && curAt !== body.base) return json({ conflict: true, value: cleanServiceSettings(cur!.value) });
      }
      await db.from("site_settings").upsert({ key: "service_settings", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "reviews": {
      const { data } = await db.from("reviews").select("*").order("created_at", { ascending: false }).limit(200);
      return json({ reviews: data ?? [] });
    }
    case "review_reply": {
      const { data } = await db.from("reviews").update({ reply: String(body.reply ?? "").trim().slice(0, 600) || null }).eq("id", String(body.id ?? "")).select("*").maybeSingle();
      return data ? json({ review: data }) : json({ reason: "not_found" }, 404);
    }
    case "review_hide": {
      const hidden = !!body.hidden;
      const { data } = await db.from("reviews").update({ hidden, hide_reason: hidden ? String(body.reason ?? "").slice(0, 80) || "spam" : null }).eq("id", String(body.id ?? "")).select("*").maybeSingle();
      return data ? json({ review: data }) : json({ reason: "not_found" }, 404);
    }
    case "openings_set": {
      const value = cleanOpenings(body.value);
      await db.from("site_settings").upsert({ key: "openings", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    case "fulfillment_set": {
      const value = cleanFulfillment(body.value);
      await db.from("site_settings").upsert({ key: "fulfillment", value, updated_at: new Date().toISOString() });
      return json({ value });
    }
    // her Refund button on an order: all of what's left by default, or { cents } for part (../_shared/refunds.ts)
    case "order_refund": {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ reason: "bad_request" }, 400);
      const cents = body.cents == null ? undefined : Number(body.cents);
      const r = await refundOrder(db, id, cents);
      if (!r.ok) return json(r, r.reason === "not_found" ? 404 : 400);
      const { data: after } = await db.from("orders").select("*").eq("id", id).maybeSingle();
      return json({ ...r, order: after });
    }
    case "order_update": {
      const STEPS = ["new", "ready", "picked_up", "packed", "ordered", "shipped", "delivered", "cancelled"];
      const status = String(body.status ?? "");
      if (!STEPS.includes(status)) return json({ reason: "status" }, 400);
      const { data: o } = await db.from("orders").select("*").eq("id", String(body.id ?? "")).maybeSingle();
      if (!o) return json({ reason: "not_found" }, 404);
      const tracking = String(body.tracking ?? "").replace(/\s+/g, "").slice(0, 60);
      const carrier = ["USPS", "UPS", "FedEx", "Other"].includes(body.carrier) ? body.carrier : null;
      if (status === "shipped" && !tracking && !o.tracking) return json({ reason: "tracking" }, 400);
      // everything that's left, in one go (a Studio page opened before packages); each package on its own is order_package
      if (o.delivery === "ship" && leftOf(o).length) {
        const r = status === "shipped" && tracking ? await sendPackage(db, o, null, tracking, carrier)
          : status === "packed" || status === "ordered" ? await markStep(db, o, null, status) : null;
        if (r) return r.ok ? json(r) : json(r, 400);
        if (status === "shipped" || status === "delivered") return json({ reason: "tracking" }, 400);
      }
      return json(await stepOrder(db, o, status, tracking, carrier));
    }
    // ── Edit order, and each package on its own (../_shared/packages.ts, Dec 22 2026) ──
    case "order_package":                         // { id, lines: ["spa:<id>", "drop:<id>"], tracking, carrier } → { order, part, emailed }
    case "order_package_fix":                     // { id, p, tracking, carrier, tell? } → { order, emailed }  the wrong number, corrected
    case "order_package_undo":                    // { id, p } → { order }  marked sent by mistake
    case "order_mark":                            // { id, lines, step: packed | ordered } → { order }
    case "order_edit":                            // { id, shelf?: { "<product>": n }, address?, delivery? } → { order, changed, short }
    case "order_back": {                          // { id } → { order }  one step back, no email
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ reason: "bad_request" }, 400);
      const { data: o } = await db.from("orders").select("*").eq("id", id).maybeSingle();
      if (!o) return json({ reason: "not_found" }, 404);
      const tracking = cleanTracking(body.tracking), carrier = CARRIERS.includes(body.carrier) ? body.carrier : null;
      const lines = Array.isArray(body.lines) ? body.lines.map(String) : [];
      const r = body.action === "order_package" ? await sendPackage(db, o, lines, tracking, carrier)
        : body.action === "order_package_fix" ? await fixPackage(db, o, String(body.p ?? ""), tracking, carrier, body.tell !== false)
        : body.action === "order_package_undo" ? await undoPackage(db, o, String(body.p ?? ""))
        : body.action === "order_mark" ? await markStep(db, o, lines, body.step === "ordered" ? "ordered" : "packed")
        : body.action === "order_back" ? await stepBack(db, o)
        : await editOrder(db, o, body);
      return r.ok ? json(r) : json(r, 400);
    }
    // ── Shipping (dashboard → Shipping, Dec 11 2026): what she packs from her shelf, from the shipments table the paid
    // order fills (_shared/orders.ts). Mark shipped there is the same step as on Online orders: the client's email.
    case "shipments": {                           // → { shipments }  everything to pack, and the last 60 days shipped
      const since = new Date(Date.now() - 60 * 864e5).toISOString();
      const [open, done] = await Promise.all([
        db.from("shipments").select("*").eq("status", "to_ship").order("ship_by").limit(300),
        db.from("shipments").select("*").neq("status", "to_ship").gte("shipped_at", since).order("shipped_at", { ascending: false }).limit(300),
      ]);
      const rows: any[] = [...(open.data ?? []), ...(done.data ?? [])];
      const refs = [...new Set(rows.map((r) => String(r.order_ref)))];
      const isId = (r: string) => /^[0-9a-f-]{36}$/i.test(r);
      const cols = "id, ref, stripe_payment_intent, fulfill_status, status, status_history";
      const [byPi, byId] = await Promise.all([
        refs.some((r) => !isId(r)) ? db.from("orders").select(cols).in("stripe_payment_intent", refs.filter((r) => !isId(r))) : Promise.resolve({ data: [] as any[] }),
        refs.some(isId) ? db.from("orders").select(cols).in("id", refs.filter(isId)) : Promise.resolve({ data: [] as any[] }),
      ]);
      const orderOf = new Map<string, any>();
      for (const o of byPi.data ?? []) orderOf.set(String(o.stripe_payment_intent), o);
      for (const o of byId.data ?? []) orderOf.set(String(o.id), o);
      const out = [];
      for (const r of rows) {
        const o = orderOf.get(String(r.order_ref));
        // cancelled or refunded in full before it went out: nothing to pack
        if (r.status === "to_ship" && o && (o.fulfill_status === "cancelled" || o.status === "refunded")) continue;
        // marked shipped on Online orders before Shipping followed along: shipped here too
        if (r.status === "to_ship" && o && (o.fulfill_status === "shipped" || o.fulfill_status === "delivered")) {
          const h = [...(o.status_history ?? [])].reverse().find((x: any) => x?.status === "shipped");
          r.status = "shipped"; r.shipped_at = h?.at ?? new Date().toISOString();
          await db.from("shipments").update({ status: "shipped", shipped_at: r.shipped_at }).eq("id", r.id);
        }
        out.push({ ...r, order_id: o?.id ?? null, order_no: o?.ref ?? null });
      }
      return json({ shipments: out });
    }
    case "shipment_set": {                        // { id, package?, weight_oz? }  a different package or weight before it ships
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ reason: "id" }, 400);
      const patch: any = {};
      if (["mailer", "small", "medium"].includes(body.package)) patch.package = body.package;
      const oz = Math.ceil(Number(body.weight_oz));
      if (oz > 0 && oz <= 1200) patch.weight_oz = oz;
      if (!Object.keys(patch).length) return json({ reason: "nothing" }, 400);
      const { data } = await db.from("shipments").update(patch).eq("id", id).select("*").maybeSingle();
      return data ? json({ shipment: data }) : json({ reason: "not_found" }, 404);
    }
    case "shipment_ship":                         // { id, tracking, postage_cents?, supplies_cents? } → { shipment, emailed }
    case "shipment_cost":                         // { id, postage_cents, supplies_cents? }  the label's price, later
    case "shipment_unship": {                     // { id }  marked shipped by mistake: back to To pack
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ reason: "id" }, 400);
      const { data: sh } = await db.from("shipments").select("*").eq("id", id).maybeSingle();
      if (!sh) return json({ reason: "not_found" }, 404);
      const cents = (v: unknown) => { const n = Math.round(Number(v)); return v != null && v !== "" && Number.isFinite(n) && n >= 0 && n < 100000 ? n : null; };
      const ref = String(sh.order_ref);
      const { data: o } = await db.from("orders").select("*").eq(/^[0-9a-f-]{36}$/i.test(ref) ? "id" : "stripe_payment_intent", ref).maybeSingle();
      if (body.action === "shipment_cost") {
        const postage = cents(body.postage_cents);
        if (postage == null) return json({ reason: "postage" }, 400);
        const { data } = await db.from("shipments").update({ postage_cents: postage, supplies_cents: cents(body.supplies_cents) ?? sh.supplies_cents }).eq("id", id).select("*").single();
        return json({ shipment: data });
      }
      if (body.action === "shipment_unship") {
        const pkg = o && packagesOf(o).find((p) => p.items.some((i: any) => i.fulfill === "spa") && p.tracking === (sh.tracking ?? ""));
        if (pkg) {
          const r = await undoPackage(db, o, pkg.p);
          if (r.ok) return json({ shipment: (await db.from("shipments").select("*").eq("id", id).maybeSingle()).data, order: r.order });
        }
        const { data } = await db.from("shipments").update({ status: "to_ship", shipped_at: null, tracking: null, carrier: null, postage_cents: null, supplies_cents: null }).eq("id", id).select("*").single();
        if (o && (o.fulfill_status === "shipped" || o.fulfill_status === "delivered")) {
          await db.from("orders").update({ fulfill_status: "packed", tracking: null, carrier: null,
            status_history: [...(o.status_history ?? []), { status: "packed", at: new Date().toISOString(), note: "shipping undone" }] }).eq("id", o.id);
        }
        return json({ shipment: data });
      }
      const tracking = cleanTracking(body.tracking);
      if (!tracking) return json({ reason: "tracking" }, 400);
      const carrier = /^1Z/i.test(tracking) ? "UPS" : "USPS";
      const postage_cents = cents(body.postage_cents), supplies_cents = cents(body.supplies_cents);
      // this package only: what's on this row leaves her shelf, and the client gets its tracking. Anything the supplier ships is still to come.
      const ids = (sh.items ?? []).map((i: any) => i.id);
      const keys = o && sh.status === "to_ship" ? leftOf(o).filter((i) => i.fulfill === "spa" && ids.includes(i.id)).map(keyOf) : [];
      if (keys.length) {
        const r = await sendPackage(db, o, keys, tracking, carrier, { row: id, postage_cents, supplies_cents });
        if (!r.ok) return json(r, 400);
        return json({ shipment: (await db.from("shipments").select("*").eq("id", id).maybeSingle()).data, emailed: r.emailed, order: r.order });
      }
      const { data } = await db.from("shipments").update({ status: "shipped", shipped_at: new Date().toISOString(), tracking, carrier, postage_cents, supplies_cents }).eq("id", id).select("*").single();
      const emailed = false;
      return json({ shipment: data, emailed });
    }
    // ── Send a form from a client's chart (../_shared/form-requests.ts) ──
    case "form_request": {                        // { email, name, form_ids: [...] (or form_id), note? } → { requests, emailed, link }
      const email = norm(body.email);
      const ids = (Array.isArray(body.form_ids) ? body.form_ids : body.form_id ? [body.form_id] : []).map(String).slice(0, 12);
      if (!EMAIL.test(email) || !ids.length) return json({ reason: "email" }, 400);
      const addonIds = (Array.isArray(body.addon_ids) ? body.addon_ids : []).map(String).slice(0, 12);
      try { return json(await sendRequest(db, { email, name: String(body.name ?? ""), form_ids: ids, note: String(body.note ?? ""), booking_id: body.booking_id ? String(body.booking_id) : null, addon_ids: addonIds })); }
      catch (e: any) { console.error("form_request", e); return json({ reason: e?.reason ?? "not_sent" }, 400); }
    }
    case "form_requests": {                       // { email } → { requests } sent to this client, signed or waiting
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      return json({ requests: await requestsFor(db, email) });
    }
    case "form_review": {                         // { id, decision?, note?, staff? } → her review of a signed form (Dec 8 2026)
      // decision: proceed as planned / proceed with changes / need more information / postpone / offer another service.
      // staff: her answers to the form's own provider-only questions (peel used, skin response, guardian present...).
      // The client's answers and signature are never changed here.
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ reason: "id" }, 400);
      const { data: row } = await db.from("form_responses").select("questions, staff_answers").eq("id", id).maybeSingle();
      if (!row) return json({ reason: "not_found" }, 404);
      const DECISIONS = ["proceed", "modify", "more_info", "defer", "other_service"];
      const upd: Record<string, unknown> = { reviewed_at: new Date().toISOString(), review_note: String(body.note ?? "").slice(0, 4000) || null };
      if (body.decision !== undefined) upd.review_decision = DECISIONS.includes(body.decision) ? body.decision : null;
      if (body.staff && typeof body.staff === "object") {
        const staffQs = ((row.questions ?? []) as any[]).filter((q) => q.staff);
        const out: Record<string, unknown> = { ...(row.staff_answers ?? {}) };
        for (const q of staffQs) {
          if (!(q.id in body.staff)) continue;
          const v = body.staff[q.id];
          out[q.id] = Array.isArray(v) ? v.map((x: unknown) => String(x).slice(0, 200)).slice(0, 30) : typeof v === "boolean" ? v : String(v ?? "").slice(0, 4000);
        }
        upd.staff_answers = out;
      }
      const { data, error } = await db.from("form_responses").update(upd).eq("id", id).select("id, reviewed_at, review_note, review_decision, staff_answers").single();
      return error ? json({ reason: "failed" }, 500) : json(data);
    }
    case "form_responses": {
      let q = db.from("form_responses").select("*").order("signed_at", { ascending: false }).limit(Math.min(500, Number(body.limit) || 200));
      if (body.email) q = q.eq("email", String(body.email).trim().toLowerCase());
      const { data } = await q;
      return json({ responses: data ?? [] });
    }
    case "extra_mondays_set": {
      const every = cleanMondays({ every: body.every });
      await db.from("site_settings").upsert({ key: "extra_mondays", value: { every }, updated_at: new Date().toISOString() });
      return json({ every });
    }
    case "client_profile": {
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const p = await getProfile(db, email);
      const mem = await memories(db, email, 60);
      return json({ profile: p?.profile ?? null, updated_at: p?.updated_at ?? null,
        memories: mem.map((m) => ({ id: m.id, kind: m.kind, fact: m.fact, at: m.created_at })) });
    }
    case "client_profile_save": {                 // Evelyn corrects or fills in a client's skin profile; the client sees it in their portal
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const profile = cleanProfile(body.profile);
      const now = new Date().toISOString();
      const had = await getProfile(db, email);
      const { error } = await db.from("client_profiles").upsert({ email, profile, consent_at: had?.consent_at ?? now, updated_at: now });
      if (error) { console.error("client_profile_save", error); return json({ reason: "not_saved" }, 500); }
      return json({ profile, updated_at: now });
    }
    // ── Dec 7 2026: her private chart, progress photos and the charting assistant (../_shared/chart.ts) ──
    case "chart": {                               // everything before they come in: chart entries and photos (with links for an hour)
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      return json(await chartFor(db, email));
    }
    case "chart_save": {                          // one entry; plus, only what she ticked, into their skin plan
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      try {
        const entry = await saveEntry(db, email, body.entry ?? {});
        const shared = body.share && (body.share.change || body.share.visit_note || (body.share.routine ?? []).length)
          ? await applyShare(db, email, { ...body.share, at: entry.visit_date }, cleanPlan) : null;
        return json({ entry, shared });
      } catch (e) { console.error("chart_save", e); return json({ reason: "not_saved" }, 500); }
    }
    case "chart_delete": {
      const email = norm(body.email), id = String(body.id ?? "");
      if (!EMAIL.test(email) || !/^[0-9a-f-]{36}$/.test(id)) return json({ reason: "id" }, 400);
      await db.from("client_chart").delete().eq("id", id).eq("email", email);
      return json({ deleted: true });
    }
    case "chart_followup_done": {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ reason: "id" }, 400);
      await db.from("client_chart").update({ follow_up_done: true }).eq("id", id);
      return json({ done: true });
    }
    case "chart_draft": {                         // her quick note → chart entry, routine changes, a line for the client, a follow-up; she reviews all of it
      const email = norm(body.email), note = String(body.note ?? "").trim().slice(0, 2000);
      if (!EMAIL.test(email) || !note) return json({ reason: "note" }, 400);
      const { data: pl } = await db.from("client_plans").select("plan, updated_at").eq("email", email).maybeSingle();
      const pf = await getProfile(db, email);
      const file = [pl ? planText(cleanPlan(pl.plan), pl.updated_at) : "", pf?.profile ? profileText(pf.profile, pf.updated_at) : ""].filter(Boolean).join("\n\n");
      try { return json({ draft: await draftFromNote(note, file) }); }
      catch (e) { console.error("chart_draft", e); return json({ reason: "draft" }, 502); }
    }
    // ── The Acne Blueprint (../_shared/blueprint.ts): her draft, the published version, her guide library, the thread ──
    case "blueprint_get": {                       // → { row, guides, template }: a template from their skin plan when there's no draft yet
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const { data: row } = await db.from("client_blueprints").select("*").eq("email", email).maybeSingle();
      const guides = await library(db);
      let template = null;
      if (!row?.draft) {
        const { data: pl } = await db.from("client_plans").select("plan, name").eq("email", email).maybeSingle();
        template = templateFor(pl?.plan ?? {}, guides, String(body.name || pl?.name || "").split(" ")[0]);
      }
      return json({ row: row ?? null, guides, template });
    }
    case "blueprint_save": {                      // her draft (and whether they're enrolled); the client still sees the last published one
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const patch: any = { email, draft_saved_at: new Date().toISOString() };
      if (body.draft) patch.draft = cleanBlueprint(body.draft);
      if (typeof body.enrolled === "boolean") patch.enrolled = body.enrolled;
      if (body.name) patch.name = String(body.name).slice(0, 120);
      const { data, error } = await db.from("client_blueprints").upsert(patch).select("*").single();
      if (error) { console.error("blueprint_save", error); return json({ reason: "not_saved" }, 500); }
      return json({ row: data });
    }
    case "blueprint_publish": {                   // draft → what they see; dated note; routine back into their skin plan; client emailed
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      try { return json(await publishBlueprint(db, email, String(body.note ?? ""))); }
      catch (e: any) { console.error("publish", e); return json({ reason: e?.reason ?? "not_published" }, 400); }
    }
    case "blueprint_guides": {                    // her guide library, for Features → Blueprint guides
      return json({ guides: await library(db) });
    }
    case "blueprint_list": {                      // her enrolled clients, for sharing a guide
      const { data } = await db.from("client_blueprints").select("email, name, enrolled, version, published_at, draft_saved_at").eq("enrolled", true).order("name");
      return json({ clients: data ?? [] });
    }
    case "guide_save": {                          // a guide in her library (edit one of hers, or add a new one)
      const id = String(body.id || "g-" + crypto.randomUUID().slice(0, 8)).replace(/[^a-z0-9-]/gi, "").slice(0, 60);
      const title = String(body.title ?? "").trim().slice(0, 120), text = String(body.body ?? "").trim().slice(0, 6000);
      if (!id || !title || !text) return json({ reason: "empty" }, 400);
      const row: any = { id, title, body: text, sort: Number(body.sort) || 100, updated_at: new Date().toISOString() };
      if (typeof body.starter === "boolean") row.starter = body.starter;   // one of her starting guides for new Blueprints
      await db.from("blueprint_guides").upsert(row);
      return json({ guides: await library(db) });
    }
    case "guide_share": {                         // one guide into several clients' Blueprints, each notified with a dated note
      const g = (await library(db)).find((x) => x.id === String(body.id));
      if (!g) return json({ reason: "guide" }, 404);
      const emails = (Array.isArray(body.emails) ? body.emails : []).map(norm).filter((e: string) => EMAIL.test(e));
      return json({ shared: await shareGuide(db, g, emails, String(body.note ?? "")) });
    }
    case "thread": {                              // Message Evelyn, with her drafted replies on waiting messages
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      return json({ messages: await thread(db, email) });
    }
    case "message_start": {                       // she writes first (a check-in): saved in the thread, emailed to the client
      const email = norm(body.email), text = String(body.text ?? "").trim().slice(0, 4000);
      if (!EMAIL.test(email) || !text) return json({ reason: "empty" }, 400);
      const now = new Date().toISOString();
      const { error } = await db.from("questions").insert({ name: String(body.name || email).slice(0, 120), email, kind: "other", text: "", reply: text,
        status: "answered", answered_at: now, due_at: now, from_evelyn: true, source: "blueprint" });
      if (error) { console.error("message_start", error); return json({ reason: "not_saved" }, 500); }
      const first = String(body.name ?? "").split(" ")[0];
      const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
      const emailed = await sendEmail(email, "A message from Evelyn", page(first ? `Hi ${first},` : "Hi,",
        text.split(/\n{2,}/).map((para) => `<p style="font-size:15px;line-height:1.55">${esc(para).replace(/\n/g, "<br>")}</p>`).join("") +
        (site ? `<p style="margin-top:18px"><a href="${esc(site)}/#blueprint" style="color:#171717">Reply from your Blueprint</a></p>` : "")), Deno.env.get("OWNER_EMAIL") ?? undefined).catch(() => false);
      return json({ ok: true, emailed, messages: await thread(db, email) });
    }
    case "message_draft": {                       // a fresh suggested reply to one waiting message, with their Blueprint in view; she edits it
      const email = norm(body.email);
      const { data: q } = await db.from("questions").select("text").eq("id", String(body.id ?? "")).eq("email", email).maybeSingle();
      if (!q) return json({ reason: "not_found" }, 404);
      const { data: bp } = await db.from("client_blueprints").select("published, draft").eq("email", email).maybeSingle();
      try { return json({ draft: await draftReply(blueprintText(bp?.published ? cleanBlueprint(bp.published) : bp?.draft ? cleanBlueprint(bp.draft) : null) || "No Blueprint yet.", q.text) }); }
      catch (e) { console.error("message_draft", e); return json({ reason: "draft" }, 502); }
    }
    case "chart_reminders":
      return json({ reminders: await chartReminders(db) });
    case "photo_add": {
      const email = norm(body.email);
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      try { return json({ photo: await addPhoto(db, email, body.photo, body.taken_on, body.caption, body.shared) }); }
      catch (e) { console.error("photo_add", e); return json({ reason: "photo" }, 400); }
    }
    case "photo_update": {                        // share with the client or not, caption, date
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ reason: "id" }, 400);
      const patch: any = {};
      if (typeof body.shared === "boolean") patch.shared = body.shared;
      if (typeof body.caption === "string") patch.caption = body.caption.trim().slice(0, 200) || null;
      await db.from("client_photos").update(patch).eq("id", id);
      return json({ updated: true });
    }
    case "photo_delete": {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ reason: "id" }, 400);
      const { data } = await db.from("client_photos").select("path").eq("id", id).maybeSingle();
      if (data?.path) await db.storage.from("client-photos").remove([data.path]);
      await db.from("client_photos").delete().eq("id", id);
      return json({ deleted: true });
    }
    case "lessons": {
      const { data } = await db.from("learned_answers").select("id, question, answer, kind, status, created_at, decided_at")
        .in("status", ["suggested", "approved"]).order("created_at", { ascending: false }).limit(200);
      return json({ lessons: data ?? [] });
    }
    case "lesson_save": {
      const id = String(body.id ?? "");
      const patch: Record<string, unknown> = {};
      if (typeof body.question === "string" && body.question.trim()) patch.question = body.question.trim().slice(0, 300);
      if (typeof body.answer === "string" && body.answer.trim()) patch.answer = body.answer.trim().slice(0, 1500);
      if (["approved", "dismissed", "suggested"].includes(body.status)) { patch.status = body.status; patch.decided_at = new Date().toISOString(); }
      if (!Object.keys(patch).length) return json({ reason: "nothing" }, 400);
      const { data } = await db.from("learned_answers").update(patch).eq("id", id).select("id, question, answer, kind, status, created_at, decided_at").maybeSingle();
      return data ? json({ lesson: data }) : json({ reason: "not_found" }, 404);
    }
    case "lesson_add": {
      const question = String(body.question ?? "").trim().slice(0, 300), answer = String(body.answer ?? "").trim().slice(0, 1500);
      if (!question || !answer) return json({ reason: "empty" }, 400);
      const { data } = await db.from("learned_answers").insert({ question, answer, kind: "evelyn", status: "approved", decided_at: new Date().toISOString() })
        .select("id, question, answer, kind, status, created_at, decided_at").single();
      return json({ lesson: data });
    }
    case "members": {
      const { data } = await db.from("memberships").select("*").order("created_at", { ascending: false }).limit(200);
      return json({ members: (data ?? []).map((m: any) => ({
        email: m.email, name: m.name, plan: PLANS[m.plan]?.name ?? m.plan, price_cents: m.price_cents, status: m.status, credits: m.credits,
        next_bill_at: m.next_bill_at, on_hold: m.on_hold, paused_bill_at: m.paused_bill_at, cancel_at: m.cancel_at, founding: m.founding, gift: m.gift ?? null,
        five_no: m.five_no, five_kit: m.five_kit, started_at: m.started_at, card: m.card_label,
      })) });
    }
    case "premium_gift": {   // Glow Premium's welcome gift, handed over at the first Premium facial
      const what = String(body.what ?? "").trim().slice(0, 120);
      const { data } = await db.from("memberships").update({ gift: "given", gift_note: what || null, gift_at: new Date().toISOString() })
        .eq("email", norm(body.email)).eq("gift", "owed").select("id").maybeSingle();
      return data ? json({ ok: true }) : json({ reason: "not_owed" }, 409);
    }
    case "five_kit": {
      await db.from("memberships").update({ five_kit: "given" }).eq("email", norm(body.email)).not("five_no", "is", null);
      return json({ ok: true });
    }
    default:
      return json({ error: "unknown action" }, 400);
  }
});

// An order's next step (her Online orders card, and Shipping's Mark shipped): the order's status and history, the
// Shipping list in step, and the client's email at ready, shipped and delivered. → { order, emailed }
// deno-lint-ignore no-explicit-any
async function stepOrder(db: any, o: any, status: string, tracking: string, carrier: string | null) {
  const history = [...(o.status_history ?? []), { status, at: new Date().toISOString(), ...(tracking ? { tracking, carrier } : {}) }];
  const patch: any = { fulfill_status: status, status_history: history };
  if (tracking) { patch.tracking = tracking; patch.carrier = carrier; }
  const { data: after } = await db.from("orders").update(patch).eq("id", o.id).select("*").single();
  // her packing list (Shipping) follows: shipped or delivered there too (Dec 11 2026)
  const ref = o.stripe_payment_intent ?? o.id, when = new Date().toISOString();
  if (status === "shipped") {
    const t0 = tracking || o.tracking;
    await db.from("shipments").update({ status: "shipped", shipped_at: when, ...(t0 ? { tracking: t0, carrier: carrier === "UPS" ? "UPS" : "USPS" } : {}) }).eq("order_ref", ref).eq("status", "to_ship");
    if (tracking) await db.from("shipments").update({ tracking, carrier: carrier === "UPS" ? "UPS" : "USPS" }).eq("order_ref", ref);
  }
  if (status === "delivered") await db.from("shipments").update({ status: "delivered" }).eq("order_ref", ref).in("status", ["to_ship", "shipped"]);
  // the client hears at the moments that matter to them
  let emailed = false;
  const first = String(o.name ?? "").split(" ")[0];
  const trackUrl = (t: string) => carrier === "UPS" ? `https://www.ups.com/track?tracknum=${encodeURIComponent(t)}` : carrier === "FedEx" ? `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(t)}` : `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(t)}`;
  const t = tracking || o.tracking;
  // ready for pickup: it's at the building's front desk; when and where, in Evelyn's words (../_shared/pickup.ts)
  let readyBody = "";
  if (status === "ready") {
    const block = pickupBlock(o);
    readyBody = `<p style="font-size:15px;line-height:1.55;margin:0">Your order is bagged with your name and waiting at the building's front desk.</p>` +
      (block || infoBox("Pickup", `<p style="margin:0">21515 Vanowen St, Canoga Park, CA 91303. Give your name at the front desk and ask for your Lumevina order.</p>`));
  }
  const mail: Record<string, [string, string, string]> = {
    ready: [`Your order ${o.ref} is ready for pickup`, `Ready for you${first ? ", " + esc(first) : ""}`, readyBody],
    shipped: [`Your order ${o.ref} has shipped`, `It's on its way${first ? ", " + esc(first) : ""}`, `<p style="font-size:15px;line-height:1.55">Your order shipped${carrier && carrier !== "Other" ? " by " + carrier : ""}. Tracking number: <strong>${esc(t ?? "")}</strong></p>` + (t && carrier !== "Other" ? button(trackUrl(t), "Track your package") : "")],
    delivered: [`Your order ${o.ref} was delivered`, `Delivered${first ? ", " + esc(first) : ""}`, `<p style="font-size:15px;line-height:1.55">Your order shows as delivered. Anything missing or damaged? Reply to this email and Evelyn will make it right.</p>`],
  };
  if (mail[status]) emailed = await sendEmail(o.email, mail[status][0], page(mail[status][1], `<p style="margin:0 0 12px;font-size:13px;color:#6B625A">Order number <strong style="color:#171717">${esc(o.ref)}</strong></p>` + mail[status][2]));
  return { order: after, emailed };
}
