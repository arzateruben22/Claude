// Lumevina — Supabase Edge Function: book (v3)
//
// Booking on the website, for real. The calendar (js/booking.js) sends the
// visit here; this function prices it from the server's own menu, checks
// her hours and both calendars, holds the time, and hands the client to
// Stripe's page to pay the deposit and keep the card on file (or just keep
// the card, when nothing is due). Stripe sends them back with ?booked=<token>
// and the webhook confirms it (../_shared/bookings.ts → confirmBooking). A
// member's facial, or a signed-in client with a card already on file and
// nothing due, is confirmed right away.
//
// POST { action: "create", services, date, start_min, name, email, phone?, sms_ok?, note?,
//        consent: { signature, policies: true }, flash?, offer?, ref_code?, points?, gift_code?, use_member?, returnUrl,
//        forms?: [{ form_id, answers, signed_name?, signature_png? }] }
//   offer: one of the Last-Minute Openings (its incentive is checked and priced here, _shared/openings.ts). Times are on the half hour,
//          except an opening's own exact time (1:15 PM): that start is allowed only with the opening it belongs to;
//   forms: Evelyn's forms for these services, filled in at the consent step, saved with the booking
//   → { url } (Stripe) or { confirmed: true, booking } or { reason }
//     reasons: services, time, hours, members_first, slot_taken, email, consent, payment_unavailable
//     (an extra Monday is for members until the Friday before: members_first)
// POST { action: "get", token }                       → { booking }   (the link in every email)
// POST { action: "cancel", token }                    → { kind: in_time | late, booking, fee? }
//   late (less than 24 hours ahead, or a Saturday): the deposit is kept and 50% of the service, less that deposit,
//   is charged to the card on file (get → late_fee_cents is the exact amount the website shows before they confirm)
//   (fee: { ok, cents, card } or { ok: false, reason }); reason "past" once the appointment time has passed
// POST { action: "reschedule", token, date, start_min, accept_late? } → { booking, fee? } or { reason }
//   (never a Saturday, and once per booking: reason "limit" after that). Less than 24 hours ahead it needs
//   accept_late: true (reason "late" with late_fee_cents otherwise), and then 50% of the service is charged.
// POST { action: "forms", token }                     → { forms, done }  the forms that go with this booking's
//   services (Evelyn's, dashboard → Forms) and the ones already signed
// POST { action: "forms_submit", token, responses: [{ form_id, answers, signed_name?, signature_png? }] } → { saved }
//   each checked against her form as it is now (required answers, a signature when it asks for one)
// POST { action: "release", token }   back from Stripe without finishing: frees the time
// POST { action: "waitlist", date, services, name, email, phone?, sms_ok? }
// POST { action: "mine" }  + the client's sign-in → { bookings } upcoming and recent
//
// Deploy:  supabase functions deploy book --no-verify-jwt
// Secrets: STRIPE_SECRET_KEY, SITE_URL (+ the email, text and calendar ones)

// deno-lint-ignore-file no-explicit-any
import { kindOf } from "../_shared/treatments.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { CATALOG } from "../_shared/catalog.ts";
import { addBooking, removeBooking } from "../_shared/google.ts";
import { clashes, takenBetween } from "../_shared/taken.ts";
import { fitsHours, isExtraMonday, loadHours, MEMBERS_FIRST_HOURS, type Hours } from "../_shared/hours.ts";
import { isLive, memberFor } from "../_shared/membership.ts";
import { EMAIL, getContact, norm, upsertContact } from "../_shared/contacts.ts";
import { blocksUnder } from "../_shared/points.ts";
import { customerFor, embedOn, sessionReply, stripe } from "../_shared/stripe.ts";
import { alertFailure, notifyOwner } from "../_shared/notify.ts";
import { formsForServices, loadServiceSettings } from "../_shared/service-settings.ts";
import { onOpening } from "../_shared/openings.ts";
import { tooMany } from "../_shared/guard.ts";
import { isHolidayBonus } from "../_shared/gifts.ts";
import { bonusRefusal } from "../_shared/holiday-gift.ts";
import { TOKEN as REQ_TOKEN, checkResponse, declineRequest, lastAnswers, openRequest, submitRequest } from "../_shared/form-requests.ts";
import {
  BOOK_LEAD_HOURS, CANCEL_HOURS, LATE_RATE, chargeFee, isLate, lateFeeCents, serviceCents, cancelBooking, confirmBooking, fmtWhen, hoursUntil, isSaturday, moveBlock, movesLeft, names, priceVisit, sendBookingMessage, site,
} from "../_shared/bookings.ts";
import { holidayOf } from "../_shared/holiday-book.ts";
import { HOLIDAY, facialVisitOk } from "../_shared/holiday.ts";

