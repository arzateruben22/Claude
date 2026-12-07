// Lumevina — The Acne Blueprint: each Acne Bootcamp client's private plan, written by Evelyn.
//
// A Blueprint is built from her one template: she turns sections on or off, edits the wording, and adds
// personal instructions. The routine comes from (and goes back to) the client's skin plan, so it's entered once.
//
//   GUIDES                       her starting library, in her voice (the Face Reality consultation packet was the reference)
//   cleanBlueprint(b)            a Blueprint as stored: every field bounded
//   templateFor(plan, guides)    a fresh draft from the client's skin plan and the default guides
//   publish(db, email, note)     the draft becomes what the client sees: dated, versioned, routine synced, client emailed
//   shareGuide(db, guide, emails, note) → one guide added to each client's published Blueprint (and draft)
//   thread(db, email)            the Message Evelyn thread (the questions table), oldest first, photo links for an hour
//   draftReply(context)          the assistant's suggested reply; she edits and sends it herself
//
// Nothing here reaches the client except publish(), shareGuide() and a reply she sends.

// deno-lint-ignore-file no-explicit-any
import Anthropic from "npm:@anthropic-ai/sdk@0.131.0";
import { cleanPlan } from "./plans.ts";
import { esc, page, sendEmail } from "./mail.ts";

const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const isDay = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ""));
const today = () => new Date().toISOString().slice(0, 10);
const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

/* Her guide library: one version of each guide (./guides.json, generated into ./guides.ts by scripts/guides.py).
   Her edits in Studio are stored in blueprint_guides and win. A client's Blueprint refers to a guide by id, so
   changing the library changes it for everyone who has it, unless she wrote custom wording just for that person. */
import { GUIDES, type Guide } from "./guides.ts";
export { GUIDES };

export const FIRST_TWO_WEEKS = [
  { from: 1, to: 3, what: "Acne Med on for 15 minutes, then wash it off" },
  { from: 4, to: 7, what: "Acne Med on for 30 minutes, then wash it off" },
  { from: 8, to: 10, what: "Acne Med on for 1 hour, then wash it off" },
  { from: 11, to: 13, what: "Acne Med on for 2 hours, then wash it off" },
  { from: 14, to: 0, what: "Leave Acne Med on overnight, if your skin isn't dry or irritated. Let it dry for a minute before moisturizer." },
];

const steps = (v: unknown) => list(v).slice(0, 12).map((s: any) => ({ id: str(s?.id, 60), name: str(s?.name, 80), how: str(s?.how, 300) })).filter((s) => s.name);
const on = (v: any, dflt = true) => (v == null ? dflt : !!v);

/** A Blueprint as stored. */
export function cleanBlueprint(b: any) {
  return {
    intro: { on: on(b?.intro?.on), text: str(b?.intro?.text, 1200) },
    goals: { on: on(b?.goals?.on), items: list(b?.goals?.items).slice(0, 8).map((g) => str(g, 120)).filter(Boolean) },
    routine: { on: on(b?.routine?.on), morning: steps(b?.routine?.morning), night: steps(b?.routine?.night), weekly: steps(b?.routine?.weekly) },
    schedule: {
      on: on(b?.schedule?.on, false), title: str(b?.schedule?.title, 80) || "Your first two weeks",
      start: isDay(b?.schedule?.start) ? String(b.schedule.start) : "",
      rows: list(b?.schedule?.rows).slice(0, 10).map((r: any) => ({ from: Math.max(1, Math.min(120, Math.round(Number(r?.from) || 1))), to: Math.max(0, Math.min(120, Math.round(Number(r?.to) || 0))), what: str(r?.what, 300) })).filter((r) => r.what),
    },
    checkin: { on: on(b?.checkin?.on), date: isDay(b?.checkin?.date) ? String(b.checkin.date) : "", note: str(b?.checkin?.note, 300) },
    personal: { on: on(b?.personal?.on), text: str(b?.personal?.text, 2000) },
    // a guide in this Blueprint: on/off, a note just for them, and (only if custom) her wording for them
    guides: list(b?.guides).slice(0, 40).map((g: any) => ({ id: str(g?.id, 60), on: on(g?.on), note: str(g?.note, 1000), custom: !!g?.custom,
      title: g?.custom ? str(g?.title, 120) : "", body: g?.custom ? str(g?.body, 6000) : "" })).filter((g) => g.id),
  };
}
export type Blueprint = ReturnType<typeof cleanBlueprint>;

