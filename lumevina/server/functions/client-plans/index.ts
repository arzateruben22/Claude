// Lumevina — Supabase Edge Function: client-plans
//
// The skin plan Evelyn writes for each client (dashboard → Clients → Skin
// plan), stored in client_plans (server/schema.sql) and shared by
// js/skin-plans.js. The client reads theirs in My Profile; Ask Lumevina
// answers their routine questions from it (functions/ask).
//
// POST { action: "mine" }                       with the client's Supabase session
//   → { plan, updatedAt } or { plan: null }
//
// POST { action: "list" }                                     + x-studio-key
//   → { plans: [{ email, name, plan, updatedAt }] }
//
// POST { action: "save", email, name?, plan }                 + x-studio-key
//   Writes the whole plan (see ../_shared/plans.ts for its shape).
//   → { email, plan, updatedAt }
//
// POST { action: "remove", email }                            + x-studio-key
//
// Deploy:  supabase functions deploy client-plans --no-verify-jwt
// Who may call: Evelyn, signed in (STUDIO_SIGNIN_EMAILS), or the old shared STUDIO_KEY until then (_shared/studio.ts)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanPlan, cleanRecs } from "../_shared/plans.ts";
import { withLinks } from "../_shared/chart.ts";
import { blueprintText, cleanBlueprint, draftReply, library, resolveGuides, thread } from "../_shared/blueprint.ts";
import { readPhotos, savePhotos } from "../_shared/photos.ts";
import { notifyOwner } from "../_shared/notify.ts";
import { studioGate } from "../_shared/studio.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const email = String(body.email ?? "").trim().toLowerCase();

  switch (body.action) {
    case "mine": {
      const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
      if (!jwt || jwt === Deno.env.get("SUPABASE_ANON_KEY")) return json({ reason: "signed_out" }, 401);
      const { data: u } = await db.auth.getUser(jwt);
      if (!u.user?.email) return json({ reason: "signed_out" }, 401);
      const { data } = await db.from("client_plans").select("plan, updated_at").eq("email", u.user.email.toLowerCase()).maybeSingle();
      const { data: ph } = await db.from("client_photos").select("*").eq("email", u.user.email.toLowerCase()).eq("shared", true).order("taken_on", { ascending: false }).limit(24);
      const photos = await withLinks(db, ph ?? []);   // only the ones Evelyn shared
      return json(data ? { plan: cleanPlan(data.plan), updatedAt: data.updated_at, photos } : { plan: null, photos });
    }

    // ── The Acne Blueprint, for the signed-in client: only what Evelyn published (never her draft) ──
    case "blueprint":
    case "messages":
    case "message_send": {
      const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
      if (!jwt || jwt === Deno.env.get("SUPABASE_ANON_KEY")) return json({ reason: "signed_out" }, 401);
      const { data: u } = await db.auth.getUser(jwt);
      const me = u.user?.email?.toLowerCase();
      if (!me) return json({ reason: "signed_out" }, 401);
      if (body.action === "blueprint") {
        const { data: bp } = await db.from("client_blueprints").select("enrolled, published, published_at, version, changes, name").eq("email", me).maybeSingle();
        if (!bp?.enrolled || !bp.published) return json({ enrolled: !!bp?.enrolled, blueprint: null });
        const pub = cleanBlueprint(bp.published);
        return json({ enrolled: true, blueprint: { ...pub, guides: resolveGuides(pub, await library(db)) }, published_at: bp.published_at, version: bp.version, changes: bp.changes ?? [] });
      }
      if (body.action === "messages") {
        const list = (await thread(db, me)).map(({ draft: _d, ...m }) => m);   // her drafts stay hers
        return json({ messages: list });
      }
      // message_send: their words (and up to 3 photos) go to Evelyn like an Ask Lumevina question, with a drafted reply for her
      const text = String(body.text ?? "").trim().slice(0, 2000);
      const photos = readPhotos(body.photos);
      if (!text && !photos.length) return json({ reason: "empty" }, 400);
      const id = crypto.randomUUID();
      const paths = await savePhotos(db, id, photos);
      const { data: bp } = await db.from("client_blueprints").select("published, name").eq("email", me).maybeSingle();
      const { data: pl } = await db.from("client_plans").select("plan, updated_at, name").eq("email", me).maybeSingle();
      const name = String(bp?.name || pl?.name || u.user?.user_metadata?.name || me.split("@")[0]).slice(0, 120);
      let draft: string | null = null;
      try { draft = await draftReply(blueprintText(bp?.published ? cleanBlueprint(bp.published) : null) || "No Blueprint yet.", text || "(sent a photo)"); } catch (e) { console.error("draft", e); }
      const { error } = await db.from("questions").insert({
        id, name, email: me, member: true, kind: "skin", text: text || "Sent a photo", draft, photos: paths, source: "blueprint",
        due_at: new Date(Date.now() + 24 * 36e5).toISOString(),
      });
      if (error) { console.error("message", error); return json({ reason: "not_saved" }, 500); }
      await notifyOwner(db, { kind: "question", email: true, url: "dashboard.html#/clients", title: `Message from ${name}`,
        body: (text || "A photo").slice(0, 200) + (paths.length ? `\n\n${paths.length === 1 ? "A photo is" : paths.length + " photos are"} attached.` : "") + (draft ? "\n\nA reply is drafted for you in their chart." : "") }).catch(() => null);
      return json({ ok: true, messages: (await thread(db, me)).map(({ draft: _d, ...m }) => m) });
    }

    case "list": {
      { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
      const { data } = await db.from("client_plans").select("*").order("updated_at", { ascending: false });
      return json({ plans: (data ?? []).map((r: any) => ({ email: r.email, name: r.name ?? "", plan: cleanPlan(r.plan), updatedAt: r.updated_at })) });
    }

    case "save": {
      { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      // the skin plan editor doesn't send her product recommendations: keep the ones saved (Dec 19 2026)
      const { data: had } = await db.from("client_plans").select("plan").eq("email", email).maybeSingle();
      const plan = cleanPlan(body.plan?.recs === undefined && had?.plan?.recs ? { ...body.plan, recs: had.plan.recs } : body.plan);
      const { data: c } = await db.from("clients").select("id").eq("email", email).maybeSingle();
      const row = { email, client_id: c?.id ?? null, name: body.name ? String(body.name).slice(0, 120) : null, plan, updated_at: new Date().toISOString() };
      const { error } = await db.from("client_plans").upsert(row);
      if (error) { console.error(error); return json({ reason: "failed" }, 500); }
      return json({ email, plan, updatedAt: row.updated_at });
    }

    // ── Recommended for You (Dec 19 2026): the products Evelyn recommends for a client and her note, from their chart.
    //    Kept with their skin plan (client_plans.plan.recs), so the client reads them with "mine", in My Profile. ──
    case "recs_get": {                            // { email } → { recs: { ids, note, at } | null }
      { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const { data } = await db.from("client_plans").select("plan").eq("email", email).maybeSingle();
      return json({ recs: cleanRecs(data?.plan?.recs) });
    }
    case "recs_save": {                           // { email, name?, ids: [...], note? } → { recs } (none left: cleared)
      { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
      if (!EMAIL.test(email)) return json({ reason: "email" }, 400);
      const { data: had } = await db.from("client_plans").select("plan, name, client_id").eq("email", email).maybeSingle();
      const recs = cleanRecs({ ids: body.ids, note: body.note, at: new Date().toISOString() });
      const { recs: _old, ...rest } = cleanPlan(had?.plan ?? {}) as any;
      if (!had && !recs) return json({ recs: null });
      const { data: c } = had?.client_id ? { data: { id: had.client_id } } : await db.from("clients").select("id").eq("email", email).maybeSingle();
      const row = { email, client_id: c?.id ?? null, name: had?.name ?? (body.name ? String(body.name).slice(0, 120) : null), plan: cleanPlan(recs ? { ...rest, recs } : rest),
        updated_at: new Date().toISOString() };
      const { error } = await db.from("client_plans").upsert(row);
      if (error) { console.error(error); return json({ reason: "failed" }, 500); }
      return json({ recs });
    }

    case "remove": {
      { const g = await studioGate(req); if (g) return json({ reason: g.reason, why: g.why }, g.status); }
      await db.from("client_plans").delete().eq("email", email);
      return json({ email, removed: true });
    }

    default:
      return json({ error: "unknown action" }, 400);
  }
});
