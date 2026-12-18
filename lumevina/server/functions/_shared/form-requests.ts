// Lumevina — a form Evelyn sends to one client from their chart (Dec 2026).
//
// She picks one of her forms (Studio → Settings → Forms), adds an optional note, and sends it. The client gets an
// email with a private link (SITE_URL/#form=<token>); they fill it in and sign on their phone, and it's saved in
// form_responses like a booking's forms (booking_id empty), so it shows on the Forms card and in their chart.
//
//   sendRequest(db, { email, name, form_ids, note })  → the requests (one link for all), emailed
//   declineRequest(db, token)                          → "No thanks" on a declinable form (Model Release)
//   requestsFor(db, email)                             → their requests, newest first, with signed or waiting
//   openRequest(db, token)                             → { form, name, note, signed_at } for the client's page
//   submitRequest(db, token, response)                 → saves the signed form; Evelyn is notified

// deno-lint-ignore-file no-explicit-any
import { checkGuardian, flagsFor, formsForServices, isMinor, loadServiceSettings, shownQuestions, type Enhancement, type Form } from "./service-settings.ts";
import { esc, page, sendEmail } from "./mail.ts";
import { CATALOG } from "./catalog.ts";
import { notifyOwner } from "./notify.ts";

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
export const TOKEN = /^[0-9a-f]{32}$/;
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** One answer, kept to what the question allows. */
export const answerOf = (q: Form["questions"][number], a: unknown): unknown =>
  q.type === "multi" ? (Array.isArray(a) ? a.map((x: unknown) => clip(x, 200)).filter((x: string) => q.options?.includes(x)) : [])
    : q.type === "agree" ? a === true
    : q.type === "yesno" ? (a === "yes" || a === "no" ? a : "")
    : q.type === "choice" ? (q.options?.includes(String(a)) ? String(a) : "")
    : q.type === "initials" ? clip(a, 12)
    : clip(a, q.type === "long" ? 4000 : 400);

/** The add-ons she picked for the visit, each one consented to ("yes" with their initials) or turned down ("no"). */
export function checkAddons(list: Enhancement[] | null | undefined, given: any): { addons: any[] } | { reason: string; addon: string } {
  const out: any[] = [];
  for (const e of list ?? []) {
    const g = given?.[e.id] ?? {};
    const consent = g.consent === true ? true : g.consent === false ? false : null;
    const initials = clip(g.initials, 12);
    if (consent === null) return { reason: "addon", addon: e.id };
    if (consent && !initials) return { reason: "addon_initials", addon: e.id };
    out.push({ ...e, consent, initials: consent ? initials : null, at: new Date().toISOString() });
  }
  return { addons: out };
}

/** Their answers checked against her form as it is now: required answers (only on the questions they were shown: a
 *  follow-up whose rule didn't match is skipped, and anything sent for it dropped), allowed choices, a signature when it
 *  asks for one, and a parent or guardian's signature for a client under 18 when the form has a guardian statement.
 *  onDay: the visit's date, for their age. Used by the booking's forms, a link she sent, and her own tests. */
export function checkResponse(f: Form, r: any, onDay?: string | null): { answers: Record<string, unknown>; signed_name: string | null; signature_png: string | null;
  flags: { id: string; label: string; answer: string }[]; guardian: any } | { reason: string; question?: string } {
  const raw: Record<string, unknown> = {};
  for (const q of f.questions) if (q.type !== "heading" && !q.staff) raw[q.id] = answerOf(q, r?.answers?.[q.id]);
  const answers: Record<string, unknown> = {};
  for (const q of shownQuestions(f, raw)) {
    if (q.type === "heading") continue;
    const v = raw[q.id];
    const empty = Array.isArray(v) ? !v.length : v === "" || v === false;
    if (q.required && empty) return { reason: "required", question: q.id };
    answers[q.id] = v;
  }
  const signed = clip(r?.signed_name, 120);
  const png = String(r?.signature_png ?? "");
  if (f.sign && !signed) return { reason: "signature" };
  const g = checkGuardian(f, answers, onDay, r?.guardian);
  if ("reason" in g) return g;
  const flags = flagsFor(f, answers);
  if (isMinor(f, answers, onDay)) flags.unshift({ id: "_minor", label: g.guardian ? `Under 18: ${g.guardian.name} (${g.guardian.relationship}) signed and must be present throughout` : "Under 18: check your age policy before treating", answer: "Under 18" });
  return { answers, flags, guardian: g.guardian, signed_name: signed || null, signature_png: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png) && png.length < 120000 ? png : null };
}

