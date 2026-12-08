// Puts Evelyn's form drafts into her saved settings (site_settings → service_settings), as drafts she approves in Studio.
// A form with the same id is replaced (status kept if she already approved or switched it off); her other forms,
// services and settings are untouched. Each draft's services get it in formsFor (drafts are never asked for until live).
// The merged value is run through the server's own cleaner first, and the run stops if anything would be dropped.
//
//   node scripts/forms/apply-drafts.mjs [--dry]          (needs the Supabase Management API reachable, as q.sh)
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FACIAL_FORMS } from "./facial-forms.mjs";

const PROJECT = "jvyfpinskbcuojpbvrhu";
// through curl, like scratchpad q.sh: the environment's network proxy adds the Management API credential
const sql = async (query) => {
  const body = join(mkdtempSync(join(tmpdir(), "lv-sql-")), "q.json");
  writeFileSync(body, JSON.stringify({ query }));
  const t = execFileSync("curl", ["-s", "-X", "POST", `https://api.supabase.com/v1/projects/${PROJECT}/database/query`, "-H", "Authorization: Bearer placeholder",
    "-H", "Content-Type: application/json", "--data-binary", `@${body}`], { maxBuffer: 64 << 20 }).toString();
  const j = JSON.parse(t);
  if (!Array.isArray(j)) throw new Error(t.slice(0, 300));
  return j;
};

const extra = await import("./more-forms.mjs").then((m) => m.MORE_FORMS, () => []);
const DRAFTS = [...FACIAL_FORMS, ...extra];

// the server's own cleaner, bundled for node
const dir = mkdtempSync(join(tmpdir(), "lv-forms-"));
execFileSync("npx", ["-y", "esbuild@0.24.0", "server/functions/_shared/service-settings.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${dir}/ss.mjs`, "--log-level=error"]);
const { cleanServiceSettings } = await import(`${dir}/ss.mjs`);

const [row] = await sql("select value from site_settings where key = 'service_settings'");
const cur = row?.value ?? { deposits: {}, forms: [], formsFor: {}, services: {}, added: [], enhancements: [] };
const forms = [...(cur.forms ?? [])], formsFor = { ...(cur.formsFor ?? {}) };
for (const d of DRAFTS) {
  const { services, ...f } = d;
  const i = forms.findIndex((x) => x.id === f.id);
  if (i !== -1) { f.status = forms[i].status ?? f.status; f.version = forms[i].version ?? f.version; forms[i] = f; } else forms.push(f);
  for (const sid of services ?? []) formsFor[sid] = [...new Set([...(formsFor[sid] ?? []), f.id])];
}
const enhancements = [...(cur.enhancements ?? [])];
for (const e of (await import("./more-forms.mjs").then((m) => m.STEP_ADDONS ?? [], () => []))) {
  const i = enhancements.findIndex((x) => x.id === e.id);
  if (i === -1) enhancements.push(e);   // never overwrites one she has already edited
}
const next = { ...cur, forms, formsFor, enhancements, at: new Date().toISOString() };
const clean = cleanServiceSettings(next);

// nothing of the drafts may be lost on the way in
let bad = 0;
for (const d of DRAFTS) {
  const c = clean.forms.find((x) => x.id === d.id);
  if (!c) { console.error("dropped form", d.id); bad++; continue; }
  if (c.questions.length !== d.questions.length) { console.error(d.id, "questions", d.questions.length, "→", c.questions.length); bad++; }
  const ids = new Set();
  for (const q of d.questions) {
    if (ids.has(q.id)) { console.error(d.id, "duplicate id", q.id); bad++; }
    ids.add(q.id);
    const cq = c.questions.find((x) => x.id === q.id);
    if (!cq) continue;
    for (const k of ["when", "exclusive", "flag", "prefill", "appt", "staff", "options", "help"]) {
      if (q[k] !== undefined && JSON.stringify(q[k]) !== JSON.stringify(cq[k])) { console.error(d.id, q.id, k, JSON.stringify(q[k]), "→", JSON.stringify(cq[k])); bad++; }
    }
    if (q.when && !d.questions.some((p) => p.id === q.when.q)) { console.error(d.id, q.id, "follows a question that isn't there:", q.when.q); bad++; }
    if (q.label.length > 4000) { console.error(d.id, q.id, "label too long"); bad++; }
  }
  for (const k of ["guardian", "reuse", "steps", "linkNote", "everyVisit", "addons", "intro", "review"]) {
    if (d[k] !== undefined && JSON.stringify(d[k]) !== JSON.stringify(c[k])) { console.error(d.id, "form", k, "changed"); bad++; }
  }
  for (const sid of d.services ?? []) if (!(clean.formsFor[sid] ?? []).includes(d.id)) { console.error(d.id, "not on", sid); bad++; }
}
if (bad) { console.error(bad, "problem(s): nothing saved"); process.exit(1); }
for (const d of DRAFTS) console.log(`${d.id}: ${d.questions.length} questions, ${d.questions.filter((q) => q.staff).length} yours only, ${d.questions.filter((q) => q.when).length} follow-ups, on ${(d.services ?? []).length} services`);
if (process.argv.includes("--dry")) { console.log("dry run: nothing saved"); process.exit(0); }
const json = JSON.stringify(clean);
if (json.includes("$lvf$")) throw new Error("quote tag clash");
await sql(`update site_settings set value = $lvf$${json}$lvf$::jsonb, updated_at = now() where key = 'service_settings'`);
const [check] = await sql("select jsonb_array_length(value->'forms') as n, value->>'at' as at from site_settings where key = 'service_settings'");
console.log("saved:", check.n, "forms, at", check.at);
