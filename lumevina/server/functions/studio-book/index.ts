// Lumevina — Supabase Edge Function: studio-book (v3)
//
// Evelyn's appointments, from her dashboard (Lumevina Studio → Appointments).
// Everything takes her sign-in (x-studio-key; _shared/studio.ts).
//
// POST { action: "list", from, to }      → { bookings }  with each client's card, phone, notes,
//                                           pre-visit form, membership and points
// POST { action: "quote", id, services?, products?, tip_cents?, discount_cents?, gift_code?, points? }
//                                         → { quote }  what's due, line by line, before charging
// POST { action: "checkout", id, method: "card" | "cash" | "other" | "link" | "tap_app", unmatched?, ...the same }
//   tap_app (Dec 9 2026): Evelyn already charged the client with Tap to Pay in the Stripe app; that payment is found by its
//   amount and gets the client's name, or { reason: "tap_not_found" } until she says to record it anyway (unmatched: true)
//   card: charged to the card on file now. link: a Stripe page the client pays on
//   their phone (→ { url }); the webhook finishes it. cash / other: recorded.
//   → { ok, quote, points } or { reason } (a declined card: try the link instead)
// POST { action: "fee", id, kind: "late_cancel" | "no_show", cents? }  charges the card on file:
//   late cancellation / move: 50% of the service; a no-show: 100% (each less a deposit
//   already kept), unless she says otherwise; a no-show is marked no-show either way
// POST { action: "no_show", id }        marks it, without a fee
// POST { action: "cancel", id, refund? }  Evelyn cancels: the deposit is refunded (unless refund: false),
//                                          a membership facial comes back, the client is told
// POST { action: "book", services, date, start_min, name, email, phone?, sms_ok?, note?,
//        use_membership?, request_card?, deposit_paid_cents? }  she books for a client (any time, her hours don't apply);
//   deposit_paid_cents (Dec 11 2026): a deposit the client already paid somewhere else (GlossGenius), taken off at checkout
// POST { action: "deposit_set", id, cents }   change that deposit (0 takes it off); only one paid outside the website
// POST { action: "card_link", id }      emails the client a page to put a card on file
// POST { action: "waitlist" }           → { waitlist } upcoming days
// POST { action: "waitlist_remove", id }
//
// Deploy:  supabase functions deploy studio-book --no-verify-jwt