/** A fresh draft from their skin plan and her guides. */
export function templateFor(plan: any, guides: { id: string; starter?: boolean }[], first: string) {
  const p = cleanPlan(plan ?? {});
  return cleanBlueprint({
    intro: { on: true, text: `${first ? first + ", this" : "This"} is your Acne Blueprint: everything we went over, in one place. Open it any night you're not sure what to do, and message me any time.` },
    goals: { on: true, items: p.goals.length ? p.goals : p.concerns },
    routine: { on: true, morning: p.morning, night: p.night, weekly: p.weekly },
    schedule: { on: false, rows: FIRST_TWO_WEEKS, start: today() },
    checkin: { on: true, date: "", note: "" },
    personal: { on: false, text: "" },
    guides: guides.filter((g) => g.starter).map((g) => ({ id: g.id, on: true })),   // her starting guides
  });
}

export async function library(db: any) {
  const { data } = await db.from("blueprint_guides").select("*").order("sort");
  const mine = new Map((data ?? []).map((g: any) => [g.id, g]));
  // her edits win; her own guides are added; the defaults fill in the rest
  const out = GUIDES.map((g) => (mine.get(g.id) as any) ?? g);
  for (const g of data ?? []) if (!GUIDES.some((d) => d.id === g.id)) out.push(g);
  const dflt = new Map(GUIDES.map((g) => [g.id, g.starter]));
  return out.map((g: any) => ({ id: g.id, title: g.title, body: g.body, sort: g.sort ?? 100, starter: g.starter ?? dflt.get(g.id) ?? false }))
    .sort((a: any, b: any) => a.sort - b.sort) as Guide[];
}

/** What the client sees: each guide that's on, in library order, with the library's words (or hers for them) and her note. */
export function resolveGuides(b: Blueprint, lib: Guide[]) {
  const byId = new Map(lib.map((g) => [g.id, g]));
  const order = new Map(lib.map((g, i) => [g.id, i]));
  return b.guides.filter((g) => g.on).map((g) => {
    const L = byId.get(g.id);
    const title = g.custom && g.title ? g.title : L?.title ?? g.title;
    const body = g.custom && g.body ? g.body : L?.body ?? g.body;
    return { id: g.id, on: true, note: g.note, custom: g.custom, title, body };
  }).filter((g) => g.title && g.body).sort((x, y) => (order.get(x.id) ?? 999) - (order.get(y.id) ?? 999));
}

const notifyClient = async (email: string, name: string | null, version: number, note: string) => {
  const first = String(name ?? "").split(" ")[0];
  const link = site() ? `${site()}/#blueprint` : "";
  return sendEmail(email, version <= 1 ? "Your Acne Blueprint is ready" : "I updated your Acne Blueprint", page(first ? `Hi ${first},` : "Hi,",
    `<p style="font-size:15px;line-height:1.55">${version <= 1 ? "Your Acne Blueprint is ready: your routine, what to do tonight, and everything we went over." : "I made a change to your Acne Blueprint."}</p>` +
    (note ? `<p style="font-size:15px;line-height:1.55;padding:12px 14px;background:#F6F1EA;border-radius:12px"><strong>What changed:</strong> ${esc(note)}</p>` : "") +
    (link ? `<p style="margin-top:18px"><a href="${esc(link)}" style="display:inline-block;background:#161412;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">Open my Blueprint</a></p>` : "") +
    `<p style="margin-top:18px;font-size:13px;color:#7D5A44">Sign in with this email address to see it. Questions? Message me from your Blueprint.</p>`),
    Deno.env.get("OWNER_EMAIL") ?? undefined);
};

/** The draft becomes what the client sees. */
export async function publish(db: any, email: string, note: string) {
  const { data: row } = await db.from("client_blueprints").select("*").eq("email", email).maybeSingle();
  if (!row?.draft) throw { reason: "no_draft" };
  const published = cleanBlueprint(row.draft);
  const version = (row.version ?? 0) + 1;
  const text = str(note, 400) || (version === 1 ? "Your first Blueprint." : "");
  const changes = [{ at: today(), version, text }, ...list(row.changes)].slice(0, 60);
  const now = new Date().toISOString();
  const { error } = await db.from("client_blueprints").update({ published, published_at: now, version, changes }).eq("email", email);
  if (error) throw error;
  // the routine is entered once: it goes back to their skin plan too, with the same dated note
  const { data: pl } = await db.from("client_plans").select("plan, name").eq("email", email).maybeSingle();
  const plan = cleanPlan(pl?.plan ?? {});
  plan.morning = published.routine.morning; plan.night = published.routine.night; plan.weekly = published.routine.weekly;
  if (published.goals.items.length) plan.goals = published.goals.items;
  if (text) plan.changes.unshift({ at: today(), text });
  await db.from("client_plans").upsert({ email, name: pl?.name ?? row.name ?? null, plan: cleanPlan(plan), updated_at: now });
  const emailed = await notifyClient(email, row.name, version, text).catch(() => false);
  return { published, published_at: now, version, changes, emailed };
}

