// Lumevina — Evelyn's per-service settings on the server (site_settings key
// "service_settings", edited in the dashboard: js/service-settings.js and
// js/studio-services.js, saved through functions/studio → service_settings_set).
//
//   deposits  { serviceId: dollars }  her deposit for a service (0 = none),
//             overriding catalog.ts; a service not listed keeps catalog.ts's
//   forms     her intake questions, waivers and consent forms
//   formsFor  { serviceId: [formId] } which forms go with each service
//   services  { serviceId: { price?, min?, hidden?, pre?, post? } }  her price (dollars) and length (minutes) for a service, or hidden
//             pre / post: minutes she keeps free before and after it (prep, clean-up, a break; Dec 7 2026). Clients never see
//             them. Unset = 0 before and 30 after (BUFFER below), the cleaning time every appointment had before
//             from online booking (Dec 2 2026); loadServiceSettings writes them onto CATALOG, so every price and calendar
//             block the server works out uses hers

// deno-lint-ignore-file no-explicit-any
import { MENU_GROUPS } from "./menu-groups.ts";
import { CATALOG } from "./catalog.ts";

// flag: answers that need Evelyn's review before she treats (e.g. ["yes"] on "Are you pregnant or nursing?"), shown to her
// only. help: a line of explanation under the question. "heading" is a titled block of text inside the form (no answer);
// "initials" asks for the client's initials beside a statement (Dec 8 2026).
// Dec 8 2026 (Evelyn's consent and intake forms): when: shown only when an earlier question's answer includes one of
// these values; exclusive: choices on a "select any" question that clear the others ("None", "Unsure"); prefill: filled in
// from what's on file (name, email, phone, dob, visit, services) for them to confirm or correct; appt: the answer shows on
// her appointment screen (robe size, quiet or chat); staff: hers alone, filled in on her review screen, never shown to clients.
export type When = { q: string; any: string[] };
export type Question = { id: string; type: string; label: string; required?: boolean; options?: string[]; flag?: string[]; help?: string;
  when?: When; exclusive?: string[]; prefill?: string; appt?: boolean | string; staff?: boolean;
  // fresh: asked new each visit, never filled in from last time (how breakouts have been since the last visit);
  // addonsHere (a heading): the add-ons or visit steps she picked appear right after it, not at the end
  fresh?: boolean; addonsHere?: boolean };   // appt: true, or a short label for it ("Robe size")
// status: "draft" until Evelyn approves it, "live" (attached to bookings and sendable), "off" (kept, never used).
// A form saved before Dec 7 2026 has no status and counts as live. declinable: the client may say no (Model Release).
// everyVisit: asked again before every visit of its services (returning clients see their last answers to confirm or update).
// addons: carries the add-ons Evelyn picked for that appointment (enhancements below), each consented to separately.
// review: Evelyn's private notes on the form (e.g. wording a lawyer should check); never shown to clients.
// guardian: the parent or guardian's statement for a client under 18 ("[client name]" is filled in); their name, relationship
// and signature are then required. reuse: other forms whose last answers fill in questions with the same id (asked once,
// confirmed after). steps: which group of add-ons she picks from for it ("acne": the acne visit steps). linkNote: a line for
// the email with the link (e.g. when to fill it in).
export type Form = { id: string; title: string; kind: "intake" | "waiver" | "consent"; intro?: string; sign?: boolean; version?: number; questions: Question[]; status?: "draft" | "live" | "off"; declinable?: boolean; everyVisit?: boolean; addons?: boolean; review?: string;
  guardian?: string; reuse?: string[]; steps?: string; linkNote?: string };
// Her add-ons library (Studio → Settings → Enhancements): what a client reads and consents to before one is performed.
// procell: offered on the same visit as ProCell microchanneling (false = only with her other treatments).
// group: "" for her usual add-ons, "acne" for the steps of an acne visit (offered only with a form whose steps is "acne").
export type Enhancement = { id: string; name: string; price: number; desc: string; risks: string; aftercare: string; procell: boolean; status: "live" | "off"; group?: string };
export const isLive = (f: Form) => (f.status ?? "live") === "live";
export type ServiceEdit = { price?: number; min?: number; hidden?: boolean; deleted?: boolean; pre?: number; post?: number; name?: string; line?: string; note?: string; desc?: string; about?: string };
export type AddedService = { id: string; sector: string; name: string; price: number; min: number; deposit: number; desc?: string };
export type ServiceSettings = { deposits: Record<string, number>; forms: Form[]; formsFor: Record<string, string[]>; services: Record<string, ServiceEdit>; added: AddedService[]; enhancements: Enhancement[]; at?: string };

