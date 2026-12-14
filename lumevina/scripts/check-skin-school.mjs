#!/usr/bin/env node
// Lumevina Skin School: the checker. Validates every lesson in docs/skin-school/lessons/ against the build contract
// (docs/skin-school/CONTRACT.md: section 5 the lesson contract and its rules, 6 block shapes, 8 claims, 9 shoot rows).
//
//   node scripts/check-skin-school.mjs            every lesson file
//   node scripts/check-skin-school.mjs 3-1 3-2    only these
//   node scripts/check-skin-school.mjs --dev      also files that start with "_" (the fixture)
//
// Prints errors and warnings per lesson with the field path, and exits 1 when there is an error.
// scripts/build-skin-school.mjs imports checkAll() and stops on an error.
//
// It reads files only. It never writes, never runs another builder, never opens the network.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SRC = path.join(ROOT, "docs", "skin-school");
export const LESSON_DIR = process.env.SK_LESSONS ? path.resolve(process.env.SK_LESSONS) : path.join(SRC, "lessons");   // SK_LESSONS: another folder, for drafts being written
export const FIGURE_DIR = process.env.SK_FIGURES ? path.resolve(process.env.SK_FIGURES) : path.join(SRC, "figures");   // SK_FIGURES: another folder, for tests only

export const FORMATS = ["case", "demonstration", "label", "reference", "exercise", "reading"];
// "ask" is a placement, not text: { type: "ask", who: "evelyn" | "clinician" } sets the lesson's own `ask.evelyn` or
// `ask.clinician` where the question arises, instead of at the foot of the lesson. The words stay in `ask`.
export const BLOCKS = ["p", "h", "quote", "fig", "photo", "steps", "table", "callout", "ref", "mistake", "label", "case", "sort", "order", "check", "try", "measure", "shelf", "ask"];
export const FIGURES = ["skin-layers", "barrier-wall", "observation-log", "label-anatomy", "drug-facts", "exfoliant-families", "retinoid-family", "who-answers", "hair-length", "timeline-90"];
export const MEASURES = ["two-finger", "pea", "rice", "light"];
export const CALLOUTS = ["tip", "ask", "doctor", "limit"];
export const SHELF_STAGES = ["start", "labels", "routine", "final"];
export const SORT_ART = ["jar", "jar-lid", "tube"];   // the workbook's three line drawings, for a sort item's `art`
export const CLAIM_KINDS = ["evelyn", "label", "regulation", "research", "practice", "script"];
export const CLAIM_STATUS = ["verified", "pending-evelyn", "pending-source"];
export const SHOOT_SETUPS = ["sink", "counter", "shelf", "desk", "treatment-room"];
export const SAVED_BLOCKS = ["case", "sort", "order", "try", "shelf"];   // plus a label that has a question
const ID_BLOCKS = ["label", "case", "sort", "order", "check", "try"];
const TOP_FIELDS = ["id", "title", "format", "minutes", "skill", "dek", "lede", "body", "takeaway", "ask", "sources", "claims", "approve", "shoot", "changed"];

// Evelyn's shelf: the only brands a lesson may name.
export const SHELF_BRANDS = ["Face Reality", "GlyMed Plus", "GlyMed", "Mixi", "Circadia", "Factor Five", "KRX", "Dermathod", "SIV"];
// Brands and stores a lesson must not name. Not every brand in the world: the ones a writer is likely to reach for.
const OTHER_BRANDS = ["CeraVe", "Cetaphil", "The Ordinary", "Neutrogena", "La Roche-Posay", "La Roche Posay", "Paula's Choice", "Olay", "Clinique", "Estee Lauder", "Estée Lauder", "Drunk Elephant", "Tatcha", "Kiehl's", "SkinCeuticals", "Differin", "Vaseline", "Aquaphor", "Eucerin", "Aveeno", "Supergoop", "EltaMD", "Bioderma", "Avene", "Avène", "Vichy", "Garnier", "L'Oreal", "L'Oréal", "Lancome", "Lancôme", "Nivea", "Glossier", "Sunday Riley", "Murad", "Dermalogica", "Mario Badescu", "First Aid Beauty", "Peter Thomas Roth", "Obagi", "iS Clinical", "PCA Skin", "Image Skincare", "SkinMedica", "ZO Skin", "Hero Cosmetics", "Mighty Patch", "Starface", "COSRX", "Laneige", "Innisfree", "Beauty of Joseon", "Fenty", "Summer Fridays", "Youth to the People", "Farmacy", "Shiseido", "SK-II", "Biossance", "Good Molecules", "Inkey List", "Naturium", "Byoma", "Cocokind", "Burt's Bees", "Pond's", "Noxzema", "Clean & Clear", "Stridex", "Proactiv", "PanOxyl", "Curology", "Le Mieux", "Ageless Grace", "Banana Boat", "Coppertone", "Hawaiian Tropic", "Sun Bum", "Black Girl Sunscreen", "Colorescience", "Augustinus Bader", "La Mer", "Charlotte Tilbury", "Sephora", "Ulta", "Amazon", "Walmart", "Walgreens", "CVS", "Costco", "TikTok Shop"];
const SERVICE_WORDS = ["facial", "peel", "ProCell", "microchanneling", "dermaplaning", "wax", "waxing", "consultation", "membership", "Acne Program", "visit", "appointment"];

const BANNED = [
  [/\bguarantee[ds]?\b/i, "“guarantee”"],
  [/\bcures?\b/i, "“cure”"],
  [/\bmiracles?\b/i, "“miracle”"],
  [/\bflawless\b/i, "“flawless”"],
  [/\banti[- ]?aging\b/i, "“anti-aging”"],
  [/\bdetox(?:es|ing|ify|ifies|ifying)?\b/i, "“detox”"],
  [/\btoxins?\b/i, "“toxins”"],
  [/\bpurge your\b/i, "“purge your”"],
  [/\bclinically[- ]proven\b/i, "“clinically proven”"],
  [/\bdermatologist[- ]recommended\b/i, "“dermatologist-recommended”"],
];