/** One guide into each client's Blueprint, published right away, with a dated note. */
export async function shareGuide(db: any, guide: { id: string; title: string }, emails: string[], note: string) {
  const done: string[] = [];
  for (const email of emails.slice(0, 100)) {
    const { data: row } = await db.from("client_blueprints").select("*").eq("email", email).maybeSingle();
    if (!row) continue;
    // switch it on for them (keeping any note or wording she already wrote for this person)
    const add = (b: any) => { const c = cleanBlueprint(b ?? {}); const had = c.guides.find((g) => g.id === guide.id);
      if (had) had.on = true; else c.guides.push({ id: guide.id, on: true, note: "", custom: false, title: "", body: "" }); return c; };
    const version = (row.version ?? 0) + 1;
    const text = str(note, 400) || `Added: ${guide.title}.`;
    const changes = [{ at: today(), version, text }, ...list(row.changes)].slice(0, 60);
    await db.from("client_blueprints").update({ published: add(row.published), draft: row.draft ? add(row.draft) : null, published_at: new Date().toISOString(), version, changes }).eq("email", email);
    await notifyClient(email, row.name, version, text).catch(() => false);
    done.push(email);
  }
  return done;
}

const PHOTO_BUCKET = "question-photos";
/** The Message Evelyn thread: every question and reply with this client, oldest first. */
export async function thread(db: any, email: string) {
  const { data } = await db.from("questions").select("id, text, reply, status, photos, created_at, answered_at, from_evelyn, source, draft")
    .eq("email", email).order("created_at", { ascending: true }).limit(200);
  const rows = data ?? [];
  const paths = rows.flatMap((q: any) => q.photos ?? []);
  const links = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) links.set(s.path, s.signedUrl);
  }
  const out: { id: string; from: "client" | "evelyn"; text: string; at: string; photos: string[]; waiting?: boolean; draft?: string }[] = [];
  for (const q of rows) {
    if (!q.from_evelyn && q.text) out.push({ id: q.id, from: "client", text: q.text, at: q.created_at, photos: (q.photos ?? []).map((p: string) => links.get(p)).filter(Boolean), waiting: q.status === "waiting", draft: q.draft ?? undefined });
    if (q.reply) out.push({ id: q.id + ":r", from: "evelyn", text: q.reply, at: q.answered_at ?? q.created_at, photos: [] });
  }
  return out;
}

const REPLY_RULES = `You draft a reply for Evelyn, a licensed esthetician and acne specialist at Lumevina Aesthetics Spa, to a message from one of her Acne Bootcamp clients.
Write in Evelyn's voice: warm, short, specific, first person ("I"). Use the client's current routine and Blueprint below; never invent products or steps that aren't in it.
If a change to the routine would help, suggest it plainly in the reply ("For the next few nights, use your Acne Med every other night"), and Evelyn will decide.
If the message sounds like an allergic reaction (itching, swelling, a rash), burning, or anything medical, tell them to stop the product and that Evelyn will look at it; suggest they see a doctor if it's severe. No diagnoses.
Return only the reply text, no greeting line with their name unless natural, no signature.`;

export async function draftReply(context: string, message: string) {
  const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const msg = await anthropic.beta.messages.create({
    model: "claude-fable-5-1", max_tokens: 1500,
    betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low" },
    system: [{ type: "text", text: REPLY_RULES, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages: [{ role: "user", content: `${context}\n\nTheir message:\n${message}` }],
  } as any);
  if (msg.stop_reason !== "end_turn") throw { reason: "draft" };
  return (msg.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

/** The Blueprint as plain text, for the assistant. */
export function blueprintText(b: Blueprint | null) {
  if (!b) return "";
  const lines = ["Their Acne Blueprint (what they see):"];
  if (b.goals.items.length) lines.push("- Goals: " + b.goals.items.join("; "));
  const st = (l: any[]) => l.map((s, i) => `  ${i + 1}. ${s.name}${s.how ? `: ${s.how}` : ""}`).join("\n");
  if (b.routine.morning.length) lines.push("- Morning:\n" + st(b.routine.morning));
  if (b.routine.night.length) lines.push("- Night:\n" + st(b.routine.night));
  if (b.schedule.on && b.schedule.rows.length) lines.push(`- ${b.schedule.title} (started ${b.schedule.start || "?"}):\n` + b.schedule.rows.map((r) => `  Days ${r.from}${r.to ? "–" + r.to : "+"}: ${r.what}`).join("\n"));
  if (b.checkin.date) lines.push(`- Next check-in: ${b.checkin.date}`);
  if (b.personal.on && b.personal.text) lines.push("- Personal instructions: " + b.personal.text);
  const shown = b.guides.filter((g) => g.on);
  if (shown.length) lines.push("- Guides in their Blueprint: " + shown.map((g) => (GUIDES.find((x) => x.id === g.id)?.title ?? g.title ?? g.id) + (g.note ? ` (her note: ${g.note})` : "")).join("; "));
  return lines.join("\n");
}