const TYPES = ["short", "long", "yesno", "choice", "multi", "agree", "date", "initials", "heading"];
export const PREFILLS = ["name", "email", "phone", "dob", "visit", "services"];
export const STEP_GROUPS = ["acne"];
const KINDS = ["intake", "waiver", "consent"];
const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const id = (v: unknown) => txt(v, 60).replace(/[^\w-]/g, "");

/** What the dashboard sent, kept to known services, sane amounts and the question types the website can show. */
export function cleanServiceSettings(v: any): ServiceSettings {
  const deposits: Record<string, number> = {};
  for (const [k, d] of Object.entries(v?.deposits ?? {})) {
    const n = Number(d);
    if (CATALOG[k] && isFinite(n) && n >= 0 && n <= 5000) deposits[k] = Math.round(n * 100) / 100;
  }
  const forms: Form[] = (Array.isArray(v?.forms) ? v.forms : []).slice(0, 40).map((f: any) => ({
    id: id(f?.id), title: txt(f?.title, 120), kind: KINDS.includes(f?.kind) ? f.kind : "intake",
    intro: txt(f?.intro, 6000), sign: !!f?.sign, version: Math.max(1, Math.round(Number(f?.version) || 1)),
    status: ["draft", "live", "off"].includes(f?.status) ? f.status : "live", declinable: !!f?.declinable,
    everyVisit: !!f?.everyVisit, addons: !!f?.addons, review: txt(f?.review, 8000) || undefined,
    ...(txt(f?.guardian, 1500) ? { guardian: txt(f?.guardian, 1500) } : {}),
    ...(Array.isArray(f?.reuse) && f.reuse.length ? { reuse: f.reuse.slice(0, 10).map(id).filter(Boolean) } : {}),
    ...(STEP_GROUPS.includes(f?.steps) ? { steps: f.steps } : {}),
    ...(txt(f?.linkNote, 1500) ? { linkNote: txt(f?.linkNote, 1500) } : {}),
    questions: (Array.isArray(f?.questions) ? f.questions : []).slice(0, 200).map((q: any) => {
      const type = TYPES.includes(q?.type) ? q.type : "short";
      const options = (Array.isArray(q?.options) ? q.options : []).slice(0, 30).map((o: unknown) => txt(o, 200)).filter(Boolean);
      const allowed = type === "yesno" ? ["yes", "no"] : type === "choice" || type === "multi" ? options : [];
      const flag = (Array.isArray(q?.flag) ? q.flag : []).map((o: unknown) => txt(o, 200)).filter((o: string) => allowed.includes(o));
      const exclusive = type === "multi" ? (Array.isArray(q?.exclusive) ? q.exclusive : []).map((o: unknown) => txt(o, 200)).filter((o: string) => options.includes(o)) : [];
      const when = q?.when && typeof q.when === "object" && id(q.when.q) ? { q: id(q.when.q), any: (Array.isArray(q.when.any) ? q.when.any : []).slice(0, 30).map((o: unknown) => txt(o, 200)).filter(Boolean) } : null;
      return { id: id(q?.id), type, label: txt(q?.label, 4000), required: type === "heading" || q?.staff ? false : !!q?.required, options,
        ...(flag.length ? { flag } : {}), ...(txt(q?.help, 600) ? { help: txt(q?.help, 600) } : {}),
        ...(when && when.any.length ? { when } : {}), ...(exclusive.length ? { exclusive } : {}),
        ...(PREFILLS.includes(q?.prefill) ? { prefill: q.prefill } : {}), ...(q?.appt ? { appt: typeof q.appt === "string" && txt(q.appt, 30) ? txt(q.appt, 30) : true } : {}), ...(q?.staff ? { staff: true } : {}),
        ...(q?.fresh ? { fresh: true } : {}), ...(type === "heading" && q?.addonsHere ? { addonsHere: true } : {}) };
    }).filter((q: Question) => q.id && q.label),
  })).filter((f: Form) => f.id && f.title);
  const known = new Set(forms.map((f) => f.id));
  const formsFor: Record<string, string[]> = {};
  for (const [k, ids] of Object.entries(v?.formsFor ?? {})) {
    if (!CATALOG[k] || !Array.isArray(ids)) continue;
    const list = (ids as unknown[]).map(id).filter((x) => known.has(x));
    if (list.length) formsFor[k] = [...new Set(list)];
  }
  const services: Record<string, ServiceEdit> = {};
  for (const [k, e] of Object.entries(v?.services ?? {})) {
    if (!e || typeof e !== "object" || !/^[\w-]{1,60}$/.test(k)) continue;   // a menu heading's wording is kept too
    const o: ServiceEdit = {}, p = Number((e as any).price), m = Number((e as any).min);
    const real = !!CATALOG[k] || /^x-[\w-]+$/.test(k);
    if (real && (e as any).price != null && isFinite(p) && p >= 0 && p <= 10000) o.price = Math.round(p * 100) / 100;
    if (real && (e as any).min != null && isFinite(m) && m >= 15 && m <= 480) o.min = Math.round(m);
    if (real && (e as any).hidden) o.hidden = true;
    if (real && (e as any).deleted) o.deleted = true;   // deleted in Studio (Dec 8 2026): gone from the site, listed under Deleted in Studio
    for (const f of ["pre", "post"] as const) {
      const n = Number((e as any)[f]);
      if (real && (e as any)[f] != null && (e as any)[f] !== "" && isFinite(n) && n >= 0 && n <= 120) o[f] = Math.round(n);
    }
    for (const [f, n] of [["name", 80], ["line", 80], ["note", 40], ["desc", 600], ["about", 4000]] as [keyof ServiceEdit, number][]) {
      const t = txt((e as any)[f], n);
      if (t) (o as any)[f] = t;
    }
    if (Object.keys(o).length) services[k] = o;
  }
  const added: AddedService[] = [];
  for (const a of (Array.isArray(v?.added) ? v.added : []).slice(0, 40)) {
    const aid = id(a?.id), price = Number(a?.price), min = Number(a?.min), dep = Number(a?.deposit) || 0, name = txt(a?.name, 80);
    if (!/^x-[\w-]+$/.test(aid) || !name || !(price >= 0 && price <= 10000) || !(min >= 15 && min <= 480) || added.some((x) => x.id === aid)) continue;
    added.push({ id: aid, sector: ["facials", "procell", "peels", "acne", "consult", "waxing"].includes(a?.sector) ? a.sector : "facials", name, price: Math.round(price * 100) / 100,
      min: Math.round(min), deposit: Math.max(0, Math.min(price, Math.round(dep * 100) / 100)), desc: txt(a?.desc, 600) || undefined });
  }
  const enhancements: Enhancement[] = [];
  for (const e of (Array.isArray(v?.enhancements) ? v.enhancements : []).slice(0, 40)) {
    const eid = id(e?.id), name = txt(e?.name, 80), price = Number(e?.price);
    if (!/^enh-[\w-]+$/.test(eid) || !name || !(price >= 0 && price <= 5000) || enhancements.some((x) => x.id === eid)) continue;
    enhancements.push({ id: eid, name, price: Math.round(price * 100) / 100, desc: txt(e?.desc, 1500), risks: txt(e?.risks, 2500),
      aftercare: txt(e?.aftercare, 2500), procell: !!e?.procell, status: e?.status === "off" ? "off" : "live", ...(STEP_GROUPS.includes(e?.group) ? { group: e.group } : {}) });
  }
  // when she made this change (her browser's clock): a page that opens never replaces a newer unsaved change with this copy
  const at = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(v?.at ?? "")) ? String(v.at) : new Date().toISOString();
  return { deposits, forms, formsFor, services, added, enhancements, at };
}