/** What Stripe's page says beside the button: the policy the client agrees to (the cancellation / rescheduling fee is charged automatically). */
const POLICY_AT_PAYMENT = `Your card stays on file for this visit. Move or cancel up to 24 hours ahead and your deposit moves with you; an appointment can be moved once. Cancelling or rescheduling less than 24 hours ahead, or cancelling a Saturday appointment, charges 50% of the service price to this card automatically (your deposit counts toward it).`;
const POLICY_AT_CARD = `Nothing is charged now. Your card holds the time. An appointment can be moved once. Cancelling or rescheduling less than 24 hours ahead, or cancelling a Saturday appointment, charges 50% of the service price to this card automatically; a missed appointment is charged 100% of the service.`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /^[0-9a-f]{32}$/;
const AHEAD_DAYS = 62;
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
/** Where Stripe sends them back: the page that called, on her site (or, before SITE_URL is set, the page's own origin). */
const returnTo = (req: Request, url: unknown, site: string) => {
  const u = String(url ?? "");
  const home = site || req.headers.get("origin") || "";
  return /^https:\/\//.test(u) && home && u.startsWith(home) ? u.split(/[?#]/)[0] : (site || home) + "/";
};
/** An extra Monday still in its members-first days, for someone who isn't a member. */
const membersOnly = async (db: any, h: Hours, date: string, email: string) =>
  isExtraMonday(h, date) && hoursUntil(date, 0) > MEMBERS_FIRST_HOURS && !isLive(await memberFor(db, email));

/** What the website shows about a booking (never the card itself). */
const view = (b: any) => ({
  token: b.manage_token, status: b.status, date: b.date, start_min: b.start_min, dur_min: b.dur_min,
  services: b.services, names: names(b.services), when: fmtWhen(b.date, b.start_min),
  name: b.guest_name, deposit_cents: b.deposit_cents, paid_cents: b.paid_cents ?? 0, total_cents: b.total_cents,
  member: !!b.membership_id, card: b.card_label ?? null, points_earned: b.points_earned ?? 0, reward: b.reward ?? null,
  cancel_kind: b.cancel_kind ?? null,
  holiday: holidayOf(b) ? { label: holidayOf(b)!.label, glow_gift: !!holidayOf(b)!.glow_gift, month: HOLIDAY.facials.visitFrom.slice(0, 7) } : null,
  free_change: b.status === "held" && hoursUntil(b.date, b.start_min) >= CANCEL_HOURS && !isSaturday(b.date),
  saturday: isSaturday(b.date),
  moves_left: movesLeft(b), late: b.status === "held" && isLate(b),
  service_cents: serviceCents(b), late_fee_cents: lateFeeCents(b), fee_cents: b.fee_cents ?? null,
});

/** A client's answers to Evelyn's forms, checked against each form as it is now: the rows to save, or the form that's missing something. */
/** Her forms minus the ones this signed-in client already signed at the current version (everyone else signs each). */
const notYetSigned = async (db: any, email: string | null, forms: any[]) => {
  if (!email || !forms.length) return forms;
  const { data } = await db.from("form_responses").select("form_id, form_version").eq("email", email).in("form_id", forms.map((f) => f.id));
  const best = new Map<string, number>();
  for (const r of data ?? []) best.set(r.form_id, Math.max(best.get(r.form_id) ?? 0, Number(r.form_version) || 1));
  // a form she asks before every visit (ProCell consent) is asked each time; the rest only until signed at this version
  return forms.filter((f) => f.everyVisit || (best.get(f.id) ?? 0) < (f.version ?? 1));
};

