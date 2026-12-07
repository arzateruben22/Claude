// Lumevina — Evelyn's private chart for each client, their progress photos, and the
// assistant that turns her quick note into drafts she approves (functions/studio → chart_*).
//
//   chartFor(db, email)          → { entries, photos }  newest first; photo links last an hour
//   saveEntry(db, email, e)      → the saved row       (insert, or update with e.id)
//   reminders(db)                → [{ kind, email, name, text, due }]  visits to chart, follow-ups due, prep for tomorrow
//   draftFromNote(note, file)    → { chart, routine, share, follow_up } for her to review; nothing is saved here
//
// Nothing here reaches the client. What she approves to share is written to their
// skin plan (client_plans) by the caller, as a dated "what changed" line or a visit note.

// deno-lint-ignore-file no-explicit-any
import Anthropic from "npm:@anthropic-ai/sdk@0.131.0";

export const PHOTO_BUCKET = "client-photos";
const MODEL = "claude-fable-5-1";
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const isDay = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ""));
const today = () => new Date().toISOString().slice(0, 10);

export function cleanEntry(e: any) {
  return {
    visit_date: isDay(e?.visit_date) ? String(e.visit_date) : today(),
    did: str(e?.did, 1200) || null,
    response: str(e?.response, 1200) || null,
    changed: str(e?.changed, 1200) || null,
    check_next: str(e?.check_next, 600) || null,
    follow_up_on: isDay(e?.follow_up_on) ? String(e.follow_up_on) : null,
    follow_up_done: !!e?.follow_up_done,
    shared_note: str(e?.shared_note, 1200) || null,
  };
}