/** Whether an answer matches a "shown when" rule: a "select any" answer that includes one of the values, or one of them. */
const matches = (a: unknown, any: string[]) => Array.isArray(a) ? a.some((x) => any.includes(String(x))) : any.includes(String(a ?? ""));

/** The questions the client sees with these answers: never hers (staff), and a follow-up only when its rule matches
 *  (and the question it follows is shown). A rule that points at a question no longer on the form is ignored. */
export function shownQuestions(f: { questions: Question[] }, answers: Record<string, unknown>): Question[] {
  const ids = new Set(f.questions.map((q) => q.id)), shown = new Set<string>(), out: Question[] = [];
  for (const q of f.questions) {
    if (q.staff) continue;
    if (q.when && ids.has(q.when.q) && !(shown.has(q.when.q) && matches(answers[q.when.q], q.when.any))) continue;
    shown.add(q.id); out.push(q);
  }
  return out;
}

/** Under 18 on the visit day (or today): from the form's date-of-birth question. */
export function isMinor(f: { questions: Question[] }, answers: Record<string, unknown>, onDay?: string | null): boolean {
  const q = f.questions.find((x) => x.prefill === "dob" || x.id === "dob");
  const m = q ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(answers[q.id] ?? "")) : null;
  if (!m) return false;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(onDay ?? "")) ? String(onDay) : new Date().toISOString().slice(0, 10);
  const [y, mo, da] = d.split("-").map(Number);
  let age = y - Number(m[1]);
  if (mo < Number(m[2]) || (mo === Number(m[2]) && da < Number(m[3]))) age--;
  return age >= 0 && age < 18;
}