/** One or more of her live forms to one client: one email, one link (#form=<batch>) that opens them in turn. */
export async function sendRequest(db: any, o: { email: string; name: string; form_ids: string[]; note: string; booking_id?: string | null; addon_ids?: string[] }) {
  const settings = await loadServiceSettings(db), all = settings.forms;
  // the add-ons she picked for this appointment, as they read today (price, risks, aftercare): what the client consents to
  const picked = (o.addon_ids ?? []).map((id) => settings.enhancements.find((e) => e.id === id && e.status === "live")).filter((e): e is Enhancement => !!e);
  let bookingId: string | null = null, forDate: string | null = null;
  if (o.booking_id && /^[0-9a-f-]{36}$/.test(o.booking_id)) {
    const { data: b } = await db.from("bookings").select("id, date, guest_email").eq("id", o.booking_id).maybeSingle();
    if (b && String(b.guest_email ?? "").toLowerCase() === o.email) { bookingId = b.id; forDate = b.date; }
  }
  const forms = o.form_ids.map((id) => all.find((x) => x.id === id)).filter((f): f is Form => !!f && (f.status ?? "live") === "live");
  if (!forms.length) throw { reason: "form" };
  const batch = newToken();
  const rows = forms.map((f) => ({ token: newToken(), batch, email: o.email, name: clip(o.name, 120) || null, form_id: f.id, form_title: f.title, note: clip(o.note, 600) || null,
    booking_id: bookingId, for_date: forDate, addons: f.addons && picked.length ? picked : null }));
  const { data, error } = await db.from("form_requests").insert(rows).select("*");
  if (error) throw error;
  const first = clip(o.name, 120).split(" ")[0];
  const link = site() ? `${site()}/#form=${batch}` : "";
  const list = forms.map((f) => `<li style="margin:4px 0">${esc(f.title)}${f.declinable ? ' <span style="color:#6B625A">(optional)</span>' : ""}</li>`).join("");
  const one = forms.length === 1;
  const emailed = link ? await sendEmail(o.email, one ? `Please fill in: ${forms[0].title}` : `Please fill in ${forms.length} forms before your visit`, page(first ? `Hi ${first},` : "Hi,",
    `<p style="font-size:15px;line-height:1.55">${one ? "Please fill in this form" : "Please fill in these forms"} before your next visit. It takes a few minutes on your phone.</p><ul style="font-size:15px;line-height:1.5;padding-left:18px">${list}</ul>` +
    (rows[0].note ? `<p style="font-size:15px;line-height:1.55;padding:12px 14px;background:#F6F1EA;border-radius:12px">${esc(rows[0].note)}</p>` : "") +
    // a form's own line for the email (e.g. when to fill it in), each once
    [...new Set(forms.map((f) => f.linkNote ?? "").filter(Boolean))].map((t) => `<p style="font-size:14px;line-height:1.55;color:#403D39;white-space:pre-line">${esc(t)}</p>`).join("") +
    `<p style="margin-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">${one ? "Open the form" : "Open the forms"}</a></p>` +
    `<p style="margin-top:18px;font-size:13px;color:#6B625A">This link is just for you. Questions? Reply to this email or message me from your Blueprint.</p>`),
    Deno.env.get("OWNER_EMAIL") ?? undefined).catch(() => false) : false;
  return { requests: data, emailed: !!emailed, link };
}

/** Dec 18 2026 (Evelyn: "my client said she completed this but it's not showing"). The booking emails only linked the
 *  general pre-visit form (?intake=1), so clients filled that in and the visit's own forms (Settings → Forms, by its
 *  services: a peel's consent...) were never sent unless she sent them. Now the booking emails carry the visit's forms:
 *  the ones not signed yet (at their current version; a form asked every visit, for this visit), as requests for this
 *  booking: the open ones she already sent, and the rest made here (no email of their own: the booking email carries
 *  the link). Optional forms (the Model Release) stay hers to send. Null when nothing is left to sign. */