export async function chartFor(db: any, email: string) {
  const { data: entries } = await db.from("client_chart").select("*").eq("email", email).order("visit_date", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  const { data: rows } = await db.from("client_photos").select("*").eq("email", email).order("taken_on", { ascending: false }).limit(60);
  const photos = await withLinks(db, rows ?? []);
  return { entries: entries ?? [], photos };
}

export async function withLinks(db: any, rows: any[]) {
  if (!rows.length) return [];
  const { data } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(rows.map((r) => r.path), 3600);
  const url: Record<string, string> = {};
  for (const d of data ?? []) if (d?.path && d?.signedUrl) url[d.path] = d.signedUrl;
  return rows.map((r) => ({ id: r.id, taken_on: r.taken_on, caption: r.caption, shared: r.shared, url: url[r.path] ?? null }));
}

export async function saveEntry(db: any, email: string, e: any) {
  const row = { ...cleanEntry(e), email, updated_at: new Date().toISOString() };
  const id = String(e?.id ?? "");
  const q = /^[0-9a-f-]{36}$/.test(id) ? db.from("client_chart").update(row).eq("id", id).eq("email", email) : db.from("client_chart").insert(row);
  const { data, error } = await q.select().single();
  if (error) throw error;
  return data;
}

/** One JPEG ("data:image/jpeg;base64,…", up to 3 MB), stored privately. */
export async function addPhoto(db: any, email: string, dataUrl: string, taken_on?: string, caption?: string, shared?: boolean) {
  const base64 = String(dataUrl ?? "").replace(/^data:image\/jpeg;base64,/, "");
  if (!base64 || base64.length > 4_200_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw { reason: "photo" };
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw { reason: "photo" };
  const path = `${email}/${crypto.randomUUID()}.jpg`;
  const up = await db.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  const { data, error } = await db.from("client_photos").insert({ email, path, taken_on: isDay(taken_on) ? taken_on : today(), caption: str(caption, 200) || null, shared: !!shared }).select().single();
  if (error) throw error;
  return (await withLinks(db, [data]))[0];
}

/** What needs her: visits not charted yet, follow-ups due, and tomorrow's clients (what she meant to check). */
export async function reminders(db: any) {
  const out: { kind: string; email: string; name: string; text: string; due: string }[] = [];
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), t = today();
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const { data: visits } = await db.from("bookings").select("guest_email, guest_name, date, status").in("status", ["completed", "held"]).gte("date", since).lte("date", tomorrow);
  const emails = [...new Set((visits ?? []).map((v: any) => String(v.guest_email).toLowerCase()))];
  const { data: charted } = emails.length ? await db.from("client_chart").select("email, visit_date, check_next").in("email", emails).order("visit_date", { ascending: false }) : { data: [] };
  const lastChart: Record<string, any> = {};
  for (const c of charted ?? []) if (!lastChart[c.email]) lastChart[c.email] = c;
  for (const v of visits ?? []) {
    const em = String(v.guest_email).toLowerCase(), name = v.guest_name || em;
    if (v.date <= t && v.status === "completed" && !(lastChart[em] && lastChart[em].visit_date >= v.date))
      out.push({ kind: "chart", email: em, name, text: `Chart ${name}'s visit`, due: v.date });
    if (v.date === tomorrow && v.status === "held" && lastChart[em]?.check_next)
      out.push({ kind: "prep", email: em, name, text: `${name} comes in tomorrow. Check: ${lastChart[em].check_next}`, due: v.date });
  }
  const { data: follow } = await db.from("client_chart").select("id, email, follow_up_on, check_next, changed").eq("follow_up_done", false).not("follow_up_on", "is", null).lte("follow_up_on", t);
  for (const f of follow ?? []) out.push({ kind: "follow", email: f.email, name: f.email, text: `Check in with ${f.email}${f.check_next ? ": " + f.check_next : ""}`, due: f.follow_up_on });
  return out.sort((a, b) => (a.due < b.due ? -1 : 1));
}

// ── the assistant: her quick note → drafts she reviews ─────────────────────
const DRAFT_FORMAT = {
  type: "json_schema" as const,
  schema: {
    type: "object",
    properties: {
      chart: {
        type: "object",
        properties: { did: { type: "string" }, response: { type: "string" }, changed: { type: "string" }, check_next: { type: "string" } },
        required: ["did", "response", "changed", "check_next"], additionalProperties: false,
      },
      routine: {
        type: "array",
        items: {
          type: "object",
          properties: {
            part: { type: "string", enum: ["morning", "night", "weekly"] },
            action: { type: "string", enum: ["update", "add", "remove"] },
            product: { type: "string" },
            how: { type: "string" },
          },
          required: ["part", "action", "product", "how"], additionalProperties: false,
        },
      },
      share: { type: "string" },
      follow_up: {
        type: "object",
        properties: { in_days: { type: "integer" }, text: { type: "string" } },
        required: ["in_days", "text"], additionalProperties: false,
      },
    },
    required: ["chart", "routine", "share", "follow_up"], additionalProperties: false,
  },
};

const DRAFT_RULES = `You help Evelyn, a licensed esthetician at Lumevina Aesthetics Spa, chart a client visit or check-in.
She types a quick note. Turn it into drafts she will review and approve; nothing you write is sent anywhere until she approves it.

Return:
- chart: her private chart entry, short and clinical, in her voice. did = what was done today (a treatment, or "Check-in" if it was a message or call); response = how the skin responded or looks; changed = routine changes in plain words; check_next = what to look at next visit or check-in. Empty string for anything the note doesn't say. Never invent a treatment, product or finding she didn't mention.
- routine: each change to the client's home routine she asked for. part is morning, night or weekly (if she says "every other night" or "at night", it's night). product: the product's name as it appears in their current plan when it's there; otherwise as she wrote it. how: the new instructions, complete and client-friendly (e.g. "Every other night for now, 2 to 3 drops"). action remove only when she says stop or remove. Empty list when she changed nothing.
- share: one or two warm sentences for the client's skin plan, in Evelyn's first person ("I"), saying what changed and why, without clinical jargon. Empty string when nothing changed for the client.
- follow_up: in_days = days from today until she wants to check in ("next week" = 7, "in two weeks" = 14, "tomorrow" = 1); 0 when she didn't ask for one. text = what to check, short.

No medical diagnoses. If the note mentions something that sounds medical (infection, allergic reaction), keep it factual in the chart and leave share empty.`;

export async function draftFromNote(note: string, fileText: string) {
  const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const msg = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 3000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: DRAFT_FORMAT },
    system: [{ type: "text", text: DRAFT_RULES, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages: [{ role: "user", content: `Today is ${today()}.\n\nThe client's current plan:\n${fileText || "(no plan yet)"}\n\nEvelyn's note:\n${note}` }],
  } as any);
  if (msg.stop_reason !== "end_turn") throw { reason: "draft" };
  const text = (msg.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

/** Applies what she approved to share: routine changes, a dated "what changed" line, a visit note. Returns the saved plan. */
export async function applyShare(db: any, email: string, share: any, cleanPlan: (p: any) => any, planText?: unknown) {
  const { data } = await db.from("client_plans").select("plan, name").eq("email", email).maybeSingle();
  const plan = cleanPlan(data?.plan ?? {});
  const day = isDay(share?.at) ? String(share.at) : today();
  const norm = (s: string) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  for (const r of Array.isArray(share?.routine) ? share.routine.slice(0, 12) : []) {
    const part = ["morning", "night", "weekly"].includes(r?.part) ? r.part : "night";
    const list: any[] = plan[part];
    const want = norm(r?.product);
    const i = list.findIndex((s) => want && (norm(s.name).includes(want) || want.includes(norm(s.name))));
    if (r?.action === "remove") { if (i !== -1) list.splice(i, 1); continue; }
    if (i !== -1) list[i].how = str(r?.how, 300) || list[i].how;
    else if (str(r?.product, 80)) list.push({ id: str(r?.id, 60), name: str(r.product, 80), how: str(r?.how, 300) });
  }
  if (str(share?.change, 400)) plan.changes.unshift({ at: day, text: str(share.change, 400) });
  if (str(share?.visit_note, 600)) plan.log.unshift({ at: day, text: str(share.visit_note, 600) });
  const saved = cleanPlan(plan);
  const row = { email, name: data?.name ?? null, plan: saved, updated_at: new Date().toISOString() };
  const { error } = await db.from("client_plans").upsert(row);
  if (error) throw error;
  return { plan: saved, updatedAt: row.updated_at };
}
