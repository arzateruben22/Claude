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
import { flagsFor, loadServiceSettings, type Enhancement, type Form } from "./service-settings.ts";
import { esc, page, sendEmail } from "./mail.ts";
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

/** Their answers checked against her form as it is now: required answers, allowed choices, a signature when it asks for one. */
export function checkResponse(f: Form, r: any): { answers: Record<string, unknown>; signed_name: string | null; signature_png: string | null; flags: { id: string; label: string; answer: string }[] } | { reason: string; question?: string } {
  const answers: Record<string, unknown> = {};
  for (const q of f.questions) {
    if (q.type === "heading") continue;
    const v = answerOf(q, r?.answers?.[q.id]);
    const empty = Array.isArray(v) ? !v.length : v === "" || v === false;
    if (q.required && empty) return { reason: "required", question: q.id };
    answers[q.id] = v;
  }
  const signed = clip(r?.signed_name, 120);
  const png = String(r?.signature_png ?? "");
  if (f.sign && !signed) return { reason: "signature" };
  return { answers, flags: flagsFor(f, answers), signed_name: signed || null, signature_png: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png) && png.length < 120000 ? png : null };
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
  const list = forms.map((f) => `<li style="margin:4px 0">${esc(f.title)}${f.declinable ? ' <span style="color:#7D5A44">(optional)</span>' : ""}</li>`).join("");
  const one = forms.length === 1;
  const emailed = link ? await sendEmail(o.email, one ? `Please fill in: ${forms[0].title}` : `Please fill in ${forms.length} forms before your visit`, page(first ? `Hi ${first},` : "Hi,",
    `<p style="font-size:15px;line-height:1.55">${one ? "Please fill in this form" : "Please fill in these forms"} before your next visit. It takes a few minutes on your phone.</p><ul style="font-size:15px;line-height:1.5;padding-left:18px">${list}</ul>` +
    (rows[0].note ? `<p style="font-size:15px;line-height:1.55;padding:12px 14px;background:#F6F1EA;border-radius:12px">${esc(rows[0].note)}</p>` : "") +
    `<p style="margin-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#161412;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">${one ? "Open the form" : "Open the forms"}</a></p>` +
    `<p style="margin-top:18px;font-size:13px;color:#7D5A44">This link is just for you. Questions? Reply to this email or message me from your Blueprint.</p>`),
    Deno.env.get("OWNER_EMAIL") ?? undefined).catch(() => false) : false;
  return { requests: data, emailed: !!emailed, link };
}

export async function requestsFor(db: any, email: string) {
  const { data } = await db.from("form_requests").select("id, form_id, form_title, note, created_at, signed_at, declined_at, token, batch").eq("email", email).order("created_at", { ascending: false }).limit(60);
  return data ?? [];
}

/** The client's page: every form under this link (a batch, or one request's own token). */
export async function openRequest(db: any, token: string) {
  const { data: rows } = await db.from("form_requests").select("*").or(`batch.eq.${token},token.eq.${token}`).order("created_at");
  if (!rows?.length) return null;
  const forms = (await loadServiceSettings(db)).forms;
  const items = await Promise.all(rows.map(async (rq: any) => {
    const f = forms.find((x) => x.id === rq.form_id) ?? null;
    // a form asked before every visit: their last answers, to confirm or update (never the signature or the agreements)
    const prev = f?.everyVisit && !rq.signed_at ? await lastAnswers(db, rq.email, f.id) : null;
    return { token: rq.token, form: f && (f.status ?? "live") !== "off" ? f : null, form_title: rq.form_title, signed_at: rq.signed_at, declined_at: rq.declined_at, declinable: !!f?.declinable,
      addons: rq.addons ?? null, for_date: rq.for_date ?? null, previous: prev };
  }));
  // the first one keeps the old single-form shape too, for links sent before Dec 7 2026
  return { ...items[0], items, name: rows[0].name, note: rows[0].note };
}

/** A client's answers the last time they signed this form, for a returning visit (agreements and initials are asked fresh). */
export async function lastAnswers(db: any, email: string, formId: string) {
  const { data } = await db.from("form_responses").select("answers, questions, signed_at").eq("email", String(email).toLowerCase()).eq("form_id", formId)
    .order("signed_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  const answers: Record<string, unknown> = {};
  for (const q of (data.questions ?? []) as any[]) if (!["agree", "initials", "heading"].includes(q.type) && data.answers?.[q.id] != null) answers[q.id] = data.answers[q.id];
  return { answers, signed_at: data.signed_at };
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
  const c = checkResponse(f, r);
  if ("reason" in c) return { status: 400, body: c };
  const ad = checkAddons(rq.addons, r?.addons);
  if ("reason" in ad) return { status: 400, body: ad };
  const now = new Date().toISOString();
  const { data: resp, error } = await db.from("form_responses").insert({
    booking_id: null, for_booking: rq.booking_id ?? null, for_date: rq.for_date ?? null, email: rq.email, name: rq.name ?? rq.email, form_id: f.id, form_title: f.title, form_kind: f.kind,
    form_version: f.version ?? 1, questions: f.questions, answers: c.answers, signed_name: c.signed_name, signature_png: c.signature_png, signed_at: now,
    flags: c.flags.length ? c.flags : null, addons: ad.addons.length ? ad.addons : null,
  }).select("id").single();
  if (error) { console.error("form_request", error); return { status: 500, body: { reason: "failed" } }; }
  await db.from("form_requests").update({ signed_at: now, response_id: resp.id }).eq("id", rq.id);
  const yes = ad.addons.filter((a) => a.consent).map((a) => a.name), no = ad.addons.filter((a) => !a.consent).map((a) => a.name);
  await notifyOwner(db, { kind: "booking", url: "dashboard.html#/clients",
    title: c.flags.length ? `⚑ Review before treating: ${rq.name || rq.email}` : `${rq.name || rq.email} signed ${f.title}`,
    body: (c.flags.length ? `${f.title}: ${c.flags.map((x) => x.answer + " — " + x.label.slice(0, 80)).join("; ")}. ` : "It's in their chart and on the Forms card. ") +
      (yes.length ? `Consented to: ${yes.join(", ")}. ` : "") + (no.length ? `Declined: ${no.join(", ")}.` : "") }).catch(() => null);
  return { status: 200, body: { saved: true } };
}