export async function visitForms(db: any, b: any): Promise<{ links: string[]; titles: string[] } | null> {
  const email = String(b?.guest_email ?? "").trim().toLowerCase();
  if (!email || !b?.id || !site()) return null;
  const forms = formsForServices(await loadServiceSettings(db), b.services ?? []).filter((f) => !f.declinable);
  if (!forms.length) return null;
  const ids = forms.map((f) => f.id);
  const [{ data: resps }, { data: reqs }] = await Promise.all([
    db.from("form_responses").select("form_id, form_version, booking_id, for_booking").eq("email", email).in("form_id", ids),
    db.from("form_requests").select("form_id, batch, token, booking_id, created_at, signed_at, declined_at").eq("email", email).in("form_id", ids).order("created_at", { ascending: false }),
  ]);
  const signed = (f: Form) => (resps ?? []).some((r: any) => r.form_id === f.id && (Number(r.form_version) || 1) >= (f.version ?? 1) &&
    (!f.everyVisit || r.booking_id === b.id || r.for_booking === b.id));
  const since = Date.now() - 45 * 864e5;   // the same window as the reminders (form-reminders.ts)
  const open = (f: Form) => (reqs ?? []).find((r: any) => r.form_id === f.id && !r.signed_at && !r.declined_at &&
    (r.booking_id ? r.booking_id === b.id : !f.everyVisit && new Date(r.created_at).getTime() >= since));
  const need = forms.filter((f) => !signed(f));
  if (!need.length) return null;
  const links = need.map(open).filter(Boolean).map((r: any) => r.batch || r.token);
  const unsent = need.filter((f) => !open(f));
  if (unsent.length) {
    const batch = newToken();
    const { error } = await db.from("form_requests").insert(unsent.map((f) => ({ token: newToken(), batch, email, name: clip(b.guest_name, 120) || null, form_id: f.id,
      form_title: f.title, note: null, booking_id: b.id, for_date: b.date ?? null, addons: null })));
    if (error) console.error("visit forms", error); else links.unshift(batch);
  }
  const uniq = [...new Set(links)];
  return uniq.length ? { links: uniq.map((l) => `${site()}/#form=${l}`), titles: need.map((f) => f.title) } : null;
}

export async function requestsFor(db: any, email: string) {
  const { data } = await db.from("form_requests").select("id, form_id, form_title, note, created_at, signed_at, declined_at, token, batch").eq("email", email).order("created_at", { ascending: false }).limit(60);
  return data ?? [];
}

/** The client's page: every form under this link (a batch, or one request's own token), with what's on file to fill in
 *  (their phone and birthday, the visit's date and services) for them to confirm or correct. */
