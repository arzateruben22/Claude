// Lumevina — "please sign your forms" emails before a visit (Dec 9 2026).
//
// The forms Evelyn sends a client from their chart (_shared/form-requests.ts) that are still unsigned when the visit
// is close: one email about 24 hours before and another about 3 hours before (client-reminders runs hourly and calls
// these). Each email goes once per visit. A client with nothing left to sign gets neither. Optional forms (the Model
// Release, "declinable") and forms they said no thanks to don't count.
//
//   waitingForms(db, b)            → the unsigned requests for this visit (its own, or sent in the last 45 days without one)
//   formNudge(db, b, "24h" | "3h", waiting) → sends the email; true when it went

// deno-lint-ignore-file no-explicit-any
import { esc, page, sendEmail } from "./mail.ts";
import { loadServiceSettings } from "./service-settings.ts";
import { fmtWhen, names } from "./bookings.ts";
import { norm } from "./contacts.ts";

const RECENT_DAYS = 45;
const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

export async function waitingForms(db: any, b: any) {
  const email = norm(b.guest_email);
  if (!email) return [];
  const { data } = await db.from("form_requests").select("token, batch, form_id, form_title, booking_id, created_at, signed_at, declined_at").eq("email", email);
  const forms = (await loadServiceSettings(db).catch(() => null))?.forms ?? [];
  const optional = new Set(forms.filter((f: any) => f.declinable).map((f: any) => f.id));
  const since = Date.now() - RECENT_DAYS * 864e5;
  return (data ?? []).filter((r: any) => !r.signed_at && !r.declined_at && !optional.has(r.form_id) &&
    (r.booking_id ? r.booking_id === b.id : new Date(r.created_at).getTime() >= since));
}

export async function formNudge(db: any, b: any, which: "24h" | "3h", waiting: any[]) {
  const email = norm(b.guest_email);
  if (!email || !waiting.length || !site()) return false;
  const first = String(b.guest_name ?? "").split(" ")[0];
  const when = fmtWhen(b.date, b.start_min);
  // one button per link: forms sent together share one link (batch)
  const links = [...new Set(waiting.map((r) => r.batch || r.token))];
  const titles = [...new Set(waiting.map((r) => r.form_title))];
  const list = titles.map((t) => `<li style="margin:4px 0">${esc(t)}</li>`).join("");
  const btns = links.map((l, i) => `<p style="margin:18px 0 6px"><a href="${esc(site())}/#form=${esc(l)}" style="background:#171717;color:#F6F4EF;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${links.length > 1 ? `Sign forms (${i + 1} of ${links.length})` : titles.length > 1 ? "Sign my forms" : "Sign my form"}</a></p>`).join("");
  const one = titles.length === 1;
  const subject = which === "24h" ? (one ? `Before tomorrow: please sign your ${titles[0]}` : "Before tomorrow: please sign your consent forms")
    : (one ? `Today's visit: please sign your ${titles[0]}` : "Today's visit: please sign your consent forms");
  const lead = which === "24h"
    ? `Your visit is ${esc(when)}. ${one ? "This form still needs" : "These forms still need"} your signature before I can treat you:`
    : `See you in about 3 hours (${esc(when)}). ${one ? "This form still needs" : "These forms still need"} your signature, and it only takes a few minutes on your phone:`;
  return await sendEmail(email, subject, page(first ? `Hi ${first},` : "Hi,",
    `<p style="font-size:15px;line-height:1.55">${lead}</p><ul style="font-size:15px;line-height:1.5;padding-left:20px">${list}</ul>${btns}` +
    `<p style="font-size:13px;line-height:1.5;color:#6B625A">${esc(names(b.services))}. Signing ahead means we can start on time.</p>`), Deno.env.get("OWNER_EMAIL") ?? undefined);
}