const formRows = (b: any, forms: any[], responses: any[]) => {
  const rows: any[] = [];
  for (const f of forms) {
    const r = responses.find((x: any) => String(x?.form_id ?? "") === f.id);
    if (!r) return { ok: false as const, form_id: f.id };
    const c = checkResponse(f, r, b.date);
    if ("reason" in c) return { ok: false as const, form_id: f.id };
    rows.push({
      booking_id: b.id, for_booking: b.id, for_date: b.date, email: norm(b.guest_email), name: b.guest_name, form_id: f.id, form_title: f.title, form_kind: f.kind,
      form_version: f.version ?? 1, questions: f.questions, answers: c.answers, signed_name: c.signed_name, signature_png: c.signature_png,
      signed_at: new Date().toISOString(), flags: c.flags.length ? c.flags : null, guardian: c.guardian,
    });
  }
  return { ok: true as const, rows };
};
/** Answers that need her review: one Studio alert for the visit, before she treats. */
const flagAlert = async (db: any, b: any, rows: any[]) => {
  const hits = rows.filter((r) => r.flags?.length);
  if (!hits.length) return;
  await notifyOwner(db, { kind: "booking", url: "dashboard.html#appointments", email: true, title: `⚑ Review before treating: ${b.guest_name || b.guest_email}`,
    body: `${fmtWhen(b.date, b.start_min)}. ` + hits.map((r) => r.form_title + ": " + r.flags.map((x: any) => x.answer + " — " + String(x.label).slice(0, 80)).join("; ")).join(" · ") }).catch(() => null);
};

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };

