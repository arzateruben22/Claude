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

/* Her starting guides. Short, plain, first person. She edits any of them in Studio; a client's copy can be edited too. */
export const GUIDES: { id: string; title: string; body: string; sort: number }[] = [
  { id: "what-to-expect", sort: 10, title: "What to expect in your first 90 days",
    body: "Acne starts deep in the pore weeks before you ever see it, so the breakouts you get in the first month or two were already on their way before we started. That's normal, and it doesn't mean the routine isn't working.\n\nMost clients are clear or close to it in 3 to 6 months. We check in every 2 weeks so I can make your routine a little stronger at the right pace: strong enough to keep you moving forward, gentle enough that your skin stays comfortable.\n\nThe biggest thing you control is consistency. Use your routine exactly as written, every day, and don't run out of product." },
  { id: "when-to-message", sort: 20, title: "When to message me",
    body: "Message me right away if:\n• anything stings or burns, or tingles more than a 2 out of 10. Wash it off and skip it until you hear from me.\n• you get itching, swelling or a rash. That can be an allergy, which is different from normal dryness. Stop the Acne Med and message me.\n• your skin is so dry or tight that it's uncomfortable. Don't just stop: I'll adjust the routine with you.\n\nAlso tell me when you start or stop any medication, get a sunburn, plan waxing or laser, or become pregnant. A quick photo in good light helps me a lot." },
  { id: "acne-med", sort: 30, title: "Using your Acne Med",
    body: "• Keep it off your eyelids, under-eyes and neck; that skin is too delicate.\n• Smile lines get dry first. A very thin layer of Vaseline there for a few days helps.\n• Let it dry for a full minute before moisturizer, and before bed.\n• Wash it off before you work out or get hot in the sun.\n• It bleaches fabric: white pillowcases and an old T-shirt are your friends. Wash your hands after.\n• Some dryness is expected while your skin gets used to it. Uncomfortable dryness isn't: message me." },
  { id: "ingredients", sort: 40, title: "Checking your makeup, hair and body products",
    body: "Some very common ingredients clog acne-prone pores. Before you use anything new on your face, hairline, chest or back, check the ingredient list for:\n• coconut oil and coconut-derived ingredients\n• isopropyl myristate and isopropyl palmitate\n• lanolin and acetylated lanolin\n• algae and carrageenan, and anything with \"seaweed\" or \"kelp\"\n• sodium lauryl sulfate (SLS), common in shampoo and toothpaste\n• heavy butters and oils such as cocoa butter\n\nHaircare counts: conditioner and styling products run onto your forehead, cheeks and back. Not sure about something? Send me a photo of the ingredient list and I'll check it." },
  { id: "habits", sort: 50, title: "Little habits that help",
    body: "• Change your pillowcase often, twice a week if you can.\n• Skip fabric softener and dryer sheets; they leave a waxy film on towels and sheets. Dryer balls work instead.\n• Wipe your phone screen, and keep your hands off your face.\n• Breakouts around the mouth? Lip balm and toothpaste are common culprits. Plain petroleum jelly and an SLS-free toothpaste help.\n• Sleep and stress matter: stress tells your skin to make more oil." },
  { id: "food", sort: 60, title: "Food and supplements we talked about",
    body: "This isn't about cutting foods out completely; it's about noticing patterns and cutting back where it helps. For many acne-prone clients, the common triggers are:\n• iodides: iodized salt, seaweed and kelp, some seafood, and supplements with iodine or kelp\n• dairy, especially milk\n• whey and soy protein shakes and bars\n• biotin and high-dose B12 supplements\n\nTry swaps like sea salt, oat or almond milk, and a pea protein you've checked. Never stop a medication or prescribed supplement without talking to your doctor first: this is skincare guidance, not medical advice." },
  { id: "hands-off", sort: 70, title: "Hands off: ice instead of picking",
    body: "Picking turns a pimple that would heal in days into a mark that lasts months. When something comes up, hold an ice cube on it in slow circles for 1 to 2 minutes, twice a day. It calms the swelling and the urge to touch it." },
  { id: "spf", sort: 80, title: "SPF every single day",
    body: "Your routine makes your skin more sensitive to the sun, and sun deepens the dark marks we're fading. Wear your sunscreen every morning, even indoors (UV comes through windows) and even when it's cloudy. Reapply when you're outside for long." },
];

/* The first two weeks with Acne Med, as a starting point she adjusts per client */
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
    guides: list(b?.guides).slice(0, 20).map((g: any) => ({ id: str(g?.id, 60), title: str(g?.title, 120), body: str(g?.body, 3000), on: on(g?.on) })).filter((g) => g.id && g.title),
  };
}
export type Blueprint = ReturnType<typeof cleanBlueprint>;

/** A fresh draft from their skin plan and her guides. */
export function templateFor(plan: any, guides: { id: string; title: string; body: string }[], first: string) {
  const p = cleanPlan(plan ?? {});
  return cleanBlueprint({
    intro: { on: true, text: `${first ? first + ", this" : "This"} is your Acne Blueprint: everything we went over, in one place. Open it any night you're not sure what to do, and message me any time.` },
    goals: { on: true, items: p.goals.length ? p.goals : p.concerns },
    routine: { on: true, morning: p.morning, night: p.night, weekly: p.weekly },
    schedule: { on: false, rows: FIRST_TWO_WEEKS, start: today() },
    checkin: { on: true, date: "", note: "" },
    personal: { on: false, text: "" },
    guides: guides.filter((g) => ["what-to-expect", "when-to-message", "acne-med"].includes(g.id)).map((g) => ({ ...g, on: true })),
  });
}

export async function library(db: any) {
  const { data } = await db.from("blueprint_guides").select("*").order("sort");
  const mine = new Map((data ?? []).map((g: any) => [g.id, g]));
  // her edits win; her own guides are added; the defaults fill in the rest
  const out = GUIDES.map((g) => (mine.get(g.id) as any) ?? g);
  for (const g of data ?? []) if (!GUIDES.some((d) => d.id === g.id)) out.push(g);
  return out.map((g: any) => ({ id: g.id, title: g.title, body: g.body, sort: g.sort ?? 100 })).sort((a, b) => a.sort - b.sort);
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
export async function shareGuide(db: any, guide: { id: string; title: string; body: string }, emails: string[], note: string) {
  const done: string[] = [];
  for (const email of emails.slice(0, 100)) {
    const { data: row } = await db.from("client_blueprints").select("*").eq("email", email).maybeSingle();
    if (!row) continue;
    const add = (b: any) => { const c = cleanBlueprint(b ?? {}); c.guides = c.guides.filter((g) => g.id !== guide.id).concat([{ ...guide, on: true }]); return c; };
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
  return lines.join("\n");
}