/** A form with a parent or guardian statement, signed by a client under 18: the guardian's name, relationship and signature. */
export function checkGuardian(f: Form, answers: Record<string, unknown>, onDay: string | null | undefined, g: any):
  { guardian: { name: string; relationship: string; signature_png: string | null; signed_at: string } | null } | { reason: string } {
  if (!f.guardian || !isMinor(f, answers, onDay)) return { guardian: null };
  const name = txt(g?.name, 120), relationship = txt(g?.relationship, 80), png = String(g?.signature_png ?? "");
  const okPng = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png) && png.length < 120000;
  if (!name || !relationship || !okPng) return { reason: "guardian" };
  return { guardian: { name, relationship, signature_png: png, signed_at: new Date().toISOString() } };
}

/** The answers on a signed form that need Evelyn's review before treatment (each question's flag list). */
export function flagsFor(f: { questions: Question[] }, answers: Record<string, unknown>) {
  const out: { id: string; label: string; answer: string }[] = [];
  for (const q of f.questions) {
    if (!q.flag?.length) continue;
    const a = answers[q.id];
    const hit = Array.isArray(a) ? a.filter((x) => q.flag!.includes(String(x))) : q.flag.includes(String(a ?? "")) ? [String(a)] : [];
    if (hit.length) out.push({ id: q.id, label: q.label, answer: hit.join(", ") });
  }
  return out;
}

// the menu's own values, before hers are written over them (a warm function instance keeps CATALOG between requests)
const BASE: Record<string, { name: string; price_cents: number; dur_min: number; offered: boolean }> = {};
for (const [k, c] of Object.entries(CATALOG)) BASE[k] = { name: c.name, price_cents: c.price_cents, dur_min: c.dur_min, offered: c.offered };

/** Her prices, lengths and hidden services onto CATALOG (the menu's for any she hasn't changed). */
const ADDED = new Set<string>();   // the services she added that this instance has put into CATALOG
export function applyServiceEdits(s: ServiceSettings) {
  for (const k of ADDED) delete (CATALOG as any)[k];
  ADDED.clear();
  for (const a of s.added ?? []) {
    const e = s.services?.[a.id] ?? {};
    (CATALOG as any)[a.id] = {
      name: e.name || a.name, price_cents: Math.round((e.price ?? a.price) * 100), dur_min: Math.max(5, Math.round(e.min ?? a.min)),   // her real minutes (Dec 11 2026: no more rounding up to half hours)
      deposit_cents: Math.round(a.deposit * 100), offered: !e.hidden && !e.deleted,
    };
    ADDED.add(a.id);
  }
  for (const [k, b] of Object.entries(BASE)) {
    const c = CATALOG[k], e = s.services?.[k] ?? {};
    c.price_cents = e.price != null ? Math.round(e.price * 100) : b.price_cents;
    c.dur_min = e.min != null ? Math.max(5, Math.round(e.min)) : b.dur_min;
    c.offered = b.offered && !e.hidden && !e.deleted;
    c.name = e.name || b.name;
  }
}

export async function loadServiceSettings(db: any): Promise<ServiceSettings> {
  const { data } = await db.from("site_settings").select("value").eq("key", "service_settings").maybeSingle();
  const s = cleanServiceSettings(data?.value ?? {});
  applyServiceEdits(s);
  return s;
}

/** Her menu as it stands in Studio, for the assistant (functions/ask): every service she renamed, repriced, retimed, hid,
 *  re-described or added. Its bundled knowledge is rebuilt by hand now and then, so without this it kept quoting a package's
 *  old name and price after she changed them (Dec 8 2026). Empty when she has changed nothing. */
/** A heading's own text as the website shows it (js/service-settings.js headText): never one of its options' own. */
function headingText(hid: string, s: ServiceSettings) {
  const g = MENU_GROUPS[hid], e = s.services?.[hid] ?? {};
  if (!g) return { desc: e.desc === "none" ? "" : e.desc ?? "", about: e.about ?? "" };
  const owns = (k: "desc" | "about") => g.options.map((o) => String((k === "desc" ? s.services?.[o.id]?.desc || o.ownDesc : s.services?.[o.id]?.about || o.ownAbout) || "").trim()).filter(Boolean);
  const pick = (k: "desc" | "about") => {
    const mine = k === "desc" && e.desc === "none" ? "" : String(e[k] ?? "").trim(), base = String(g[k] ?? "").trim(), taken = owns(k);
    if (mine && !taken.includes(mine)) return mine;
    if (k === "desc" && e.desc === "none") return "";
    return base && !taken.includes(base) ? base : "";
  };
  return { desc: pick("desc"), about: pick("about") };
}