// anything that throws reaches Evelyn as an alert, and the page gets { reason: "failed" } (its "something went wrong on
// our end" message) instead of a bare error that read as "check your connection" (Dec 9 2026)
Deno.serve(async (req) => {
  try { return await handle(req); }
  catch (e) {
    console.error("book", e);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await alertFailure(db, "The booking page hit an error", `A client's request to the booking page failed.\n\n${String((e as Error)?.message ?? e).slice(0, 300)}`);
    return new Response(JSON.stringify({ reason: "failed" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // a signed-in client (their own token, not the public key)
  let signedIn: string | null = null, clientId: string | null = null;
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (jwt && jwt !== Deno.env.get("SUPABASE_ANON_KEY")) {
    const { data } = await db.auth.getUser(jwt);
    if (data.user?.email) { signedIn = norm(data.user.email); clientId = data.user.id; }
  }
  const byToken = async () => {
    const t = String(body.token ?? "");
    if (!TOKEN.test(t)) return null;
    const { data } = await db.from("bookings").select("*").eq("manage_token", t).maybeSingle();
    return data ?? null;
  };

  switch (body.action) {
    case "create": {
      const email = norm(body.email);
      const name = clip(body.name, 120);
      if (!EMAIL.test(email) || !name) return json({ reason: "email" }, 400);
      // a held time blocks the calendar for half an hour: a few tries is plenty for a person
      if (await tooMany(db, req, "book", 6, 30, email)) return json({ reason: "slow_down" }, 429);
      if (signedIn && signedIn !== email) return json({ reason: "email" }, 400);   // signed in: books as themselves
      if (!clip(body.consent?.signature, 200)) return json({ reason: "consent" }, 400);
      // "I've read and agree to the booking policies", ticked above the button that confirms (js/policy-sheet.js)
      if (body.consent?.policies !== true) return json({ reason: "policies" }, 400);
      const date = String(body.date ?? ""), start = Math.round(Number(body.start_min));
      if (!DAY.test(date) || !(start >= 0 && start < 1440) || start % 5) return json({ reason: "time" }, 400);
      const lead = hoursUntil(date, start);
      if (lead < BOOK_LEAD_HOURS || lead > AHEAD_DAYS * 24) return json({ reason: "time" }, 400);

      const price = await priceVisit(db, {
        services: Array.isArray(body.services) ? body.services.map(String) : [], date, start, email,
        signedIn: !!signedIn, flash: !!body.flash, offer: clip(body.offer, 40), refCode: body.ref_code, useMember: body.use_member !== false,
        reward: clip(body.reward, 20),
        // the holiday sale (Dec 2026): the page says it showed the holiday price (holiday: true), or the server applies it when it qualifies
        holiday: body.holiday === true ? "claim" : "auto",
      });
      if (!price.ok) return json({ reason: price.reason }, 400);
      // the half hour is the grid; only an opening's own exact time (a gap she opened at 1:15) may sit off it
      if (start % 30 && !price.offer) return json({ reason: "time" }, 400);

      // her hours, then everything already on her day (website bookings and her other calendar), each with the time she
      // keeps around it, and this visit's own prep before and clean-up after (Studio → Services)
      const hours = await loadHours(db);
      if (!fitsHours(hours, date, start, price.dur_min)) return json({ reason: "hours" }, 409);
      if (await membersOnly(db, hours, date, email)) return json({ reason: "members_first" }, 409);
      {
        const { busy } = await takenBetween(db, date, date);
        if (clashes(busy[date] ?? [], start, price.dur_min, price.pre_min, price.post_min)) return json({ reason: "slot_taken" }, 409);
      }

      // what's due now: the deposit, less points (signed in, up to half), a gift and a carried-over deposit
      const contact = await upsertContact(db, { email, name, phone: clip(body.phone, 40), sms_ok: !!body.sms_ok });
      let due = price.deposit_cents, points = 0, gift = 0, giftCode: string | null = null, credit = 0;
      // Glow Points are this visit's one reward: only when nothing else is on it (and up to half the deposit)
      if (signedIn && Number(body.points) > 0 && due > 0 && !price.reward && !price.holiday) {
        const use = await blocksUnder(db, email, Number(body.points), Math.floor(due / 2));
        points = use.points;
        due -= use.cents;
      }
      const code = clip(body.gift_code, 20).toUpperCase();
      if (code) {
        const { data: g } = await db.from("gift_cards").select("*").eq("code", code).maybeSingle();
        // the holiday $25 bonus (_shared/holiday-gift.ts): only a full-price facial Jan 1–Mar 31 with nothing else on the booking
        if (g && isHolidayBonus(g)) { const why = bonusRefusal(g, { date, services: price.services, price, points }); if (why) return json({ reason: why }, 400); }
        if (g && g.status === "active" && g.balance_cents > 0) {
          giftCode = code;
          if (g.kind === "service") { if (price.services.includes(g.service_id)) due = 0; }   // used up at the visit
          else { gift = Math.min(g.balance_cents, due); due -= gift; }
        }
      }
      if (due > 0 && contact?.deposit_credit_cents > 0 && contact.deposit_credit_until && date <= contact.deposit_credit_until) {
        credit = Math.min(contact.deposit_credit_cents, due);
        due -= credit;
      }

      // bookings.client_id must point at a row in the clients table, and sign-in alone doesn't make one (Dec 9 2026: every
      // signed-in booking failed on it). Without that row the booking is saved by email, like a guest's, instead of failing.
      if (clientId) {
        const { data: row } = await db.from("clients").select("id").eq("id", clientId).maybeSingle();
        if (!row) clientId = null;
      }

      // hold the time (the database refuses an overlap, cleaning time included)
      const m = price.covered ? price.member : null;
      const { data: b, error } = await db.from("bookings").insert({
        client_id: clientId, guest_name: name, guest_email: email, phone: clip(body.phone, 40) || null, sms_ok: !!body.sms_ok,
        note: clip(body.note, 500) || null, consent: { signature: clip(body.consent?.signature, 200), signedAt: new Date().toISOString(), policiesAck: true, policy: { cancelHours: CANCEL_HOURS, lateRate: LATE_RATE },
          ...(price.holiday ? { holiday: price.holiday } : {}) },   // the holiday special, locked into the booking (_shared/holiday-book.ts)
        date, start_min: start, dur_min: price.dur_min, pre_min: price.pre_min, post_min: price.post_min, services: price.services,
        total_cents: price.total_cents, deposit_cents: price.deposit_cents, points_redeemed: points,
        flash: price.flash, referral_code: price.referral, source: body.source === "app" ? "app" : "web",
        offer_id: price.offer?.id ?? null, offer_label: price.offer?.label ?? null, offer_cents: price.offer?.cents ?? 0,
        reward: points > 0 ? "points" : price.reward, reward_cents: price.reward_cents,
        membership_id: m?.id ?? null, gift_code: giftCode, gift_applied_cents: gift, credit_applied_cents: credit,
      }).select("*").single();
      if (error) {
        const taken = String(error.message ?? "").includes("no_overlap") || error.code === "23P01";
        if (!taken) {
          console.error("booking", error);
          await alertFailure(db, "A client couldn't book on the website",
            `${name} (${email}) tried to book ${names(price.services)} for ${fmtWhen(date, start)}, and it didn't save. Reach out to book them yourself.\n\nTechnical detail: ${String(error.message ?? error.code ?? "").slice(0, 300)}`);
        }
        return json({ reason: taken ? "slot_taken" : "failed" }, taken ? 409 : 500);
      }

      // Evelyn's forms are no longer filled in when booking (Dec 8 2026): she texts clients the link before the visit and they
      // complete them 24 hours ahead (form_request). Forms sent by an older open page are ignored.
      const fs: any[] = [];
      if (fs.length) {
        const rows = formRows(b, fs, Array.isArray(body.forms) ? body.forms : []);
        if (!rows.ok) {
          await db.from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("status", "pending");
          return json({ reason: "forms", form_id: rows.form_id }, 400);
        }
        const { error: fe } = await db.from("form_responses").upsert(rows.rows, { onConflict: "booking_id,form_id" });
        if (fe) console.error("forms", fe);
        else await flagAlert(db, b, rows.rows);
      }

      // nothing due and a card already on file (a member's, or theirs when signed in): booked now
      const onFile = m?.payment_method ? { customer: m.stripe_customer_id, payment_method: m.payment_method, card_label: m.card_label }
        : signedIn && contact?.payment_method ? { customer: contact.stripe_customer, payment_method: contact.payment_method, card_label: contact.card_label } : null;
      if (due === 0 && onFile) {
        const done = await confirmBooking(db, b.id, { ...onFile, paid_cents: 0 });
        return json({ confirmed: true, booking: view(done.ok ? done.booking : b), points: done.ok ? done.points : null });
      }

      // Stripe's page: pay the deposit and keep the card, or just keep the card
      const back = returnTo(req, body.returnUrl, site());
      const customer = await customerFor(email, name, contact?.stripe_customer);
      if (customer && !contact?.stripe_customer) await db.from("contacts").update({ stripe_customer: customer }).eq("email", email);
      const what = `${names(price.services)}, ${fmtWhen(date, start)}`;
      const meta = { kind: "booking", booking_id: b.id };
      const params: Record<string, unknown> = {
        customer: customer ?? undefined, customer_email: customer ? undefined : email,
        success_url: `${back}?booked=${b.manage_token}`, cancel_url: `${back}?booked=cancelled&b=${b.manage_token}#book`,
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60, metadata: meta,
      };
      if (due > 0) Object.assign(params, {
        mode: "payment",
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: due, product_data: { name: `Deposit · ${names(price.services)}`, description: fmtWhen(date, start) + ". It goes toward your total." } } }],
        // card-only by design: the card is kept for the cancellation / rescheduling fee, and Klarna / Afterpay / Affirm can't save one (_shared/paylater.ts)
        payment_intent_data: { setup_future_usage: "off_session", description: `Deposit · ${what}`, metadata: meta },
        custom_text: { submit: { message: POLICY_AT_PAYMENT } },
      });
      else Object.assign(params, {
        mode: "setup", currency: "usd",
        setup_intent_data: { description: `Card on file · ${what}`, metadata: meta },
        custom_text: { submit: { message: POLICY_AT_CARD } },
      });
      const s = await stripe("checkout/sessions", embedOn(params, body.embedded));
      if (!s.ok || !(s.data?.url || s.data?.client_secret)) {
        await db.from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("status", "pending");
        await alertFailure(db, "A client couldn't reach the payment step",
          `${name} (${email}) tried to book ${names(price.services)} for ${fmtWhen(date, start)}, but Stripe didn't open the payment page, so the time wasn't held. Reach out to book them yourself.\n\nTechnical detail: ${String(s.data?.error?.message ?? s.status).slice(0, 300)}`);
        return json({ reason: "payment_unavailable" }, 502);
      }
      await db.from("bookings").update({ stripe_session: s.data.id }).eq("id", b.id);
      return json({ ...sessionReply(s.data), token: b.manage_token, due_cents: due });
    }

    case "get": {
      const b = await byToken();
      if (!b) return json({ reason: "not_found" }, 404);
      return json({ booking: view(b) });
    }

    case "release": {
      const b = await byToken();
      if (b?.status === "pending") {
        await db.from("bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", b.id).eq("status", "pending");
        if (b.stripe_session) await stripe(`checkout/sessions/${b.stripe_session}/expire`, {});
      }
      return json({ ok: true });
    }

    case "cancel": {
      const b = await byToken();
      if (!b) return json({ reason: "not_found" }, 404);
      const r = await cancelBooking(db, b, "client");
      if (!r.ok) return json({ reason: r.reason }, 409);
      const { data: after } = await db.from("bookings").select("*").eq("id", b.id).maybeSingle();
      const fee = r.fee ? (r.fee.ok ? { ok: true, cents: r.fee.cents, card: r.fee.card } : { ok: false, reason: r.fee.reason }) : null;
      return json({ kind: r.kind, booking: view(after ?? b), fee });
    }

    case "reschedule": {
      const b = await byToken();
      if (!b) return json({ reason: "not_found" }, 404);
      const blocked = moveBlock(b, { acceptLate: body.accept_late === true });   // status, saturday, limit, or late (not accepted yet)
      if (blocked) return json({ reason: blocked, late_fee_cents: lateFeeCents(b) }, 409);
      // a holiday special is for a visit Dec 18 2026–Jan 31 2027: moving it outside that window would keep the promo price on a visit
      // it was never for, so it is refused with a clear message; a move within the window keeps it, and a regular booking moved
      // into the window never gets it (a move never prices anything)
      if (holidayOf(b)?.special && !facialVisitOk(String(body.date ?? ""))) return json({ reason: "holiday_month" }, 409);
      const lateMove = isLate(b);
      const date = String(body.date ?? ""), start = Math.round(Number(body.start_min));
      if (!DAY.test(date) || !(start >= 0 && start < 1440) || start % 30) return json({ reason: "time" }, 400);
      const lead = hoursUntil(date, start);
      if (lead < BOOK_LEAD_HOURS || lead > AHEAD_DAYS * 24) return json({ reason: "time" }, 400);
      const hours = await loadHours(db);
      if (!fitsHours(hours, date, start, b.dur_min)) return json({ reason: "hours" }, 409);
      if (await membersOnly(db, hours, date, norm(b.guest_email))) return json({ reason: "members_first" }, 409);
      // an existing appointment can't be moved into one of the Last-Minute Openings
      if (await onOpening(db, date, start, b.dur_min)) return json({ reason: "opening" }, 409);
      try {
        if (b.google_event_id) await removeBooking(b.google_event_id);   // its own time shouldn't count against it
        const { busy } = await takenBetween(db, date, date);
        // its own row is still at the old time: leave it out when the day is the same
        const others = (busy[date] ?? []).filter(([a, z]) => !(date === b.date && a === b.start_min - (b.pre_min ?? 0) && z === b.start_min + b.dur_min + (b.post_min ?? 30)));
        if (clashes(others, start, b.dur_min, b.pre_min ?? 0, b.post_min ?? 30)) {
          if (b.google_event_id) await addBooking({ id: b.id, date: b.date, start_min: b.start_min, dur_min: b.dur_min, title: `${names(b.services)} · ${b.guest_name}` }).catch(() => null);
          return json({ reason: "slot_taken" }, 409);
        }
      } catch (e) { console.error("google", String(e)); }
      const from = fmtWhen(b.date, b.start_min);
      // counted in the same write, and only if nobody moved it in between: two taps can't both get through
      const { data: moved, error } = await db.from("bookings").update({ date, start_min: start, google_event_id: null, reschedule_count: (b.reschedule_count ?? 0) + 1 })
        .eq("id", b.id).eq("reschedule_count", b.reschedule_count ?? 0).select("*").single();
      if (error?.code === "PGRST116") {
        // no row matched: it was moved (or cancelled) a moment ago. Put her calendar entry back and say so.
        try { if (b.google_event_id) await addBooking({ id: b.id, date: b.date, start_min: b.start_min, dur_min: b.dur_min, title: `${names(b.services)} · ${b.guest_name}` }); } catch (e) { console.error("google", String(e)); }
        return json({ reason: "limit" }, 409);
      }
      if (error) {
        const taken = String(error.message ?? "").includes("no_overlap") || error.code === "23P01";
        return json({ reason: taken ? "slot_taken" : "failed" }, taken ? 409 : 500);
      }
      try {
        const id = await addBooking({ id: b.id, date, start_min: start, dur_min: b.dur_min, title: `${names(b.services)} · ${b.guest_name}`, note: b.note ?? "" });
        if (id) await db.from("bookings").update({ google_event_id: id }).eq("id", b.id);
      } catch (e) { console.error("google", String(e)); }
      // a move less than 24 hours ahead: 50% of the service (less the deposit), as they agreed on the warning
      let fee: any = null;
      if (lateMove && lateFeeCents(b) >= 50) {
        fee = await chargeFee(db, moved, "late_cancel", lateFeeCents(b), "auto").catch((e) => { console.error("late move charge", String(e)); return { ok: false, reason: "failed" }; });
      }
      await sendBookingMessage(db, moved, "moved", { from, fee });
      await notifyOwner(db, { kind: "booking", url: "dashboard.html#appointments", email: true, title: `Moved: ${b.guest_name}`, body: `${names(b.services)}: ${from} → ${fmtWhen(date, start)}.` }).catch(() => {});
      return json({ booking: view(moved), fee: fee ? (fee.ok ? { ok: true, cents: fee.cents, card: fee.card } : { ok: false, reason: fee.reason }) : null });
    }

    case "forms": {
      const b = await byToken();
      if (!b) return json({ reason: "not_found" }, 404);
      const forms = formsForServices(await loadServiceSettings(db), b.services ?? []);
      const { data: had } = await db.from("form_responses").select("form_id").eq("booking_id", b.id);
      const previous: Record<string, unknown> = {};
      for (const f of forms) if (f.everyVisit || f.reuse?.length) { const p = await lastAnswers(db, norm(b.guest_email), f.everyVisit ? [f.id, ...(f.reuse ?? [])] : f.reuse ?? []); if (p) previous[f.id] = p; }
      return json({ forms, done: (had ?? []).map((r: any) => r.form_id), previous });
    }

    case "forms_submit": {
      const b = await byToken();
      if (!b) return json({ reason: "not_found" }, 404);
      if (await tooMany(db, req, "forms", 20, 60)) return json({ reason: "slow_down" }, 429);
      const forms = formsForServices(await loadServiceSettings(db), b.services ?? []);
      const rows: any[] = [];
      for (const r of (Array.isArray(body.responses) ? body.responses : []).slice(0, 20)) {
        const f = forms.find((x) => x.id === String(r?.form_id ?? ""));
        if (!f) continue;
        const c = checkResponse(f, r, b.date);
        if ("reason" in c) return json({ ...c, form_id: f.id }, 400);
        rows.push({
          booking_id: b.id, for_booking: b.id, for_date: b.date, email: norm(b.guest_email), name: b.guest_name, form_id: f.id, form_title: f.title, form_kind: f.kind,
          form_version: f.version ?? 1, questions: f.questions, answers: c.answers, signed_name: c.signed_name, signature_png: c.signature_png,
          signed_at: new Date().toISOString(), flags: c.flags.length ? c.flags : null, guardian: c.guardian,
        });
      }
      if (!rows.length) return json({ reason: "nothing" }, 400);
      const { error } = await db.from("form_responses").upsert(rows, { onConflict: "booking_id,form_id" });
      if (error) { console.error("forms", error); return json({ reason: "failed" }, 500); }
      await flagAlert(db, b, rows);
      return json({ saved: rows.map((r) => r.form_id) });
    }

    // a form Evelyn sent from their chart, opened by its private link (#form=<token>)
    case "form_request_get": {
      const t = String(body.token ?? "");
      if (!REQ_TOKEN.test(t)) return json({ reason: "not_found" }, 404);
      if (await tooMany(db, req, "form_req", 30, 60)) return json({ reason: "slow_down" }, 429);
      const r = await openRequest(db, t);
      return r ? json(r) : json({ reason: "not_found" }, 404);
    }
    case "form_request_submit": {
      const t = String(body.token ?? "");
      if (!REQ_TOKEN.test(t)) return json({ reason: "not_found" }, 404);
      if (await tooMany(db, req, "form_req", 30, 60)) return json({ reason: "slow_down" }, 429);
      const r = await submitRequest(db, t, body.response);
      return json(r.body, r.status);
    }

    // ── the pre-visit form (js/intake.js): kept on the server so Evelyn sees it anywhere ──
    // A signed-in client reads and updates their own (returning clients start from their last answers). A booking
    // link's token covers that booking's email. Without either, a first form can be saved but never overwritten.
    // the consent step: which of these services' forms a signed-in client still needs (the rest are on file, current)
    case "forms_needed": {
      const services = (Array.isArray(body.services) ? body.services : []).map(String).slice(0, 8);
      const need = await notYetSigned(db, signedIn, formsForServices(await loadServiceSettings(db), services));
      // a returning client's last answers on the forms asked every visit, to confirm or update
      const previous: Record<string, unknown> = {};
      if (signedIn) for (const f of need) if (f.everyVisit || f.reuse?.length) { const p = await lastAnswers(db, signedIn, f.everyVisit ? [f.id, ...(f.reuse ?? [])] : f.reuse ?? []); if (p) previous[f.id] = p; }
      return json({ forms: need.map((f: any) => f.id), signed_in: !!signedIn, previous });
    }
    case "intake_get": {
      if (!signedIn) return json({ reason: "sign_in" }, 401);
      const { data } = await db.from("intake_forms").select("name, answers, signed_at").eq("email", signedIn).maybeSingle();
      return json({ intake: data ?? null });
    }
    case "intake_save": {
      if (await tooMany(db, req, "intake", 10, 60)) return json({ reason: "slow_down" }, 429);
      const b = body.token ? await byToken() : null;
      const email = norm(signedIn || b?.guest_email || body.email);
      const name = clip(body.name, 120), sig = clip(body.signature, 120);
      const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : null;
      if (!EMAIL.test(email) || !name || !sig || !answers || JSON.stringify(answers).length > 40000) return json({ reason: "incomplete" }, 400);
      const { data: had } = await db.from("intake_forms").select("email").eq("email", email).maybeSingle();
      if (had && !signedIn && !b) return json({ reason: "sign_in" }, 409);   // an existing form is only changed by its owner
      const { error } = await db.from("intake_forms").upsert({ email, name, answers, signature: sig, signed_at: new Date().toISOString() });
      if (error) { console.error("intake", error); return json({ reason: "failed" }, 500); }
      return json({ saved: true });
    }

    case "form_request_decline": {
      const t = String(body.token ?? "");
      if (!REQ_TOKEN.test(t)) return json({ reason: "not_found" }, 404);
      if (await tooMany(db, req, "form_req", 30, 60)) return json({ reason: "slow_down" }, 429);
      const r = await declineRequest(db, t);
      return json(r.body, r.status);
    }

    case "waitlist": {
      if (await tooMany(db, req, "waitlist", 10, 60)) return json({ reason: "slow_down" }, 429);
      const email = norm(body.email), name = clip(body.name, 120), date = String(body.date ?? "");
      if (!EMAIL.test(email) || !name) return json({ reason: "email" }, 400);
      if (!DAY.test(date) || hoursUntil(date, 1439) < 0) return json({ reason: "time" }, 400);
      const services = (Array.isArray(body.services) ? body.services : []).map(String).filter((id: string) => CATALOG[id]?.offered).slice(0, 4);
      const { data: had } = await db.from("waitlist").select("id").eq("email", email).eq("date", date).in("status", ["waiting", "offered"]).maybeSingle();
      if (!had) {
        await db.from("waitlist").insert({ date, services, name, email, phone: clip(body.phone, 40) || null, sms_ok: !!body.sms_ok });
        await upsertContact(db, { email, name, phone: clip(body.phone, 40), sms_ok: !!body.sms_ok });
        await notifyOwner(db, { kind: "waitlist", email: true, url: "dashboard.html#appointments", title: `Waitlist: ${name}`, body: `Wants ${fmtWhen(date, 720).replace(/ at .*/, "")}${services.length ? " · " + names(services) : ""}.` }).catch(() => {});
      }
      return json({ ok: true });
    }

    case "mine": {
      if (!signedIn) return json({ reason: "sign_in" }, 401);
      const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      const { data } = await db.from("bookings").select("*").eq("guest_email", signedIn).gte("date", since)
        .in("status", ["held", "completed", "cancelled", "no_show"]).order("date", { ascending: true }).limit(30);
      const c = await getContact(db, signedIn);
      return json({ bookings: (data ?? []).map(view), card: c?.card_label ?? null,
        credit_cents: c?.deposit_credit_cents && c.deposit_credit_until >= new Date().toISOString().slice(0, 10) ? c.deposit_credit_cents : 0 });
    }

    // the client portal: every visit they've had with her (completed), counted by kind, plus what's coming up
    case "history": {
      if (!signedIn) return json({ reason: "sign_in" }, 401);
      const { data } = await db.from("bookings").select("date, start_min, services, status, membership_id, guest_name")
        .eq("guest_email", signedIn).in("status", ["completed", "held"]).order("date", { ascending: false }).limit(300);
      const today = new Date().toISOString().slice(0, 10);
      const rows = data ?? [];
      const done = rows.filter((b: any) => b.status === "completed" || (b.status === "held" && b.date < today));
      const counts: Record<string, number> = {};
      for (const b of done) for (const id of (b.services ?? []) as string[]) { const k = kindOf(id); counts[k] = (counts[k] ?? 0) + 1; }
      return json({
        visits: done.map((b: any) => ({ date: b.date, services: b.services ?? [], names: names(b.services ?? []), member: !!b.membership_id })),
        upcoming: rows.filter((b: any) => b.status === "held" && b.date >= today).map((b: any) => ({ date: b.date, when: fmtWhen(b.date, b.start_min), names: names(b.services ?? []) })).reverse(),
        name: rows.map((b: any) => String(b.guest_name ?? "").trim()).find((n: string) => n && !n.includes("@")) ?? null,
        counts, total: done.length, first: done.length ? done[done.length - 1].date : null, last: done.length ? done[0].date : null,
      });
    }

    default:
      return json({ error: "unknown action" }, 400);
  }
}