const isStr = (v) => typeof v === "string";
const full = (v) => isStr(v) && v.trim().length > 0;
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
export const stripTags = (s) => String(s ?? "").replace(/<[^>]+>/g, " ");
export const plain = (s) => stripTags(s).replace(/\[\d+\]/g, " ").replace(/\s+/g, " ").trim();
export const countWords = (s) => { const t = plain(s); return t ? t.split(" ").filter((w) => /[A-Za-z0-9]/.test(w)).length : 0; };
const sentences = (s) => plain(s).split(/(?<=[.?])\s+(?=[A-Z“"'‘(])/).filter(Boolean);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// for the quote rule and the claims echo: whitespace, straight and curly quotes, and inline tags do not matter
export const norm = (s) => stripTags(s).replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/\*\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/* Every piece of text a student reads, with its field path.
   count: goes toward the prose total (option and sort feedback and alt text do not). */
export function fields(L) {
  const out = [];
  const add = (p, text, count = true, kind = "text") => { if (isStr(text)) out.push({ path: p, text, count, kind }); };
  add("title", L.title, false);
  add("skill", L.skill, false);
  add("dek", L.dek);
  add("lede", L.lede);
  (Array.isArray(L.body) ? L.body : []).forEach((b, i) => {
    if (!isObj(b)) return;
    const p = `body[${i}]<${b.type}>`;
    const opts = (q, base, fbCounts = false) => (Array.isArray(q) ? q : []).forEach((o, k) => { if (isObj(o)) { add(`${base}.opts[${k}].x`, o.x); add(`${base}.opts[${k}].fb`, o.fb, fbCounts, "fb"); } });
    switch (b.type) {
      case "p": case "h": add(`${p}.x`, b.x); break;
      case "quote": add(`${p}.x`, b.x, true, "quote"); add(`${p}.from`, b.from, false); break;
      case "fig": add(`${p}.cap`, b.cap); add(`${p}.alt`, b.alt, false, "alt"); break;
      case "photo": add(`${p}.cap`, b.cap); add(`${p}.alt`, b.alt, false, "alt"); break;
      case "steps": add(`${p}.title`, b.title); (b.items || []).forEach((s, k) => { if (isObj(s)) { add(`${p}.items[${k}].h`, s.h); add(`${p}.items[${k}].x`, s.x); } }); add(`${p}.note`, b.note); break;
      case "table": add(`${p}.cap`, b.cap); (b.head || []).forEach((c, k) => add(`${p}.head[${k}]`, c)); (b.rows || []).forEach((r, k) => { if (isObj(r)) add(`${p}.rows[${k}].note`, r.note); else (Array.isArray(r) ? r : []).forEach((c, j) => add(`${p}.rows[${k}][${j}]`, c)); }); break;
      case "callout": add(`${p}.h`, b.h); add(`${p}.x`, b.x); (b.items || []).forEach((c, k) => add(`${p}.items[${k}]`, c)); break;
      case "ref": add(`${p}.title`, b.title); (b.rows || []).forEach((r, k) => { if (isObj(r)) { add(`${p}.rows[${k}].k`, r.k); add(`${p}.rows[${k}].v`, r.v); } }); add(`${p}.note`, b.note); break;
      case "mistake": add(`${p}.what`, b.what); add(`${p}.why`, b.why); add(`${p}.fix`, b.fix); break;
      case "label": add(`${p}.title`, b.title); add(`${p}.fiction`, b.fiction); (b.lines || []).forEach((l, k) => { if (isObj(l)) { add(`${p}.lines[${k}].x`, l.x); add(`${p}.lines[${k}].note`, l.note); } });
        if (isObj(b.ask)) { add(`${p}.ask.q`, b.ask.q); opts(b.ask.opts, `${p}.ask`); } break;
      case "case": add(`${p}.title`, b.title); add(`${p}.fiction`, b.fiction); add(`${p}.scene`, b.scene);
        (b.steps || []).forEach((s, k) => { if (isObj(s)) { add(`${p}.steps[${k}].say`, s.say); add(`${p}.steps[${k}].ask`, s.ask); opts(s.opts, `${p}.steps[${k}]`); add(`${p}.steps[${k}].then`, s.then); } });
        if (isObj(b.save)) add(`${p}.save.prompt`, b.save.prompt); break;
      case "sort": add(`${p}.title`, b.title); add(`${p}.intro`, b.intro); (b.bins || []).forEach((n, k) => { if (isObj(n)) { add(`${p}.bins[${k}].name`, n.name); add(`${p}.bins[${k}].hint`, n.hint); } });
        (b.items || []).forEach((it, k) => { if (isObj(it)) { add(`${p}.items[${k}].x`, it.x); if (isObj(it.fb)) for (const key of Object.keys(it.fb)) add(`${p}.items[${k}].fb.${key}`, it.fb[key], false, "fb"); } }); break;
      case "order": add(`${p}.title`, b.title); add(`${p}.intro`, b.intro); (b.items || []).forEach((it, k) => { if (isObj(it)) { add(`${p}.items[${k}].x`, it.x); add(`${p}.items[${k}].why`, it.why); } }); add(`${p}.note`, b.note); break;
      case "check": add(`${p}.title`, b.title); (b.items || []).forEach((q, k) => { if (isObj(q)) { add(`${p}.items[${k}].ask`, q.ask); opts(q.opts, `${p}.items[${k}]`); } }); break;
      case "try": add(`${p}.title`, b.title); add(`${p}.x`, b.x); (b.fields || []).forEach((f, k) => { if (isObj(f)) { add(`${p}.fields[${k}].label`, f.label); (f.opts || []).forEach((o, j) => add(`${p}.fields[${k}].opts[${j}]`, o)); } }); add(`${p}.done`, b.done); break;
      case "shelf": add(`${p}.prompt`, b.prompt); break;
      default: break;
    }
  });
  (Array.isArray(L.takeaway) ? L.takeaway : []).forEach((t, i) => add(`takeaway[${i}]`, t, false));
  if (isObj(L.ask)) { add("ask.evelyn", L.ask.evelyn, false); add("ask.clinician", L.ask.clinician, false); }
  (Array.isArray(L.approve) ? L.approve : []).forEach((t, i) => add(`approve[${i}]`, t, false, "approve"));
  return out;
}

export const proseWords = (L) => fields(L).filter((f) => f.count).reduce((n, f) => n + countWords(f.text), 0);
export const blockSequence = (L) => (Array.isArray(L?.body) ? L.body : []).map((b) => b?.type).join(" ");

// only <em>, <strong>, <a href="…"> are allowed in a text field
const TAG = /<[^>]*>/g;
const okTag = (t) => /^<\/?(em|strong)>$/.test(t) || /^<a href="[^"<>]*">$/.test(t) || t === "</a>";
function tagProblems(text) {
  const bad = [];
  const tags = text.match(TAG) || [];
  for (const t of tags) if (!okTag(t)) bad.push(`tag ${t} is not allowed (only <em>, <strong>, <a href="…">)`);
  if (/<(?![^<>]*>)/.test(text)) bad.push("a stray “<” (write it in words)");
  const depth = { em: 0, strong: 0, a: 0 };
  for (const t of tags) { const m = /^<(\/?)(em|strong|a)\b/.exec(t); if (!m) continue; depth[m[2]] += m[1] ? -1 : 1; if (depth[m[2]] < 0 || depth[m[2]] > 1) { bad.push(`<${m[2]}> is not closed properly`); break; } }
  if (!bad.length && (depth.em || depth.strong || depth.a)) bad.push("an inline tag is left open");
  if (/&(?:[a-z]+|#\d+);/i.test(text)) bad.push("an HTML entity (write the character itself)");
  return bad;
}

function bannedProblems(text) {
  const t = plain(text), bad = [];
  // “normal” for skin or a reaction; talking ABOUT the word (in quotation marks) is allowed
  for (const m of t.matchAll(/\bnormal\b/gi)) {
    const before = t[m.index - 1] || "", after = t[m.index + m[0].length] || "";
    if (!(/["“'‘]/.test(before) && /["”'’]/.test(after))) { bad.push("“normal” (never for skin or a reaction; say what you see instead)"); break; }
  }
  for (const [re, name] of BANNED) {
    for (const m of t.matchAll(new RegExp(re.source, "gi"))) {
      const before = t[m.index - 1] || "", after = t[m.index + m[0].length] || "";
      if (!(/["“'‘]/.test(before) && /["”'’]/.test(after))) { bad.push(`${name} is banned`); break; }
    }
  }
  if (/—/.test(t)) bad.push("an em dash (use a comma, a colon or a full stop)");
  if (/(?:^|[^0-9])–|–(?:[^0-9]|$)/.test(t)) bad.push("an en dash used as punctuation");
  if (/\s--?\s/.test(t)) bad.push("a spaced hyphen used as a dash");
  if (/!/.test(t)) bad.push("an exclamation mark");
  for (const b of OTHER_BRANDS) if (new RegExp(`(^|[^A-Za-z])${esc(b)}(?![A-Za-z])`).test(t)) bad.push(`“${b}”: a brand or store that is not on Evelyn's shelf`);
  return bad;
}

function priceProblems(text, inFiction) {
  const t = plain(text), errs = [], warns = [];
  for (const m of t.matchAll(/\$\s?\d+(?:,\d{3})*(?:\.\d+)?/g)) {
    const near = t.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90);
    const hers = [...SHELF_BRANDS, ...SERVICE_WORDS].find((w) => new RegExp(`\\b${esc(w)}\\b`, "i").test(near));
    if (hers && !inFiction) errs.push(`${m[0]} beside “${hers}”: never the price of one of Evelyn's products or services`);
    else if (!inFiction) warns.push(`${m[0]}: a price outside a block labelled as fictional. Say it is made up, or cut it`);
  }
  return { errs, warns };
}

const linkTargets = (text) => [...text.matchAll(/<a href="([^"]*)">/g)].map((m) => m[1]);

/** Check one lesson. ctx: { id, prev, order, known } (the id its file name says, the lesson before it in course order,
 *  the 40 ids, and which ids have a file). Returns { errors, warnings }: arrays of { path, msg }. */
export function checkLesson(L, ctx = {}) {
  const errors = [], warnings = [];
  const E = (p, msg) => errors.push({ path: p, msg });
  const W = (p, msg) => warnings.push({ path: p, msg });
  if (!isObj(L)) { E("(file)", "the file must `export default { … }`"); return { errors, warnings }; }
  const isFixture = String(ctx.id || L.id || "").startsWith("_");

  for (const k of Object.keys(L)) if (!TOP_FIELDS.includes(k)) W(k, "not a field in the lesson contract (it is ignored)");

  // id
  if (!full(L.id)) E("id", "missing");
  else {
    if (ctx.id && L.id !== ctx.id) E("id", `is "${L.id}" but the file is ${ctx.id}.mjs`);
    if (!isFixture && ctx.order && !ctx.order.includes(L.id)) E("id", `"${L.id}" is not one of the course's lesson ids`);
  }

  // title
  if (!full(L.title)) E("title", "missing");
  else {
    const n = L.title.length;
    if (n < 12 || n > 64) E("title", `${n} characters (12 to 64)`);
    if (/:/.test(L.title) && !/^.{2,40}?:\s+\S/.test(L.title)) E("title", "a colon is only for “Hook: plain line”");
    if ((L.title.match(/:/g) || []).length > 1) E("title", "more than one colon");
    const ws = L.title.replace(/^[^:]*:\s*/, "").split(/\s+/).slice(1).filter((w) => /^[A-Za-z]/.test(w) && w.length > 3);
    if (ws.length >= 3 && ws.filter((w) => /^[A-Z]/.test(w)).length / ws.length > 0.6) W("title", "looks like Title Case; the contract asks for sentence case");
    if (/[.]$/.test(L.title)) W("title", "ends in a full stop");
  }

  if (!FORMATS.includes(L.format)) E("format", `must be one of ${FORMATS.join(", ")}`);

  const words = proseWords(L);
  if (!Number.isInteger(L.minutes)) E("minutes", "must be a whole number");
  else {
    if (L.minutes < 4 || L.minutes > 14) E("minutes", `${L.minutes} (4 to 14)`);
    const read = words / 200;
    if (L.minutes < Math.floor(read)) W("minutes", `${L.minutes} min is less than the reading alone (${words} words is about ${Math.ceil(read)} min at 200 a minute)`);
    else if (L.minutes > Math.ceil(read) + 8) W("minutes", `${L.minutes} min for ${words} words: check that the doing really takes ${L.minutes - Math.ceil(read)} min`);
  }

  // skill: one sentence that starts with a verb
  if (!full(L.skill)) E("skill", "missing");
  else {
    const first = L.skill.trim().split(/\s+/)[0].replace(/[^A-Za-z']/g, "");
    if (/^(the|a|an|you|your|how|why|what|when|this|that|to|i|it|be|being|able|after|understanding|knowing|learning|skin|students?)$/i.test(first)) E("skill", `starts with “${first}”: one sentence that starts with a verb (what the student can DO)`);
    if (/^[a-z]/.test(L.skill.trim())) W("skill", "starts in lower case");
    if (sentences(L.skill).length > 1) E("skill", "more than one sentence");
    if (!/[.]$/.test(L.skill.trim())) W("skill", "does not end in a full stop");
    if (countWords(L.skill) > 32) W("skill", `${countWords(L.skill)} words: one thing, said shortly`);
  }

  if (!full(L.dek)) E("dek", "missing");
  else { const n = countWords(L.dek); if (n < 12 || n > 40) E("dek", `${n} words (12 to 40)`); }
  if (!full(L.lede)) E("lede", "missing");
  else { const n = countWords(L.lede); if (n < 40 || n > 100) E("lede", `${n} words (40 to 100)`); }

  // body
  const ids = new Set();
  let figureCount = 0;
  if (!Array.isArray(L.body) || !L.body.length) E("body", "missing or empty");
  else L.body.forEach((b, i) => {
    const p = `body[${i}]<${b?.type}>`;
    if (!isObj(b)) return E(`body[${i}]`, "not a block");
    if (!BLOCKS.includes(b.type)) return E(`body[${i}].type`, `“${b.type}” is not a block (${BLOCKS.join(", ")})`);
    const need = (k, what = "missing") => { if (!full(b[k])) E(`${p}.${k}`, what); };
    const list = (k, min, what) => { if (!Array.isArray(b[k]) || b[k].length < min) { E(`${p}.${k}`, what || `needs at least ${min}`); return []; } return b[k]; };
    const checkOpts = (arr, base, { fb = true, min = 2 } = {}) => {
      if (!Array.isArray(arr) || arr.length < min) return E(`${base}.opts`, `needs at least ${min} options`);
      arr.forEach((o, k) => { if (!isObj(o) || !full(o.x)) E(`${base}.opts[${k}].x`, "missing"); if (fb && (!isObj(o) || !full(o.fb))) E(`${base}.opts[${k}].fb`, "every option needs feedback that takes the choice seriously"); });
    };
    if (ID_BLOCKS.includes(b.type)) {
      if (!full(b.id)) E(`${p}.id`, "missing (saved answers are kept under this id, so it must be stable)");
      else { if (!/^[a-z0-9][a-z0-9-]*$/.test(b.id)) E(`${p}.id`, `“${b.id}”: lower case letters, digits and hyphens only`); if (ids.has(b.id)) E(`${p}.id`, `“${b.id}” is used twice in this lesson`); ids.add(b.id); }
    }
    switch (b.type) {
      case "p": case "h": need("x"); if (b.type === "h" && full(b.x) && b.x.length > 70) W(`${p}.x`, "a long section head"); break;
      case "quote": {
        need("x"); need("src", "missing: the knowledge/ file the words are in");
        if (full(b.src)) {
          const f = path.join(ROOT, b.src);
          if (!/^knowledge\//.test(b.src)) E(`${p}.src`, "must be a file under knowledge/");
          else if (!fs.existsSync(f)) E(`${p}.src`, `${b.src} does not exist`);
          else if (full(b.x) && !norm(fs.readFileSync(f, "utf8")).includes(norm(b.x))) E(`${p}.x`, `not found word for word in ${b.src}: a quote is verbatim or it is not a quote`);
        }
        break;
      }
      case "fig": {
        figureCount++;
        need("name"); need("cap"); need("alt", "missing: real alt text");
        if (full(b.name)) {
          if (!FIGURES.includes(b.name)) E(`${p}.name`, `“${b.name}” is not an available figure (${FIGURES.join(", ")}). Use steps, table or ref, and note the wish in “changed”`);
          else if (!fs.existsSync(path.join(FIGURE_DIR, `${b.name}.svg`))) W(`${p}.name`, `docs/skin-school/figures/${b.name}.svg is not drawn yet: the page shows “figure to come”`);
        }
        break;
      }
      case "photo": {
        need("src"); need("alt", "missing: real alt text");
        if (full(b.src)) { if (!/^img\/(about|press)\//.test(b.src)) E(`${p}.src`, "only Evelyn's own photographs in img/about/ or img/press/"); else if (!fs.existsSync(path.join(ROOT, b.src))) E(`${p}.src`, `${b.src} does not exist`); }
        break;
      }
      case "steps": list("items", 2).forEach((s, k) => { if (!isObj(s) || !full(s.x)) E(`${p}.items[${k}].x`, "missing"); else if (!full(s.h)) W(`${p}.items[${k}].h`, "no heading for this step"); }); break;
      case "table": {
        const head = list("head", 2, "needs at least 2 columns");
        if (head.length > 4) W(`${p}.head`, `${head.length} columns: a phone shows this in a scrolling frame`);
        // a row is a list of cells, or { note: "…" }: a ruled line across the table with a small label
        list("rows", 1).forEach((r, k) => {
          if (isObj(r)) { if (!full(r.note)) E(`${p}.rows[${k}].note`, "a row that is not a list of cells is { note: \"…\" }"); return; }
          if (!Array.isArray(r) || r.length !== head.length) E(`${p}.rows[${k}]`, `needs ${head.length} cells, like the head`); else r.forEach((c, j) => { if (!isStr(c)) E(`${p}.rows[${k}][${j}]`, "must be text"); });
        });
        if (Array.isArray(b.rows) && !b.rows.some((r) => Array.isArray(r))) E(`${p}.rows`, "only note rows: a table needs at least one row of cells");
        break;
      }
      case "callout":
        if (!CALLOUTS.includes(b.kind)) E(`${p}.kind`, `must be one of ${CALLOUTS.join(", ")}`);
        need("h");
        if (!full(b.x) && !(Array.isArray(b.items) && b.items.length)) E(`${p}.x`, "needs x or items");
        if (Array.isArray(b.items)) b.items.forEach((c, k) => { if (!full(c)) E(`${p}.items[${k}]`, "empty"); });
        break;
      case "ref": need("title"); list("rows", 1).forEach((r, k) => { if (!isObj(r) || !full(r.k)) E(`${p}.rows[${k}].k`, "missing"); if (!isObj(r) || !full(r.v)) E(`${p}.rows[${k}].v`, "missing"); }); break;
      case "mistake": need("what"); need("why"); need("fix"); break;
      case "label": {
        need("title");
        if (!["inci", "drugfacts"].includes(b.kind)) E(`${p}.kind`, "must be inci or drugfacts");
        if (!full(b.fiction) && !full(b.verified)) E(`${p}.fiction`, "missing: the visible “written for this exercise” line (or verified: \"<source>\" for a real label)");
        const lines = list("lines", 2);
        lines.forEach((l, k) => { if (!isObj(l) || !full(l.x)) E(`${p}.lines[${k}].x`, "missing"); });
        if (lines.length && !lines.some((l) => isObj(l) && full(l.note))) W(`${p}.lines`, "no line has a note, so nothing is tappable");
        // mark: one ingredient whose line is set in the accent (and counted, when two labels sit side by side)
        if (b.mark !== undefined) {
          if (!full(b.mark)) E(`${p}.mark`, "must be the name of one ingredient in the list");
          else if (lines.filter((l) => isObj(l) && isStr(l.x) && plain(l.x).toLowerCase().startsWith(b.mark.toLowerCase())).length !== 1) E(`${p}.mark`, `“${b.mark}” must be the first name on exactly one line (give it a line of its own)`);
        }
        if (b.ask !== undefined) { if (!isObj(b.ask) || !full(b.ask.q)) E(`${p}.ask.q`, "missing"); checkOpts(b.ask?.opts, `${p}.ask`); }
        break;
      }
      case "case": {
        need("title"); need("fiction", "missing: say where the reader can see it that this person, shelf or price is made up"); need("scene");
        list("steps", 1).forEach((s, k) => { if (!isObj(s) || !full(s.ask)) E(`${p}.steps[${k}].ask`, "missing"); checkOpts(s?.opts, `${p}.steps[${k}]`); });
        if (!isObj(b.save) || !full(b.save.prompt)) W(`${p}.save.prompt`, "no save prompt: the student leaves the case without a sentence of their own");
        break;
      }
      case "sort": {
        need("title");
        const bins = list("bins", 2), binIds = new Set();
        bins.forEach((n, k) => { if (!isObj(n) || !full(n.id)) return E(`${p}.bins[${k}].id`, "missing"); if (!/^[a-z0-9][a-z0-9-]*$/.test(n.id)) E(`${p}.bins[${k}].id`, "lower case letters, digits and hyphens only"); if (binIds.has(n.id)) E(`${p}.bins[${k}].id`, "used twice"); binIds.add(n.id); if (!full(n.name)) E(`${p}.bins[${k}].name`, "missing"); });
        list("items", 2).forEach((it, k) => {
          if (!isObj(it) || !full(it.x)) return E(`${p}.items[${k}].x`, "missing");
          if (it.art !== undefined && !SORT_ART.includes(it.art)) E(`${p}.items[${k}].art`, `must be one of ${SORT_ART.join(", ")} (the workbook's three line drawings)`);
          if (!Array.isArray(it.ok) || !it.ok.length) E(`${p}.items[${k}].ok`, "needs at least one defensible bin");
          else it.ok.forEach((id) => { if (!binIds.has(id)) E(`${p}.items[${k}].ok`, `“${id}” is not a bin`); });
          if (!isObj(it.fb)) E(`${p}.items[${k}].fb`, "missing: feedback for where it is put, keyed by bin id");
          else { for (const id of Object.keys(it.fb)) { if (!binIds.has(id)) E(`${p}.items[${k}].fb.${id}`, "not a bin"); else if (!full(it.fb[id])) E(`${p}.items[${k}].fb.${id}`, "empty"); }
            const missing = [...binIds].filter((id) => !full(it.fb[id])); if (missing.length) W(`${p}.items[${k}].fb`, `no feedback for ${missing.join(", ")}: the page falls back to a stock line`); }
        });
        break;
      }
      case "order": need("title"); list("items", 3).forEach((it, k) => { if (!isObj(it) || !full(it.x)) E(`${p}.items[${k}].x`, "missing"); if (!isObj(it) || !full(it.why)) E(`${p}.items[${k}].why`, "missing: why this step sits here"); }); need("note", "missing: what can change the order (the product's own directions)"); break;
      case "check": {
        const items = list("items", 1);
        if (items.length === 1 || items.length > 3) W(`${p}.items`, `${items.length} question${items.length === 1 ? "" : "s"}: the contract asks for two or three`);
        items.forEach((q, k) => { if (!isObj(q) || !full(q.ask)) E(`${p}.items[${k}].ask`, "missing"); checkOpts(q?.opts, `${p}.items[${k}]`); });
        break;
      }
      case "try": {
        need("title"); need("done", "missing: the finish line");   // x (a line of instruction) is optional: no filler
        if (b.x !== undefined && !full(b.x)) E(`${p}.x`, "empty (leave it out)");
        const seen = new Set();
        list("fields", 1).forEach((f, k) => {
          if (!isObj(f) || !full(f.id)) return E(`${p}.fields[${k}].id`, "missing");
          if (!/^[a-z0-9][a-z0-9-]*$/.test(f.id)) E(`${p}.fields[${k}].id`, "lower case letters, digits and hyphens only");
          if (seen.has(f.id)) E(`${p}.fields[${k}].id`, "used twice"); seen.add(f.id);
          if (!full(f.label)) E(`${p}.fields[${k}].label`, "missing");
          if (!["text", "area", "choice"].includes(f.kind)) E(`${p}.fields[${k}].kind`, "must be text, area or choice");
          if (f.kind === "choice" && (!Array.isArray(f.opts) || f.opts.length < 2 || !f.opts.every(full))) E(`${p}.fields[${k}].opts`, "a choice needs at least 2 options");
        });
        break;
      }
      case "measure": if (!MEASURES.includes(b.kind)) E(`${p}.kind`, `must be one of ${MEASURES.join(", ")}`); else { const mid = `measure-${b.kind}`; if (ids.has(mid)) E(`${p}.kind`, "the same measure twice in one lesson"); ids.add(mid); } break;
      case "shelf": if (!SHELF_STAGES.includes(b.stage)) E(`${p}.stage`, `must be one of ${SHELF_STAGES.join(", ")}`); else { const sid = `shelf-${b.stage}`; if (ids.has(sid)) E(`${p}.stage`, "the same shelf stage twice in one lesson"); ids.add(sid); } need("prompt"); break;
      case "ask": {
        if (!["evelyn", "clinician"].includes(b.who)) { E(`${p}.who`, "must be evelyn or clinician"); break; }
        if (!isObj(L.ask) || !full(L.ask[b.who])) E(`${p}.who`, `places ask.${b.who}, but the lesson has no ask.${b.who}`);
        const aid = `ask-${b.who}`; if (ids.has(aid)) E(`${p}.who`, `ask.${b.who} is placed twice`); ids.add(aid);
        break;
      }
      default: break;
    }
  });

  // what every lesson must contain
  if (Array.isArray(L.body)) {
    const types = L.body.map((b) => b?.type);
    const saved = L.body.some((b) => isObj(b) && (SAVED_BLOCKS.includes(b.type) || (b.type === "label" && isObj(b.ask))));
    if (!saved) E("body", "no block where the student does something that is saved (case, sort, order, try, a label with a question, or shelf)");
    if (!types.includes("mistake")) E("body", "no mistake block: name one plausible mistake and how to correct it");
    const caseWithFb = L.body.some((b) => isObj(b) && b.type === "case" && Array.isArray(b.steps) && b.steps.length && b.steps.every((s) => Array.isArray(s?.opts) && s.opts.every((o) => full(o?.fb))));
    if (!types.includes("check") && !caseWithFb) E("body", "no check block, and no case with feedback on every option");
    if (ctx.prev && blockSequence(ctx.prev) === blockSequence(L)) E("body", `the same block sequence as the lesson before it (${ctx.prev.id}): vary the format with the question`);
    if (types.filter((t) => t === "h").length > 5) W("body", "more than five section heads: a lesson is not a listicle");
    if (figureCount > 2) W("body", `${figureCount} figures: use one only where a camera could not show it`);
  }

  // prose total
  const [lo, hi] = L.format === "reference" ? [180, 500] : [350, 950];
  if (words < lo || words > hi) E("(prose)", `${words} words of prose (${lo} to ${hi}${L.format === "reference" ? " for a reference" : ""}; option feedback is not counted)`);

  // takeaway
  if (!Array.isArray(L.takeaway) || L.takeaway.length < 2 || L.takeaway.length > 3) E("takeaway", "2 or 3 lines");
  else L.takeaway.forEach((t, i) => { if (!full(t)) E(`takeaway[${i}]`, "empty"); else if (countWords(t) >= 25) E(`takeaway[${i}]`, `${countWords(t)} words (under 25)`); });

  // ask
  if (L.ask !== undefined) {
    if (!isObj(L.ask) || (!full(L.ask.evelyn) && !full(L.ask.clinician))) E("ask", "needs evelyn or clinician (or leave ask out)");
    else for (const k of Object.keys(L.ask)) if (!["evelyn", "clinician"].includes(k)) W(`ask.${k}`, "not a field (evelyn, clinician)");
  }

  // sources and cites
  const srcN = new Set();
  if (!Array.isArray(L.sources)) E("sources", "must be a list (it may be empty)");
  else L.sources.forEach((s, i) => {
    const p = `sources[${i}]`;
    if (!isObj(s)) return E(p, "not a source");
    if (s.n !== i + 1) E(`${p}.n`, `is ${s.n}; sources are numbered 1, 2, 3 in order`);
    srcN.add(s.n);
    if (!full(s.title)) E(`${p}.title`, "missing");
    if (!full(s.publisher)) E(`${p}.publisher`, "missing");
    if (!full(s.url) || !/^https:\/\/[^\s]+$/.test(s.url)) E(`${p}.url`, "must be an https:// address");
  });
  const cited = new Set();

  // every text field: tags, banned words, prices, cites, links
  const fictionBlocks = new Set();
  (Array.isArray(L.body) ? L.body : []).forEach((b, i) => { if (isObj(b) && full(b.fiction)) fictionBlocks.add(`body[${i}]<`); });
  for (const f of fields(L)) {
    if (!f.text.trim()) continue;
    for (const m of tagProblems(f.text)) E(f.path, m);
    for (const m of bannedProblems(f.text)) E(f.path, m);
    const inFiction = [...fictionBlocks].some((pre) => f.path.startsWith(pre)) || isFixture;
    // A price counts as labelled when the field itself says it is made up ("Both jars are invented, and so is the
    // price"). `approve` is the sign-off list, not a page: it repeats lines from fictional blocks word for word, so it
    // gets the hard rule (never one of Evelyn's own prices) and not the labelling warning.
    const saysInvented = /\b(invented|made[- ]up|fictional|illustrative)\b/i.test(f.text) && /\bprices?\b/i.test(f.text);
    const pr = priceProblems(f.text, inFiction); pr.errs.forEach((m) => E(f.path, m)); if (!saysInvented && !f.path.startsWith("approve[")) pr.warns.forEach((m) => W(f.path, m));
    for (const m of f.text.matchAll(/\[(\d+)\]/g)) { const n = +m[1]; cited.add(n); if (!srcN.has(n)) E(f.path, `cites [${n}] but there is no sources[${n}]`); }
    if (f.kind === "alt" && /<|\[\d+\]/.test(f.text)) E(f.path, "alt text is plain words: no tags, no cites");
    if (/\s{2,}/.test(f.text.trim()) && !/\n/.test(f.text)) W(f.path, "a double space");
    for (const href of linkTargets(f.text)) {
      if (/^https:\/\//.test(href) || /^#[\w-]+$/.test(href) || /^mailto:/.test(href)) continue;
      if (/^(?:[a-z]+:|\/\/|\/)/i.test(href)) { E(f.path, `link “${href}”: use an https:// address or a site path with no leading slash (journal/…/, skin-school/lesson/3-2/)`); continue; }
      const m = /^skin-school\/(?:(lesson)\/([^/]+)\/|(course|shelf|routine|finish)\/|)(?:#[\w-]+)?$/.exec(href);
      if (/^skin-school\//.test(href)) { if (!m) E(f.path, `link “${href}” is not a Skin School address`); else if (m[1] && ctx.order && !ctx.order.includes(m[2])) E(f.path, `link “${href}”: there is no lesson ${m[2]}`); continue; }
      const file = path.join(ROOT, href.replace(/[#?].*$/, ""));
      if (!fs.existsSync(file)) W(f.path, `link “${href}” does not lead to a file in the site`);
    }
  }
  if (Array.isArray(L.sources)) L.sources.forEach((s, i) => { if (isObj(s) && !cited.has(s.n)) E(`sources[${i}]`, `source ${s.n} is never cited with [${s.n}]`); });

  // claims
  const all = norm(fields(L).map((f) => f.text).join(" \n ").replace(/\[\d+\]/g, ""));
  if (!Array.isArray(L.claims)) E("claims", "missing: every consequential statement has a row");
  else {
    if (!L.claims.length) W("claims", "empty: does this lesson really make no consequential statement?");
    const seen = new Set();
    L.claims.forEach((c, i) => {
      const p = `claims[${i}]`;
      if (!isObj(c)) return E(p, "not a claim");
      if (!full(c.id) || !new RegExp(`^${esc(String(L.id))}\\.c\\d+$`).test(c.id)) E(`${p}.id`, `must look like "${L.id}.c1"`);
      else { if (seen.has(c.id)) E(`${p}.id`, "used twice"); seen.add(c.id); }
      if (!full(c.text)) E(`${p}.text`, "missing: the sentence as the student reads it");
      else if (!all.includes(norm(c.text.replace(/\[\d+\]/g, "")))) W(`${p}.text`, "not found word for word in the lesson: the record and the page have drifted apart");
      if (c.was !== undefined && !isStr(c.was)) E(`${p}.was`, "must be text");
      if (!CLAIM_KINDS.includes(c.kind)) E(`${p}.kind`, `must be one of ${CLAIM_KINDS.join(", ")}`);
      if (!full(c.source)) E(`${p}.source`, "missing: the exact file or address");
      else if (/^https?:\/\//.test(c.source)) { if (!/^https:\/\/\S+$/.test(c.source)) E(`${p}.source`, "must be an https:// address"); if (c.kind === "evelyn") E(`${p}.source`, "an “evelyn” claim cites the knowledge file she said it in"); }
      else { if (!fs.existsSync(path.join(ROOT, c.source))) E(`${p}.source`, `${c.source} does not exist in the repo`); else if (c.kind === "evelyn" && !/^(knowledge\/|scripts\/journal-articles\.mjs$)/.test(c.source)) W(`${p}.source`, "an “evelyn” claim normally cites a file under knowledge/"); }
      if (!full(c.checked) || !/^\d{4}-\d{2}-\d{2}$/.test(c.checked) || Number.isNaN(Date.parse(c.checked))) E(`${p}.checked`, "the date it was checked, as YYYY-MM-DD");
      if (!full(c.scope)) E(`${p}.scope`, "missing: who or what it applies to");
      if (!full(c.uncertainty)) E(`${p}.uncertainty`, "missing: what is not known or varies");
      if (!CLAIM_STATUS.includes(c.status)) E(`${p}.status`, `must be one of ${CLAIM_STATUS.join(", ")} (nothing is ever marked approved)`);
      if (c.kind === "script" && c.status !== "pending-evelyn") E(`${p}.status`, "a script written for Evelyn is pending-evelyn until she approves it");
      for (const k of Object.keys(c)) if (!["id", "text", "was", "kind", "source", "checked", "scope", "uncertainty", "status"].includes(k)) W(`${p}.${k}`, "not a field of a claim");
    });
  }

  // approve
  if (!Array.isArray(L.approve)) E("approve", "must be a list (it may be empty)");
  else L.approve.forEach((t, i) => { if (!full(t)) E(`approve[${i}]`, "empty"); });

  // shoot
  if (!Array.isArray(L.shoot)) E("shoot", "must be a list (it may be empty)");
  else L.shoot.forEach((s, i) => {
    const p = `shoot[${i}]`;
    if (!isObj(s)) return E(p, "not a shot");
    if (!SHOOT_SETUPS.includes(s.setup)) E(`${p}.setup`, `must be one of ${SHOOT_SETUPS.join(", ")}`);
    if (!full(s.shot)) E(`${p}.shot`, "missing: framing, light, hand position and what must stay visible");
    if (!full(s.length) || !/^\d{1,2}:[0-5]\d$/.test(s.length)) E(`${p}.length`, "like \"0:45\"");
    if (!full(s.teaches)) E(`${p}.teaches`, "missing: the exact point");
    if (!(full(s.needs) || (Array.isArray(s.needs) && s.needs.every(full)))) E(`${p}.needs`, "missing: props or consents (text or a list)");
    const t = [s.shot, s.teaches].filter(isStr).join(" ");
    if (/\b(was|were|has been|have been|already)\s+(filmed|shot|recorded)\b/i.test(t)) E(p, "reads as if it was filmed: there is no footage, every row is a proposal");
    if (/\bEvelyn (says|said|tells|explains)\b/.test(t) && !/propos|script|draft/i.test(t)) W(p, "reads as if Evelyn said it: lines for her are scripts, and belong in approve");
  });

  // changed
  if (!full(L.changed)) E("changed", "missing: what changed from the old lesson and why");
  else { const n = sentences(L.changed).length; if (n > 3) W("changed", `${n} sentences (1 to 3)`); }

  return { errors, warnings };
}

/** Compare course.mjs with the original curriculum: same ids, same order, same grouping. */
export function checkCourse(course, original) {
  const errors = [], warnings = [];
  const E = (p, msg) => errors.push({ path: p, msg });
  if (!isObj(course) || !Array.isArray(course.levels)) { E("course.levels", "missing"); return { errors, warnings }; }
  const mine = course.levels.map((l) => `${l.id}:${(l.modules || []).map((m) => (m.lessons || []).join(",")).join("|")}`).join(";");
  if (original) {
    const theirs = original.levels.map((l) => `${l.id}:${l.modules.map((m) => m.lessons.map((x) => x.id).join(",")).join("|")}`).join(";");
    if (mine !== theirs) E("course.levels", "levels, modules, lesson ids or their order differ from docs/school/curriculum.js: ids and order may not change");
  }
  let n = 0;
  for (const l of course.levels) for (const m of l.modules || []) { n++; if (m.n !== n) E(`course module ${m.name}`, `n is ${m.n}, expected ${n}`); }
  const order = course.levels.flatMap((l) => l.modules.flatMap((m) => m.lessons));
  for (const id of course.free || []) if (!order.includes(id)) E("course.free", `${id} is not a lesson`);
  for (const id of order) { const t = course.titles?.[id]; if (!full(t)) E(`course.titles["${id}"]`, "missing working title"); else for (const m of bannedProblems(t)) E(`course.titles["${id}"]`, m); }
  const walk = (v, p) => { if (isStr(v)) { for (const m of bannedProblems(v)) E(p, m); } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`)); else if (isObj(v)) for (const k of Object.keys(v)) walk(v[k], `${p}.${k}`); };
  walk(course.copy, "course.copy"); walk(course.levels, "course.levels");
  if (course.offer?.status !== "proposal") E("course.offer.status", "the offer is a proposal until the owner confirms it");
  if (course.friday?.status !== "proposal") E("course.friday.status", "the Friday class is a proposal until the owner confirms it");
  // The offer the entry page prints (docs/skin-school/review/OFFER.md). While it is a proposal nothing may read as settled.
  const O = course.offer, Fr = course.friday;
  if (isObj(O)) {
    if (O.confirmed !== false) E("course.offer.confirmed", "must be false while the offer is a proposal");
    if (isObj(O.standard) && O.standard.printed !== false) E("course.offer.standard.printed", "the later test price is internal: it is never printed on a student page");
    const S = O.student;
    if (!isObj(S) || !Array.isArray(S.rows) || !S.rows.length) E("course.offer.student.rows", "missing: the entry page prints the offer from these rows");
    else {
      walk(S, "course.offer.student");
      const approve = new Set((course.copy?.approve || []).map((x) => String(x)));
      const said = (x) => String(x).replace("{consult}", O.privateHelp?.name || "");
      const first = (x) => /\b(I|me|my)\b/.test(String(x));
      S.rows.forEach((r, i) => {
        if (!full(r.id) || !full(r.k) || !full(r.x)) E(`course.offer.student.rows[${i}]`, "needs id, k and x");
        else if (first(r.x) && !approve.has(said(r.x))) E(`course.offer.student.rows[${i}].x`, "a first-person line for Evelyn that is not listed, word for word, in copy.approve");
        if (/\$\s?\d/.test(String(r.x || ""))) E(`course.offer.student.rows[${i}].x`, "a price in the text: the course's own price is printed from offer.pilot.price, and no other price is quoted");
      });
      if (full(S.intro) && first(S.intro) && !approve.has(said(S.intro))) E("course.offer.student.intro", "a first-person line for Evelyn that is not listed, word for word, in copy.approve");
      if (S.rows.some((r) => String(r.x || "").includes("{consult}")) && !(isObj(O.privateHelp) && full(O.privateHelp.name) && isStr(O.privateHelp.listing))) E("course.offer.privateHelp", "a row links the consultation: name and listing are needed");
    }
  }
  if (isObj(Fr)) {
    if (Fr.confirmed !== false) E("course.friday.confirmed", "must be false while the class is a proposal");
    if (Fr.date != null) E("course.friday.date", "no date is shown or stored until the class is confirmed");
    if (isObj(O?.pilot) && Fr.capacity != null && Fr.capacity !== O.pilot.seats) E("course.friday.capacity", `the class cap (${Fr.capacity}) and the group size (${O.pilot.seats}) are one number`);
    if (Array.isArray(Fr.agenda) && Fr.minutes && Fr.agenda.reduce((n, a) => n + (a.minutes || 0), 0) !== Fr.minutes) E("course.friday.agenda", `the agenda does not add up to ${Fr.minutes} minutes`);
  }
  const cq = course.copy?.finish?.questionHelp;
  if (full(cq) && !(course.copy.approve || []).includes(String(cq).replace("{consult}", O?.privateHelp?.name || ""))) E("course.copy.finish.questionHelp", "a first-person line for Evelyn that is not listed, word for word, in copy.approve");
  const cr = course.carry?.routine;
  if (cr != null && !(isObj(cr) && order.includes(cr.lesson) && ["block", "am", "pm", "question"].every((k) => full(cr[k])))) E("course.carry.routine", "needs lesson (a lesson id), block, am, pm and question");
  if (isObj(course.finish?.scenario)) walk(course.finish.scenario, "course.finish.scenario");
  return { errors, warnings };
}

export function loadOriginal() {
  try { const w = {}; new Function("window", fs.readFileSync(path.join(ROOT, "docs", "school", "curriculum.js"), "utf8"))(w); return w.SCHOOL; }
  catch (e) { return null; }
}
export async function loadCourse() { return (await import(pathToFileURL(path.join(SRC, "course.mjs")).href)).default; }
export const lessonOrder = (course) => course.levels.flatMap((l) => l.modules.flatMap((m) => m.lessons));

/** Load every lesson file. Returns { lessons: { id: object }, broken: { id: message } }. */
export async function loadLessons({ dev = false } = {}) {
  const lessons = {}, broken = {};
  if (!fs.existsSync(LESSON_DIR)) return { lessons, broken };
  for (const f of fs.readdirSync(LESSON_DIR).filter((x) => x.endsWith(".mjs")).sort()) {
    const id = f.replace(/\.mjs$/, "");
    if (id.startsWith("_") && !dev) continue;
    try { const m = await import(pathToFileURL(path.join(LESSON_DIR, f)).href + `?t=${fs.statSync(path.join(LESSON_DIR, f)).mtimeMs}`); lessons[id] = m.default; }
    catch (e) { broken[id] = `could not be loaded: ${e.message.split("\n")[0]}`; }
  }
  return { lessons, broken };
}

/** Check the course file and every lesson (or only `ids`). Returns { ok, course, results, order }. */
export async function checkAll({ ids = null, dev = false } = {}) {
  const course = await loadCourse();
  const order = lessonOrder(course);
  const courseResult = checkCourse(course, loadOriginal());
  const { lessons, broken } = await loadLessons({ dev });
  const results = {};
  const wanted = (id) => !ids || !ids.length || ids.includes(id);
  for (const [id, msg] of Object.entries(broken)) if (wanted(id)) results[id] = { errors: [{ path: "(file)", msg }], warnings: [] };
  for (const [id, L] of Object.entries(lessons)) {
    if (!wanted(id)) continue;
    const at = order.indexOf(id);
    if (at < 0 && !id.startsWith("_")) { results[id] = { errors: [{ path: "(file)", msg: `${id}.mjs is not one of the course's lesson ids` }], warnings: [] }; continue; }
    const prev = at > 0 ? lessons[order[at - 1]] : null;
    results[id] = checkLesson(L, { id, prev: isObj(prev) ? prev : null, order });
  }
  if (ids && ids.length) for (const id of ids) if (!results[id]) results[id] = { errors: [{ path: "(file)", msg: `docs/skin-school/lessons/${id}.mjs does not exist${id.startsWith("_") ? " (or run with --dev)" : ""}` }], warnings: [] };
  const ok = !courseResult.errors.length && Object.values(results).every((r) => !r.errors.length);
  return { ok, course: courseResult, results, order, lessons, courseData: course };
}

export function report({ course, results, order }, log = console.log) {
  const sortKey = (id) => { const i = order.indexOf(id); return i < 0 ? 999 : i; };
  let e = course.errors.length, w = course.warnings.length;
  if (course.errors.length || course.warnings.length) {
    log("course.mjs");
    course.errors.forEach((x) => log(`  ERROR    ${x.path}: ${x.msg}`));
    course.warnings.forEach((x) => log(`  warning  ${x.path}: ${x.msg}`));
  }
  for (const id of Object.keys(results).sort((a, b) => sortKey(a) - sortKey(b) || a.localeCompare(b))) {
    const r = results[id];
    e += r.errors.length; w += r.warnings.length;
    log(`${id}  ${r.errors.length ? `${r.errors.length} error${r.errors.length === 1 ? "" : "s"}` : "ok"}${r.warnings.length ? `, ${r.warnings.length} warning${r.warnings.length === 1 ? "" : "s"}` : ""}`);
    r.errors.forEach((x) => log(`  ERROR    ${x.path}: ${x.msg}`));
    r.warnings.forEach((x) => log(`  warning  ${x.path}: ${x.msg}`));
  }
  const n = Object.keys(results).length;
  log(`${n} lesson file${n === 1 ? "" : "s"} checked: ${e} error${e === 1 ? "" : "s"}, ${w} warning${w === 1 ? "" : "s"}.`);
  return { errors: e, warnings: w };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const dev = args.includes("--dev");
  const ids = args.filter((a) => !a.startsWith("--"));
  const res = await checkAll({ ids, dev: dev || ids.some((i) => i.startsWith("_")) });
  const { errors } = report(res);
  process.exit(errors ? 1 : 0);
}