export function menuNotes(s: ServiceSettings): string {
  const money = (n: number) => "$" + n.toLocaleString("en-US");
  const one = (t: string) => t.replace(/\s*\n+\s*/g, " / ").trim();
  const lines: string[] = [], off: string[] = [];
  const addedIds = new Set((s.added ?? []).map((a) => a.id));
  for (const a of s.added ?? []) {
    const e = s.services?.[a.id] ?? {};
    if (e.hidden || e.deleted) continue;
    lines.push(`- ${e.name || a.name} (a service she added): ${money(e.price ?? a.price)}, ${e.min ?? a.min} min` + (a.deposit ? `, ${money(a.deposit)} deposit when booked` : "") + "." +
      (e.about || e.desc || a.desc ? "\n  " + one(e.about || e.desc || a.desc || "") : ""));
  }
  for (const [id, e] of Object.entries(s.services ?? {})) {
    if (addedIds.has(id)) continue;
    const b = BASE[id], group = MENU_GROUPS[id];
    const name = e.name || b?.name || group?.name || id.replace(/-menu$/, "").replace(/-/g, " ");
    if (e.hidden || e.deleted) { off.push(name); continue; }
    if (group) {
      /* a heading: only its own text (one that is really an option's is left out; each option's own is in the bundle) */
      const h = headingText(id, s), changed = (h.desc && h.desc !== group.desc) || (h.about && h.about !== group.about);
      const tagged = e.note && e.note !== "none" ? ` (tagged "${e.note}")` : "";
      if (!changed && !tagged) continue;
      lines.push(`- The "${name}" heading on the menu${tagged}.` + (changed ? [h.desc ? "\n  Its line: " + one(h.desc) : "", h.about ? "\n  Its description (for every option without its own): " + one(h.about) : ""].join("") : ""));
      continue;
    }
    const bits: string[] = [];
    if (b && e.name && e.name !== b.name) bits.push(`now called "${e.name}" (it was "${b.name}")`);
    if (e.price != null && (!b || Math.round(e.price * 100) !== b.price_cents)) bits.push(e.price > 0 ? `${money(e.price)}` : "no charge at booking (already paid for)");
    if (e.min != null) bits.push(`${e.min} min`);
    if (e.note && e.note !== "none") bits.push(`tagged "${e.note}"`);
    const text = [e.desc && e.desc !== "none" ? "Short description: " + one(e.desc) : "", e.about ? "Full description: " + one(e.about) : ""].filter(Boolean);
    if (!bits.length && !text.length) continue;
    lines.push(`- ${name}${bits.length ? ": " + bits.join(", ") : ""}.` + text.map((t) => "\n  " + t).join(""));
  }
  if (!lines.length && !off.length) return "";
  return ["# Her menu right now (her own latest changes in Studio)",
    "Where a name, price, length or description here differs from anything above, this is the current one: use these names and numbers, and don't mention the old ones.",
    ...lines, off.length ? "- Not offered right now (don't suggest or price them): " + off.join("; ") + "." : ""].filter(Boolean).join("\n");
}

/** Time she keeps free around an appointment when a service doesn't say: none before, 30 minutes of cleaning after. */
export const BUFFER = { pre: 0, post: 30 };

/** The time kept free before and after a visit: the longest of its services' (several treatments are one appointment). */
export const buffersFor = (s: ServiceSettings, services: string[]) => {
  if (!services.length) return { ...BUFFER };
  let pre = 0, post = 0;
  for (const id of services) {
    const e = s.services[id] ?? {};
    pre = Math.max(pre, e.pre ?? BUFFER.pre);
    post = Math.max(post, e.post ?? BUFFER.post);
  }
  return { pre, post };
};

/** Her deposit for a service, in cents. */
export const depositCents = (s: ServiceSettings, serviceId: string) =>
  Object.prototype.hasOwnProperty.call(s.deposits, serviceId) ? Math.round(s.deposits[serviceId] * 100) : (CATALOG[serviceId]?.deposit_cents ?? 0);

/** The forms that go with a visit's services (each once). */
export const formsForServices = (s: ServiceSettings, services: string[]) => {
  const ids = new Set(services.flatMap((sid) => s.formsFor[sid] ?? []));
  return s.forms.filter((f) => ids.has(f.id) && isLive(f));   // drafts and switched-off forms are never asked for
};