// deno-lint-ignore-file no-explicit-any
import { buffersFor, loadServiceSettings } from "../_shared/service-settings.ts";
import { CATALOG } from "../_shared/catalog.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { studioGate } from "../_shared/studio.ts";
import { EMAIL, getContact, norm, upsertContact } from "../_shared/contacts.ts";
import { chargeOnFile, claimTap, customerFor, findTap, stripe } from "../_shared/stripe.ts";
import { cardOnly, payLaterOn } from "../_shared/paylater.ts";
import { cancelBooking, cardFor, chargeFee, confirmBooking, fmtWhen, lateFeeCents, names, noShowFeeCents, priceVisit, sendBookingMessage, site } from "../_shared/bookings.ts";
import { completeVisit, quoteVisit } from "../_shared/visits.ts";
import { expiresAt, payUrl, visitSession } from "../_shared/paylink.ts";
import { addVisitTip } from "../_shared/tips.ts";
import { PLANS } from "../_shared/membership.ts";
import { addBooking, removeBooking } from "../_shared/google.ts";
import { esc, money, page, sendEmail } from "../_shared/mail.ts";
import { holidayOf } from "../_shared/holiday-book.ts";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-studio-key" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }

  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  await loadServiceSettings(db).catch(() => null);   // her prices and lengths (dashboard → Services) onto CATALOG
  const one = async () => {
    const { data } = await db.from("bookings").select("*").eq("id", String(body.id ?? "")).maybeSingle();
    return data ?? null;
  };
  const input = () => ({
    services: Array.isArray(body.services) ? body.services.map(String) : undefined,
    products: Array.isArray(body.products) ? body.products : [],
    tip_cents: body.tip_cents, discount_cents: body.discount_cents, gift_code: body.gift_code, points: body.points,
    product_discount_cents: body.product_discount_cents,   // the products' part of the discount: what sales tax is figured on
  });
  /** the card that pays: the booking's, else the client's on file, else their membership's */
  const cardOf = (b: any) => cardFor(db, b);

  switch (body.action) {
    case "list": {
      const from = DAY.test(body.from) ? body.from : new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
      const to = DAY.test(body.to) ? body.to : new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
      const { data } = await db.from("bookings").select("*").gte("date", from).lte("date", to)
        .in("status", ["held", "completed", "no_show", "cancelled"]).order("date").order("start_min").limit(400);
      const rows = data ?? [];
      // Dec 11 2026: lengths used to be rounded up to half hours (a 65-minute facial was kept as 90), which hid real openings.
      // Upcoming appointments saved that way shrink to her real minutes, once, here; their Google Calendar copy follows
      // (the website skips that copy only when its times match the booking). Never made longer.
      const today = new Date().toISOString().slice(0, 10);
      let fixed = 0;
      for (const b of rows) {
        if (fixed >= 25 || b.status !== "held" || b.date < today || b.dur_min % 30) continue;
        const ids: string[] = b.services ?? [];
        if (!ids.length || ids.some((id) => !CATALOG[id])) continue;
        const real = Math.ceil(Math.max(15, ids.reduce((a, id) => a + CATALOG[id].dur_min, 0)) / 30) * 30;   // half hours until the database check is loosened
        if (!(real < b.dur_min)) continue;
        const { error } = await db.from("bookings").update({ dur_min: real }).eq("id", b.id).eq("status", "held");
        if (error) { console.error("length fix", b.id, error.message); continue; }
        fixed++;
        b.dur_min = real;
        try {
          if (b.google_event_id) await removeBooking(b.google_event_id);
          const gid = await addBooking({ id: b.id, date: b.date, start_min: b.start_min, dur_min: real, title: `${names(ids)} · ${b.guest_name}`, note: b.note ?? "" });
          await db.from("bookings").update({ google_event_id: gid ?? null }).eq("id", b.id);
          b.google_event_id = gid ?? null;
        } catch (e) { console.error("google", String(e)); }
      }
      const emails = [...new Set(rows.map((b: any) => norm(b.guest_email)).filter(Boolean))];
      const [{ data: cs }, { data: forms }, { data: ms }, { data: rs }] = await Promise.all([
        db.from("contacts").select("email, phone, notes, card_label, visits, last_visit, source").in("email", emails),
        db.from("intake_forms").select("email, signed_at").in("email", emails),
        db.from("memberships").select("email, plan, status, credits").in("email", emails).neq("status", "cancelled"),
        db.from("form_responses").select("email, questions, answers, flags, reviewed_at, signed_at").in("email", emails).order("signed_at", { ascending: false }).limit(1500),
      ]);
      // Dec 8 2026: what they told her for the appointment itself (robe size, quiet or chat), newest answer each, and the
      // flagged answers on their signed forms she hasn't reviewed yet
      const prefsOf = (e: string) => {
        const out: { label: string; answer: string }[] = [], seen = new Set<string>();
        for (const r of (rs ?? []).filter((x: any) => x.email === e)) {
          for (const q of (r.questions ?? []) as any[]) {
            if (!q.appt || q.staff || seen.has(q.id)) continue;
            const a = r.answers?.[q.id];
            if (a == null || a === "" || (Array.isArray(a) && !a.length)) continue;
            seen.add(q.id);
            out.push({ label: typeof q.appt === "string" ? q.appt : String(q.label).split("\n")[0].slice(0, 48), answer: Array.isArray(a) ? a.join(", ") : a === "yes" ? "Yes" : a === "no" ? "No" : String(a).slice(0, 160) });
          }
        }
        return out.slice(0, 8);
      };
      const toReview = (e: string) => (rs ?? []).filter((x: any) => x.email === e && x.flags?.length && !x.reviewed_at).reduce((n: number, x: any) => n + x.flags.length, 0);
      const by = (list: any[] | null, e: string) => (list ?? []).find((x: any) => x.email === e) ?? null;
      return json({ bookings: rows.map((b: any) => {
        const e = norm(b.guest_email), c = by(cs, e), m = by(ms, e);
        return {
          id: b.id, date: b.date, start_min: b.start_min, dur_min: b.dur_min, services: b.services, names: names(b.services),
          name: b.guest_name, email: e, phone: b.phone || c?.phone || null, note: b.note, status: b.status, source: b.source,
          deposit_cents: b.deposit_cents, paid_cents: b.paid_cents ?? 0, total_cents: b.total_cents,
          deposit_outside: (b.paid_cents ?? 0) > 0 && !b.stripe_payment_intent,
          overlap_ok: !!b.overlap_ok,
          card: b.card_label || c?.card_label || null, member: m ? { plan: PLANS[m.plan]?.name, credits: m.credits } : null,
          membership_facial: !!b.membership_id, intake: !!by(forms, e) || (rs ?? []).some((x: any) => x.email === e), previsit: !!by(forms, e), notes: c?.notes ?? null, visits: c?.visits ?? 0,
          prefs: prefsOf(e), to_review: toReview(e),
          from_glossgenius: c?.source === "glossgenius", cancel_kind: b.cancel_kind, fee_cents: b.fee_cents, fee_kind: b.fee_kind, fee_waived: !!b.fee_waived_at,
          balance_paid_cents: b.balance_paid_cents, tip_cents: b.tip_cents, checkout: b.checkout ? { method: b.checkout.method, charged_cents: b.checkout.charged_cents } : null,
          link_pending: !!b.checkout?.pending,
          // the holiday sale (Dec 2026): the locked special and the Glow Premium gift to remember (_shared/holiday-book.ts)
          holiday: holidayOf(b) ? { label: holidayOf(b)!.label, glow_gift: !!holidayOf(b)!.glow_gift, off_cents: holidayOf(b)!.special?.off_cents ?? 0 } : null,
        };
      }), features: { tap_app: true } });   // Checkout offers Tap to Pay only once this server understands it
    }

    case "move": {
      // Evelyn moves an appointment to another day or time (Studio → Calendar, Dec 2 2026). Her hours don't bind her;
      // another booking at that time does (the bookings table's no-overlap rule). No fee, and it doesn't use up the client's
      // one online move. The client gets the "moved" email; her Google Calendar follows.
      const b = await one();
      if (!b || b.status !== "held") return json({ reason: "not_found" }, 404);
      const date = String(body.date ?? ""), start = Math.round(Number(body.start_min));
      if (!DAY.test(date) || !(start >= 0 && start < 1440) || start % 15) return json({ reason: "time" }, 400);
      const from = fmtWhen(b.date, b.start_min);
      const { data: moved, error } = await db.from("bookings").update({ date, start_min: start, google_event_id: null, ...(b.overlap_ok ? { overlap_ok: false } : {}) }).eq("id", b.id).eq("status", "held").select("*").single();
      if (error) {
        const taken = String(error.message ?? "").includes("no_overlap") || error.code === "23P01";
        return json({ reason: taken ? "slot_taken" : "failed" }, taken ? 409 : 500);
      }
      try {
        if (b.google_event_id) await removeBooking(b.google_event_id);
        const gid = await addBooking({ id: b.id, date, start_min: start, dur_min: b.dur_min, title: `${names(b.services)} · ${b.guest_name}`, note: b.note ?? "" });
        if (gid) await db.from("bookings").update({ google_event_id: gid }).eq("id", b.id);
      } catch (e) { console.error("google", String(e)); }
      if (body.tell !== false) await sendBookingMessage(db, moved, "moved", { from }).catch((e) => console.error("moved email", String(e)));
      return json({ ok: true, booking: { id: moved.id, date: moved.date, start_min: moved.start_min } });
    }

    case "edit": {
      // Evelyn changes an appointment (Studio → Calendar → Edit, Dec 11 2026): day, time, treatments and add-ons, the client's
      // name, mobile and note. Her hours don't bind her; another booking does, unless she taps "Save anyway" (overlap_ok).
      // Any discount already on it (a reward, an opening's price, a membership) stays: the total moves only by the
      // difference in list prices. Checkout prices the treatments that are on it then. A deposit already paid stays as it is.
      const b = await one();
      if (!b || b.status !== "held") return json({ reason: "not_found" }, 404);
      const date = body.date === undefined ? b.date : String(body.date);
      const start = body.start_min === undefined ? b.start_min : Math.round(Number(body.start_min));
      if (!DAY.test(date) || !(start >= 0 && start < 1440)) return json({ reason: "time" }, 400);
      let services: string[] = b.services ?? [];
      if (Array.isArray(body.services)) {
        services = body.services.map(String).filter((id: string, i: number, a: string[]) => a.indexOf(id) === i).slice(0, 6);
        if (!services.length || services.some((id) => !CATALOG[id])) return json({ reason: "services" }, 400);
        // a membership facial keeps the facial the membership paid for; add-ons around it can change
        if (b.membership_id && (b.services ?? []).length && !services.includes(b.services[0])) return json({ reason: "member" }, 400);
      }
      const list = (ids: string[]) => ids.reduce((a, id) => a + (CATALOG[id]?.price_cents ?? 0), 0);
      const sameSvc = services.length === (b.services ?? []).length && services.every((id, i) => id === b.services[i]);
      const settings = await loadServiceSettings(db);
      const dur = sameSvc ? b.dur_min : Math.ceil(Math.max(15, services.reduce((a, id) => a + (CATALOG[id]?.dur_min ?? 0), 0)) / 30) * 30;   // half hours until the database check is loosened
      const buf = sameSvc ? { pre: b.pre_min, post: b.post_min } : buffersFor(settings, services);
      const timeChanged = date !== b.date || start !== b.start_min || dur !== b.dur_min || buf.pre !== b.pre_min || buf.post !== b.post_min;
      const patch: Record<string, unknown> = {
        date, start_min: start, services, dur_min: dur, pre_min: buf.pre, post_min: buf.post,
        total_cents: sameSvc ? b.total_cents : Math.max(0, (b.total_cents ?? 0) + list(services) - list(b.services ?? [])),
      };
      if (body.name !== undefined) { const n = clip(body.name, 120); if (!n) return json({ reason: "name" }, 400); patch.guest_name = n; }
      if (body.phone !== undefined) patch.phone = clip(body.phone, 40) || null;
      if (body.note !== undefined) patch.note = clip(body.note, 500) || null;
      // "Save anyway" double-books on purpose; a double-booked one moved to a new time goes back under the usual rule
      if (body.overlap_ok === true) patch.overlap_ok = true;
      else if (b.overlap_ok && timeChanged) patch.overlap_ok = false;
      if (timeChanged) patch.google_event_id = null;
      const { data: e, error } = await db.from("bookings").update(patch).eq("id", b.id).eq("status", "held").select("*").single();
      if (error) {
        const taken = String(error.message ?? "").includes("no_overlap") || error.code === "23P01";
        return json({ reason: taken ? "slot_taken" : "failed" }, taken ? 409 : 500);
      }
      if (timeChanged || !sameSvc || patch.guest_name !== undefined) {
        try {
          if (b.google_event_id) await removeBooking(b.google_event_id);
          const gid = await addBooking({ id: e.id, date: e.date, start_min: e.start_min, dur_min: e.dur_min, title: `${names(e.services)} · ${e.guest_name}`, note: e.note ?? "" });
          if (gid) await db.from("bookings").update({ google_event_id: gid }).eq("id", e.id);
        } catch (err) { console.error("google", String(err)); }
      }
      const moved = date !== b.date || start !== b.start_min;
      let told = false;
      if (body.tell !== false && (moved || !sameSvc)) {
        told = await sendBookingMessage(db, e, moved ? "moved" : "updated", moved ? { from: fmtWhen(b.date, b.start_min) } : {}).catch((x) => { console.error("edit email", String(x)); return false; });
      }
      return json({ ok: true, told, booking: { id: e.id, date: e.date, start_min: e.start_min, dur_min: e.dur_min, services: e.services, names: names(e.services), total_cents: e.total_cents } });
    }

    case "quote": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      const q = await quoteVisit(db, b, input());
      const card = await cardOf(b);
      return json({ quote: { ...q, card: card?.label ?? null } });
    }

    case "checkout": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      if (!["held", "no_show"].includes(b.status)) return json({ reason: "status" }, 409);
      const method = ["card", "cash", "other", "link", "tap_app"].includes(body.method) ? body.method : "cash";
      const q = await quoteVisit(db, b, input());
      if (method === "tap_app") {
        if (q.charge_cents <= 0) return json(await completeVisit(db, b, input(), { method: "other", charged_cents: 0 }));
        const tap = await findTap(q.charge_cents);
        if (!tap.found) {
          if (body.unmatched !== true) return json({ reason: "tap_not_found", cents: q.charge_cents, checked: tap.checked }, 409);
          return json(await completeVisit(db, b, input(), { method, charged_cents: q.charge_cents }));
        }
        await claimTap(tap.id, { description: `Visit · ${b.guest_name || b.guest_email} · ${names(q.services)}`,
          metadata: { kind: "visit", booking_id: String(b.id), client: String(b.guest_name ?? "").slice(0, 120), email: norm(b.guest_email) } });
        return json({ ...(await completeVisit(db, b, input(), { method, charge_id: tap.id, charged_cents: q.charge_cents })), tap: { card: tap.card } });
      }
      if (method === "card") {
        const card = await cardOf(b);
        if (!card) return json({ reason: "no_card" }, 409);
        if (q.charge_cents > 0) {
          const r = await chargeOnFile({ customer: card.customer, paymentMethod: card.pm, cents: q.charge_cents,
            description: `Visit · ${names(q.services)}${q.tip_cents ? " + tip" : ""}`, metadata: { kind: "visit", booking_id: b.id },
            key: `visit-${b.id}-${q.charge_cents}` });
          if (!r.ok) return json({ reason: r.reason }, 402);
          if (!b.card_label) await db.from("bookings").update({ card_label: card.label, stripe_customer: card.customer, payment_method: card.pm }).eq("id", b.id);
          return json(await completeVisit(db, { ...b, card_label: card.label }, input(), { method, charge_id: r.id, charged_cents: q.charge_cents }));
        }
        return json(await completeVisit(db, b, input(), { method: "other", charged_cents: 0 }));
      }
      if (method === "link") {
        if (q.charge_cents <= 0) return json(await completeVisit(db, b, input(), { method: "other", charged_cents: 0 }));
        /* Dec 9 2026: the link opens pay.html: they pay on Stripe's page, then sign and add a tip (_shared/paylink.ts, tips.ts).
           A tip Evelyn already put on (an older Studio screen) goes straight to Stripe. */
        if (!q.tip_cents) {
          const url = await payUrl("v", b.id, site(), expiresAt(body.expires_days));
          if (url) {
            await db.from("bookings").update({ checkout: { pending: input() } }).eq("id", b.id);
            return json({ url, quote: q, tip_page: true });
          }
        }
        const s = await visitSession(db, b, q);
        if (!s.ok || !s.data?.url) return json({ reason: "payment_unavailable" }, 502);
        await db.from("bookings").update({ checkout: { pending: input(), session: s.data.id } }).eq("id", b.id);
        return json({ url: s.data.url, quote: q });
      }
      return json(await completeVisit(db, b, input(), { method, charged_cents: q.charge_cents }));
    }

    // ── sign & tip, after the visit is paid (_shared/tips.ts) ──
    case "tip": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      const r = await addVisitTip(db, b, body);
      return json(r, r.ok ? 200 : r.reason === "declined" || r.reason === "no_card" ? 402 : 409);
    }

    case "fee": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      const kind = body.kind === "no_show" ? "no_show" : "late_cancel";
      if (b.fee_cents || b.fee_waived_at) return json({ reason: "already" }, 409);
      const dflt = kind === "no_show" ? noShowFeeCents(b) : lateFeeCents(b);
      if (!Number(body.cents) && dflt < 100) return json({ reason: "covered" }, 409);   // the deposit kept already covers it
      const cents = Math.max(100, Math.min(50000, Math.round(Number(body.cents) || dflt)));
      const r = await chargeFee(db, b, kind, cents, "manual");
      if (!r.ok) return json({ reason: r.reason }, r.reason === "no_card" ? 409 : r.reason === "already" ? 409 : 402);
      const card = { label: r.card };
      if (kind === "no_show" && b.status === "held") await db.from("bookings").update({ status: "no_show" }).eq("id", b.id);
      await sendEmail(norm(b.guest_email), kind === "no_show" ? "Your missed Lumevina Aesthetics Spa appointment" : "Your cancellation / rescheduling fee at Lumevina Aesthetics Spa",
        page(kind === "no_show" ? "We missed you." : "About your cancellation.",
          `<p style="font-size:15px;line-height:1.55">${esc(names(b.services))}, ${esc(fmtWhen(b.date, b.start_min))}. As the booking policy says, a ${money(cents)} fee was charged to ${esc(card.label ?? "your card on file")}.</p>` +
          `<p style="font-size:15px;line-height:1.55">Questions? Just reply to this email.</p>`), Deno.env.get("OWNER_EMAIL") ?? undefined);
      return json({ ok: true, cents });
    }

    // Evelyn takes back a cancellation / rescheduling fee (it was charged by itself when the client cancelled): the money goes back to their card
    // and the booking is marked so the fee is never charged again.
    case "waive_fee": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      if (!b.fee_cents || !b.fee_charge) return json({ reason: "no_fee" }, 409);
      if (b.fee_waived_at) return json({ reason: "already" }, 409);
      const r = await stripe("refunds", { payment_intent: b.fee_charge, metadata: { kind: "fee_refund", booking_id: b.id } }, { idempotency: `fee-refund-${b.id}` });
      if (!r.ok) return json({ reason: String(r.data?.error?.code ?? "refund_failed") }, 402);
      await db.from("bookings").update({ fee_waived_at: new Date().toISOString() }).eq("id", b.id);
      await sendEmail(norm(b.guest_email), "Your cancellation / rescheduling fee is refunded",
        page("A refund, from me.",
          `<p style="font-size:15px;line-height:1.55">${esc(names(b.services))}, ${esc(fmtWhen(b.date, b.start_min))}. I've refunded the ${money(b.fee_cents)} cancellation / rescheduling fee to your card. It shows in a few days.</p>`),
        Deno.env.get("OWNER_EMAIL") ?? undefined);
      return json({ ok: true, cents: b.fee_cents });
    }

    case "no_show": {
      const b = await one();
      if (!b || b.status !== "held") return json({ reason: "status" }, 409);
      await db.from("bookings").update({ status: "no_show" }).eq("id", b.id);
      return json({ ok: true });
    }

    case "cancel": {
      const b = await one();
      if (!b) return json({ reason: "not_found" }, 404);
      const r = await cancelBooking(db, b, "evelyn", { refund: body.refund !== false });
      return r.ok ? json(r) : json({ reason: r.reason }, 409);
    }

    case "book": {
      const email = norm(body.email), name = clip(body.name, 120);
      if (!EMAIL.test(email) || !name) return json({ reason: "email" }, 400);
      const date = String(body.date ?? ""), start = Math.round(Number(body.start_min));
      if (!DAY.test(date) || !(start >= 0 && start < 1440)) return json({ reason: "time" }, 400);
      const price = await priceVisit(db, { services: Array.isArray(body.services) ? body.services.map(String) : [], date, start, email,
        signedIn: true, useMember: body.use_membership !== false });
      if (!price.ok) return json({ reason: price.reason }, 400);
      const c = await upsertContact(db, { email, name, phone: clip(body.phone, 40), sms_ok: !!body.sms_ok, source: "studio" });
      const m = price.covered ? price.member : null;
      // a deposit they already paid outside the website (moving clients over from GlossGenius): counted like one paid here,
      // at checkout and toward a late-cancellation fee, but never refunded from here (there's no Stripe payment to refund)
      const before = Math.max(0, Math.min(Math.round(Number(body.deposit_paid_cents) || 0), price.total_cents, 500000));
      const { data: b, error } = await db.from("bookings").insert({
        guest_name: name, guest_email: email, phone: clip(body.phone, 40) || null, sms_ok: !!body.sms_ok, note: clip(body.note, 500) || null,
        date, start_min: start, dur_min: price.dur_min, pre_min: price.pre_min, post_min: price.post_min, services: price.services, total_cents: price.total_cents, deposit_cents: before,
        source: "admin", membership_id: m?.id ?? null,
        // "Book anyway": she chose to double-book over another appointment (only sent when she taps it)
        ...(body.overlap_ok === true ? { overlap_ok: true } : {}),
      }).select("*").single();
      if (error) {
        const taken = String(error.message ?? "").includes("no_overlap") || error.code === "23P01";
        // the overlap_ok column isn't in the database yet (schema.sql not re-run)
        if (body.overlap_ok === true && String(error.message ?? "").includes("overlap_ok")) return json({ reason: "needs_setup" }, 500);
        return json({ reason: taken ? "slot_taken" : "failed" }, taken ? 409 : 500);
      }
      const onFile = m?.payment_method ? { customer: m.stripe_customer_id, payment_method: m.payment_method, card_label: m.card_label }
        : c?.payment_method ? { customer: c.stripe_customer, payment_method: c.payment_method, card_label: c.card_label } : {};
      const done = await confirmBooking(db, b.id, { ...onFile, paid_cents: before }, { firstBooking: false, quiet: true });
      let cardUrl: string | null = null;
      if (done.ok && !("payment_method" in onFile) && body.request_card) cardUrl = await cardLink(db, done.booking);
      return json({ ok: done.ok, id: b.id, card: (onFile as any).card_label ?? null, card_link_sent: !!cardUrl });
    }

    case "deposit_set": {
      const b = await one();
      if (!b || b.status !== "held") return json({ reason: "status" }, 409);
      if (b.stripe_payment_intent) return json({ reason: "paid_here" }, 409);   // paid on the website: Stripe's record stands
      const cents = Math.round(Number(body.cents));
      if (!(cents >= 0 && cents <= Math.min(b.total_cents ?? 500000, 500000))) return json({ reason: "amount" }, 400);
      await db.from("bookings").update({ deposit_cents: cents, paid_cents: cents }).eq("id", b.id);
      return json({ ok: true, cents });
    }

    case "card_link": {
      const b = await one();
      if (!b || b.status !== "held") return json({ reason: "status" }, 409);
      const url = await cardLink(db, b);
      return url ? json({ ok: true, url }) : json({ reason: "payment_unavailable" }, 502);
    }

    case "waitlist": {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await db.from("waitlist").select("*").gte("date", today).in("status", ["waiting", "offered"]).order("date").limit(100);
      return json({ waitlist: (data ?? []).map((w: any) => ({ ...w, names: names(w.services ?? []) })) });
    }
    case "waitlist_remove": {
      await db.from("waitlist").update({ status: "removed" }).eq("id", String(body.id ?? ""));
      return json({ ok: true });
    }
    default:
      return json({ error: "unknown action" }, 400);
  }
});

/** A Stripe page where the client puts a card on file for a booking Evelyn made; emailed to them. */
async function cardLink(db: any, b: any) {
  const c = await getContact(db, b.guest_email);
  const customer = await customerFor(norm(b.guest_email), b.guest_name ?? "", c?.stripe_customer);
  if (customer && !c?.stripe_customer) await db.from("contacts").update({ stripe_customer: customer }).eq("email", norm(b.guest_email));
  const s = await stripe("checkout/sessions", {
    mode: "setup", currency: "usd", customer: customer ?? undefined,
    success_url: `${site()}/?card=saved`, cancel_url: `${site()}/`,
    metadata: { kind: "card", booking_id: b.id }, setup_intent_data: { metadata: { kind: "card", booking_id: b.id } },
    custom_text: { submit: { message: "Nothing is charged now. Your card holds the time; cancelling or rescheduling less than 24 hours ahead, or a no-show, is charged 50% of the service price, and a no-show 100%." } },
  });
  if (!s.ok || !s.data?.url) return null;
  await sendBookingMessage(db, b, "card", { url: s.data.url });
  return String(s.data.url);
}