export async function openRequest(db: any, token: string) {
  const { data: rows } = await db.from("form_requests").select("*").or(`batch.eq.${token},token.eq.${token}`).order("created_at");
  if (!rows?.length) return null;
  const forms = (await loadServiceSettings(db)).forms;
  const items = await Promise.all(rows.map(async (rq: any) => {
    const f = forms.find((x) => x.id === rq.form_id) ?? null;
    // a form asked before every visit, or one that reuses another form's answers: their last answers, to confirm or
    // update (never the signature or the agreements)
    const prev = f && (f.everyVisit || f.reuse?.length) && !rq.signed_at ? await lastAnswers(db, rq.email, f.everyVisit ? [f.id, ...(f.reuse ?? [])] : f.reuse ?? []) : null;
    return { token: rq.token, form: f && (f.status ?? "live") !== "off" ? f : null, form_title: rq.form_title, signed_at: rq.signed_at, declined_at: rq.declined_at, declinable: !!f?.declinable,
      addons: rq.addons ?? null, for_date: rq.for_date ?? null, previous: prev };
  }));
  const bookingId = rows.find((r: any) => r.booking_id)?.booking_id ?? null;
  const [{ data: c }, { data: b }] = await Promise.all([
    db.from("contacts").select("phone, birthday").eq("email", String(rows[0].email).toLowerCase()).maybeSingle(),
    bookingId ? db.from("bookings").select("date, services").eq("id", bookingId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const services = ((b?.services ?? []) as string[]).map((id) => CATALOG[id]?.name ?? id);
  // the first one keeps the old single-form shape too, for links sent before Dec 7 2026
  return { ...items[0], items, name: rows[0].name, email: rows[0].email, note: rows[0].note,
    profile: { phone: c?.phone ?? null, dob: c?.birthday ?? null }, visit: { date: b?.date ?? rows[0].for_date ?? null, services } };
}

/** A client's last answers on these forms (newest first, each question once), for a returning visit or a form that
 *  reuses another's answers. Agreements, initials and headings are asked fresh. */
export async function lastAnswers(db: any, email: string, formIds: string[] | string) {
  const ids = Array.isArray(formIds) ? formIds : [formIds];
  if (!ids.length) return null;
  const { data } = await db.from("form_responses").select("form_id, answers, questions, signed_at").eq("email", String(email).toLowerCase()).in("form_id", ids)
    .order("signed_at", { ascending: false }).limit(12);
  if (!data?.length) return null;
  const answers: Record<string, unknown> = {};
  for (const row of data) {
    for (const q of (row.questions ?? []) as any[]) {
      if (["agree", "initials", "heading"].includes(q.type) || q.staff || q.fresh || answers[q.id] != null || row.answers?.[q.id] == null) continue;
      answers[q.id] = row.answers[q.id];
    }
  }
  return { answers, signed_at: data[0].signed_at };
}

/** "No thanks" on a form she marked declinable (the Model Release): recorded, nothing else changes. */
export async function declineRequest(db: any, token: string) {
  const { data: rq } = await db.from("form_requests").select("*").eq("token", token).maybeSingle();
  if (!rq) return { status: 404, body: { reason: "not_found" } };
  const f = (await loadServiceSettings(db)).forms.find((x) => x.id === rq.form_id);
  if (!f?.declinable) return { status: 400, body: { reason: "required" } };
  if (!rq.signed_at && !rq.declined_at) await db.from("form_requests").update({ declined_at: new Date().toISOString() }).eq("id", rq.id);
  return { status: 200, body: { declined: true } };
}

export async function submitRequest(db: any, token: string, r: any) {
  const { data: rq } = await db.from("form_requests").select("*").eq("token", token).maybeSingle();
  if (!rq) return { status: 404, body: { reason: "not_found" } };
  if (rq.signed_at) return { status: 200, body: { saved: true, already: true } };
  if (rq.declined_at) await db.from("form_requests").update({ declined_at: null }).eq("id", rq.id);   // changed their mind and signed
  const f = (await loadServiceSettings(db)).forms.find((x) => x.id === rq.form_id);
  if (!f) return { status: 410, body: { reason: "form_gone" } };
  const c = checkResponse(f, r, rq.for_date ?? null);
  if ("reason" in c) return { status: 400, body: c };
  const ad = checkAddons(rq.addons, r?.addons);
  if ("reason" in ad) return { status: 400, body: ad };
  const now = new Date().toISOString();
  const { data: resp, error } = await db.from("form_responses").insert({
    booking_id: null, for_booking: rq.booking_id ?? null, for_date: rq.for_date ?? null, email: rq.email, name: rq.name ?? rq.email, form_id: f.id, form_title: f.title, form_kind: f.kind,
    form_version: f.version ?? 1, questions: f.questions, answers: c.answers, signed_name: c.signed_name, signature_png: c.signature_png, signed_at: now,
    flags: c.flags.length ? c.flags : null, addons: ad.addons.length ? ad.addons : null, guardian: c.guardian,
  }).select("id").single();
  if (error) { console.error("form_request", error); return { status: 500, body: { reason: "failed" } }; }
  await db.from("form_requests").update({ signed_at: now, response_id: resp.id }).eq("id", rq.id);
  const yes = ad.addons.filter((a) => a.consent).map((a) => a.name), no = ad.addons.filter((a) => !a.consent).map((a) => a.name);
  await notifyOwner(db, { kind: "booking", url: "dashboard.html#/clients", email: c.flags.length > 0,
    title: c.flags.length ? `⚑ Review before treating: ${rq.name || rq.email}` : `${rq.name || rq.email} signed ${f.title}`,
    body: (c.flags.length ? `${f.title}: ${c.flags.map((x) => x.answer + " — " + x.label.slice(0, 80)).join("; ")}. ` : "It's in their chart and on the Forms card. ") +
      (yes.length ? `Consented to: ${yes.join(", ")}. ` : "") + (no.length ? `Declined: ${no.join(", ")}.` : "") }).catch(() => null);
  return { status: 200, body: { saved: true } };
}
