// Spot Me: builds the shipped gym directory (js/gyms-data.js and its server copy) from scripts/gyms/registry.json.
//
//   node scripts/gyms/build.mjs                       every release: read registry.json, write the data files
//   node scripts/gyms/build.mjs --seed <master.json>  first time: make registry.json; later: add a new source file's rows
//   node scripts/gyms/build.mjs --check               write nothing; fail if the data files are not what the registry makes
//
// The registry is the source of truth. Ids (g + 4 of 0-9a-z) are given once and never reused or removed: a row that must
// leave gets `retired` (its last label), a shut gym `closed` ("YYYY-MM"). `at` (the part of the label that tells branches
// apart) is filled by the ladder the first time a row ships, then frozen. shipped.json keeps every id and label ever
// shipped. Until a release build exists (planned: a --release flag that alone writes shipped.json), every build
// rewrites shipped.json, so a data fix before the first deploy may also drop that row's entry from shipped.json: nothing
// was really shipped yet. After the first deploy, never hand-edit shipped.json.
// Plain Node, no dependency. See docs: GYMS_CONNECT_SPEC section 2, and LICENSES.md beside this file.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fold, gymLabel, GYM_ID, miles } from "../../js/gyms.js";
import { contactIn } from "../../js/levels.js";

const HERE = fileURLToPath(new URL(".", import.meta.url));
export const PATHS = {
  registry: HERE + "registry.json",
  shipped: HERE + "shipped.json",
  data: HERE + "../../js/gyms-data.js",
  copy: HERE + "../../server/functions/_shared/gyms-data.js",
};
export const BUDGET = { raw: 130 * 1024, gzip: 42 * 1024 };
export const LICENCES = ["CDLA-Permissive-2.0", "facts"];
const OVERTURE = "Overture Maps places 2026-11-18";

/* Brand defaults for the first seed (then they live in the registry). nicks: other names people type; loose: nicknames
   too common to mean the brand on their own ("24"); open: affiliates are independent gyms (none of the rows today). */
const BRANDS = {
  "24hour": { nicks: ["24hr", "24 hour", "24"], loose: ["24"] }, lafitness: { nicks: ["la fit"] }, eos: { nicks: ["eos"] },
  crunch: { nicks: ["crunch"] }, anytime: { nicks: ["anytime"] }, golds: { nicks: ["golds"] }, lifetime: { nicks: ["lifetime", "life time fitness"] },
  inshape: { nicks: ["inshape", "in shape"] }, chuze: { nicks: ["chuze"] }, johnreed: { nicks: ["john reed"] }, selfmade: { nicks: ["self made"] },
  metroflex: { nicks: ["metroflex"] }, ufc: { nicks: ["ufc"] }, planet: { nicks: ["planet fitness"] },
};

const SUFFIX = "st|street|ave|avenue|blvd|boulevard|rd|road|dr|drive|ln|lane|way|pl|place|ct|court|cir|circle|hwy|highway|pkwy|parkway|plaza|plz|ctr|center|mall|sq|ter|trl";
/* "10250 Santa Monica Blvd Ste 3750" → "10250 Santa Monica Blvd"; "2180 Lincoln Avenue, Bldg. 4" → "2180 Lincoln Avenue".
   A direction or a letter that is part of the street's name stays: "43001 10th St W", "3101 E Garvey Ave N" and the
   lettered avenues of Lancaster and Palmdale ("1800 E Avenue J"). A unit written first goes: "5, 17795 Sky Park Cir". */
export function cleanStreet(s) {
  let t = String(s || "").replace(/\s+/g, " ").trim().replace(/^\d+[a-z]?,\s*(?=\d)/i, "");
  t = t.replace(/[\s,]*(?:\b(?:ste|suite|unit|bldg|building|apt|spc|space|fl|floor|rm|room)\b\.?|#)\s*.*$/i, "");
  if (LETTERED_AVENUE.test(t)) return t;
  t = t.replace(new RegExp(`(\\b(?:${SUFFIX})\\.?)\\s+(?![nsew]$)(?:[a-z]|[a-z]?\\d+[a-z]?(?:[/-]\\d+[a-z]?)?)$`, "i"), "$1");
  return t.replace(/[\s,]+$/, "");
}
const LETTERED_AVENUE = /^\d+[a-z]?\s+(?:[nsew]\.?\s+|west\s+|east\s+|north\s+|south\s+)?ave(?:nue)?\s+[a-z](?:-\d+)?$/i;
export const streetName = (s) => String(s || "").replace(/^\d+[a-z]?(?:-\d+)?\s+/i, "");
/* rows go out by city, then brand, then name: neighbours share words, so the file gzips smaller than in id order */
const cmpRow = (a, b) => (a.city + "\u0000" + a.brand + "\u0000" + a.name + "\u0000" + a.id < b.city + "\u0000" + b.brand + "\u0000" + b.name + "\u0000" + b.id ? -1 : 1);
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const id36 = (n) => "g" + n.toString(36).padStart(4, "0");

function stripBrand(name, brand) {
  if (!brand) return name;
  if (fold(name).startsWith(fold(brand) + " ") || fold(name) === fold(brand)) {
    const words = brand.split(/\s+/).length;
    return name.split(/\s+/).slice(words).join(" ").replace(/^[\s\-–—:,]+/, "").trim();
  }
  return name;
}

/** One registry row from a gyms_master.json row. */
function fromMaster(m, id) {
  return {
    id, slug: m.id, oid: m.oid || "", brand: m.brand_id || "", name: stripBrand(m.name, m.brand), full: m.name, short: "",
    street: cleanStreet(m.street), city: m.city, zip: m.zip, lat: r4(m.lat), lng: r4(m.lng), county: m.county, kind: m.kind,
    evidence: m.evidence, source: m.source || (m.oid ? OVERTURE : ""), licence: m.oid ? "CDLA-Permissive-2.0" : "facts",
    checked: "2026-12", note: m.note || "", at: null, ship: true, closed: "", retired: "", aka: [],
  };
}

/** --seed: a new registry from the master file, or the master's new rows added to the registry (matched, never re-numbered). */
export function seed(master, reg = null) {
  const sorted = [...master.filter((m) => m.oid).sort((a, b) => (a.oid < b.oid ? -1 : 1)),
    ...master.filter((m) => !m.oid).sort((a, b) => (a.id < b.id ? -1 : 1))];
  const fresh = !reg;
  if (!reg) {
    const brands = {};
    for (const m of master) if (m.brand_id && !brands[m.brand_id]) brands[m.brand_id] = { name: m.brand, nicks: [], loose: [], open: false, ...(BRANDS[m.brand_id] || {}) };
    reg = { v: 1, built: "2026-12-15", next: 1, brands: Object.fromEntries(Object.entries(brands).sort()), rows: [] };
  }
  let added = 0;
  for (const m of sorted) {
    const hit = !fresh && reg.rows.find((r) => (m.oid && r.oid === m.oid) || r.slug === m.id)
      || reg.rows.find((r) => r.brand && r.brand === m.brand_id && fold(r.street) === fold(cleanStreet(m.street)) && r.zip === m.zip)
      || reg.rows.find((r) => r.brand && r.brand === m.brand_id && miles(r, m) * 1609.344 <= 75);
    if (hit) continue;
    if (m.brand_id && !reg.brands[m.brand_id]) reg.brands[m.brand_id] = { name: m.brand, nicks: [], loose: [], open: false };
    reg.rows.push(fromMaster(m, id36(reg.next++))); added++;
  }
  return { reg, added };
}

const fail = (errors, msg) => errors.push(msg);
const brandName = (reg, r) => (r.brand ? reg.brands[r.brand].name : "");
const display = (reg, r, at) => gymLabel({ brand: r.brand ? reg.brands[r.brand] : null, name: r.short || r.name, city: r.city, at });

/**
 * The whole build, pure: (registry, shipped) → { reg, shipped, text, errors, stats }. Fills `at` for rows shipping for the
 * first time (the ladder), checks every rule, and returns the data file's text. Nothing is written here.
 */
export function build(regIn, shippedIn = {}) {
  const reg = structuredClone(regIn), shipped = structuredClone(shippedIn), errors = [];
  const rows = reg.rows.filter((r) => r.ship && !r.retired);
  const ids = new Set();
  for (const r of reg.rows) {
    if (!GYM_ID.test(r.id)) fail(errors, `${r.id}: bad id`);
    if (ids.has(r.id)) fail(errors, `${r.id}: id used twice`);
    ids.add(r.id);
    if (r.brand && !reg.brands[r.brand]) fail(errors, `${r.id}: unknown brand ${r.brand}`);
  }
  for (const r of rows) {
    if (!r.source) fail(errors, `${r.id}: no source`);
    if (!r.licence) fail(errors, `${r.id}: no licence`);
    else if (!LICENCES.includes(r.licence)) fail(errors, `${r.id}: licence ${r.licence} doesn't allow shipping in an app`);
    if ((r.short || r.name).length > 40) fail(errors, `${r.id}: "${r.name}" is over 40 characters: write a short name`);
    if (!r.name && !r.brand) fail(errors, `${r.id}: no name`);
    if (r.zip && !/^\d{5}$/.test(r.zip)) fail(errors, `${r.id}: zip "${r.zip}"`);   // a few rows have none: never guessed
    if (!(r.lat > 33.2 && r.lat < 34.9 && r.lng > -118.95 && r.lng < -117.4)) fail(errors, `${r.id}: outside LA and Orange counties`);
    if (shipped[r.id] && r.at !== shipped[r.id].at) fail(errors, `${r.id}: at changed after shipping ("${shipped[r.id].at}" → "${r.at}")`);
  }
  for (const id of Object.keys(shipped)) {
    if (!reg.rows.some((r) => r.id === id && ((r.ship && !r.retired) || r.retired))) fail(errors, `${id}: shipped once, now missing (retire it instead)`);
  }

  /* the ladder: "" → street name → number and street, for rows that never shipped; frozen rows keep their `at` */
  const history = new Map();   // folded label → ids that ever shipped with it
  for (const [id, s] of Object.entries(shipped)) for (const l of s.labels) history.set(fold(l), [...(history.get(fold(l)) || []), id]);
  for (const r of reg.rows) if (r.retired) history.set(fold(r.retired), [...(history.get(fold(r.retired)) || []), r.id]);
  const rung = new Map(rows.filter((r) => r.at == null).map((r) => [r, 0]));
  const atFor = (r) => {
    if (!rung.has(r)) return r.at;
    const k = rung.get(r);
    return k === 0 ? "" : k === 1 ? streetName(r.street) : r.street;
  };
  for (let pass = 0; pass < 10; pass++) {
    const groups = new Map();
    for (const r of rows) { const k = fold(display(reg, r, atFor(r))); groups.set(k, [...(groups.get(k) || []), r]); }
    let moved = false;
    for (const [k, rs] of groups) {
      const others = (r) => (history.get(k) || []).some((id) => id !== r.id);
      const clash = rs.length > 1 || rs.some(others);
      if (!clash) continue;
      for (const r of rs) {
        if (!rung.has(r)) continue;
        let k2 = rung.get(r) + 1;
        if (k2 === 2 && streetName(r.street) === r.street) k2 = 3;   // no house number: rung 2 is rung 1
        if (k2 > 2 || !r.street) { fail(errors, `${r.id}: "${display(reg, r, atFor(r))}" isn't unique: write its at (a cross street or mall)`); rung.delete(r); r.at = r.at ?? ""; continue; }
        rung.set(r, k2); moved = true;
      }
      const frozen = rs.filter((r) => !rung.has(r) && r.at != null);
      if (frozen.length > 1 && rs.length === frozen.length) fail(errors, `${frozen.map((r) => r.id).join(", ")}: labels repeat after folding ("${k}")`);
    }
    if (!moved) break;
  }
  for (const [r] of rung) r.at = atFor(r);
  const seen = new Map();
  for (const r of rows) {
    const label = display(reg, r, r.at), k = fold(label);
    if (label.length > 60) fail(errors, `${r.id}: "${label}" is over 60 characters: write a short name or at`);
    const hit = contactIn(label); if (hit) fail(errors, `${r.id}: "${label}" trips the contact rule ("${hit}")`);
    if (seen.has(k)) fail(errors, `${r.id}, ${seen.get(k)}: labels repeat after folding ("${label}")`);
    seen.set(k, r.id);
    if ((history.get(k) || []).some((id) => id !== r.id)) fail(errors, `${r.id}: "${label}" was shipped before for another gym`);
  }

  /* two rows of different brands within 30 m: a re-brand left twice, or two names for one place. A person checks and
     either stops one shipping or lists the other in `apart` (both are real, separate gyms). Two independents may share
     a building (an industrial park of small gyms), so a pair needs at least one chain club. */
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    if (Math.abs(a.lat - b.lat) > 0.0005 || a.brand === b.brand || (!a.brand && !b.brand)) continue;
    if ((a.apart || []).includes(b.id) || (b.apart || []).includes(a.id)) continue;
    const m = miles(a, b) * 1609.344;
    if (m < 30) fail(errors, `${a.id} "${a.full || a.name}" and ${b.id} "${b.full || b.name}" are ${Math.round(m)} m apart: stop one shipping or list the other in apart`);
  }

  /* the shipped shape */
  const brandKeys = Object.keys(reg.brands).filter((k) => rows.some((r) => r.brand === k)).sort();
  const cityNames = [...new Set(rows.map((r) => r.city))].sort();
  const county = new Map(rows.map((r) => [r.city, r.county]));
  const trim = (a) => { while (a.length && (a[a.length - 1] === "" || a[a.length - 1] == null || a[a.length - 1] === 0)) a.pop(); return a; };
  const data = {
    v: reg.v, built: reg.built,
    brands: brandKeys.map((k) => { const b = reg.brands[k]; return trim([k, b.name, (b.nicks || []).join("|"), (b.loose || []).join("|"), b.open ? 1 : 0]); }),
    cities: cityNames.map((c) => [c, county.get(c)]),
    rows: [...rows].sort((a, b) => cmpRow(a, b)).map((r) => [r.id, r.brand ? brandKeys.indexOf(r.brand) : -1, r.short || r.name,
      cityNames.indexOf(r.city), r.street, r.at, r.zip, r.lat, r.lng]),
    closed: Object.fromEntries(rows.filter((r) => r.closed).map((r) => [r.id, r.closed])),
    retired: Object.fromEntries(reg.rows.filter((r) => r.retired).map((r) => [r.id, r.retired])),
    aka: Object.fromEntries(rows.filter((r) => r.aka && r.aka.length).map((r) => [r.id, r.aka])),
    /* rows checked beyond the dataset (a brand's club page or a listing): the picker's short list keeps dataset-only rows
       out unless they are my home gym, near me or busy today (owner decision 2026-12-14) */
    verified: rows.filter((r) => r.evidence !== "dataset").map((r) => r.id).sort(),
    zips: {},
  };
  const byZip = new Map();
  for (const r of rows) if (!r.closed && r.zip) byZip.set(r.zip, [...(byZip.get(r.zip) || []), r]);
  for (const [z, rs] of [...byZip].sort()) data.zips[z] = [Math.round(rs.reduce((s, r) => s + r.lat, 0) / rs.length * 1e3) / 1e3, Math.round(rs.reduce((s, r) => s + r.lng, 0) / rs.length * 1e3) / 1e3];
  const json = JSON.stringify(data).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const text = HEADER + `export default JSON.parse('${json}');\n`;
  const raw = Buffer.byteLength(text), gz = gzipSync(text, { level: 9 }).length;
  if (raw > BUDGET.raw) fail(errors, `js/gyms-data.js is ${raw} bytes (budget ${BUDGET.raw})`);
  if (gz > BUDGET.gzip) fail(errors, `js/gyms-data.js is ${gz} bytes gzipped (budget ${BUDGET.gzip})`);

  for (const r of rows) {
    const label = display(reg, r, r.at);
    const s = shipped[r.id] || (shipped[r.id] = { at: r.at, labels: [] });
    if (!s.labels.includes(label)) s.labels.push(label);
  }
  for (const r of reg.rows) if (r.retired && shipped[r.id] && !shipped[r.id].labels.includes(r.retired)) shipped[r.id].labels.push(r.retired);
  return { reg, shipped, text, errors, stats: { rows: rows.length, held: reg.rows.filter((r) => !r.ship).length, retired: Object.keys(data.retired).length, raw, gz } };
}

const HEADER = `// js/gyms-data.js: generated by scripts/gyms/build.mjs from scripts/gyms/registry.json. Do not edit by hand.
// Places: Overture Maps Foundation, places theme, release 2026-11-18.0 (overturemaps.org), used under the Community
// Data License Agreement - Permissive - Version 2.0 (CDLA-Permissive-2.0, below). Many chain clubs
// were checked against each brand's public club pages, December 2026; rows added by hand hold facts only (name,
// address, position).
// Names say where a session is. Spot Me is not affiliated with, or endorsed by, any gym or brand.
//
// Community Data License Agreement - Permissive - Version 2.0 (https://cdla.dev/permissive-2-0)
// 1.1. A Data Recipient may use, modify, and share the Data made available by Data Provider(s) under this agreement if
// that Data Recipient follows the terms of this agreement. 1.2. This agreement does not impose any restriction on a Data
// Recipient's use, modification, or sharing of any portions of the Data that are in the public domain or that may be
// used, modified, or shared under any other legal exception or limitation. 2.1. A Data Recipient may share Data, with or
// without modifications, so long as the Data Recipient makes available the text of this agreement with the shared Data.
// 3.1. This agreement does not impose any restriction or obligations with respect to the use, modification, or sharing
// of Results. 4.1. All Data Recipients receive the Data subject to the following terms: THE DATA IS PROVIDED ON AN "AS
// IS" BASIS, WITHOUT REPRESENTATIONS, WARRANTIES OR CONDITIONS OF ANY KIND, EITHER EXPRESS OR IMPLIED INCLUDING, WITHOUT
// LIMITATION, ANY WARRANTIES OR CONDITIONS OF TITLE, NON-INFRINGEMENT, MERCHANTABILITY OR FITNESS FOR A PARTICULAR
// PURPOSE. NO DATA PROVIDER SHALL HAVE ANY LIABILITY FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
// CONSEQUENTIAL DAMAGES (INCLUDING WITHOUT LIMITATION LOST PROFITS), HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
// WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE DATA
// OR RESULTS, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES. 5.1. "Data" means the material received by a Data
// Recipient under this agreement. 5.2. "Data Provider" means any person who is the source of Data provided under this
// agreement and in reliance on a Data Recipient's agreement to its terms. 5.3. "Data Recipient" means any person who
// receives Data directly or indirectly from a Data Provider and agrees to the terms of this agreement. 5.4. "Results"
// means any outcome obtained by computational analysis of Data, including for example machine learning models and
// models' insights.
`;

/* the registry is written one row per line, so a change reads as a one-line diff */
export const registryText = (reg) => {
  const { rows, brands, ...head } = reg;
  const top = JSON.stringify(head, null, 1).replace(/\n\}$/, "");
  const bs = Object.keys(brands).map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(brands[k])}`).join(",\n");
  return `${top},\n "brands": {\n${bs}\n },\n "rows": [\n${rows.map((r) => "  " + JSON.stringify(r)).join(",\n")}\n ]\n}\n`;
};
export const shippedText = (s) => `{\n${Object.keys(s).sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(s[id])}`).join(",\n")}\n}\n`;

function main(argv) {
  const at = argv.indexOf("--seed"), check = argv.includes("--check");
  let reg = existsSync(PATHS.registry) ? JSON.parse(readFileSync(PATHS.registry, "utf8")) : null;
  const shipped = existsSync(PATHS.shipped) ? JSON.parse(readFileSync(PATHS.shipped, "utf8")) : {};
  if (at >= 0) {
    const master = JSON.parse(readFileSync(argv[at + 1], "utf8"));
    const s = seed(master, reg); reg = s.reg;
    console.log(`seed: ${s.added} new rows, ${reg.rows.length} in the registry`);
    const long = reg.rows.filter((r) => !r.short && r.name.length > 40);
    if (long.length) console.log(`these need a short name (40 characters at most):\n${long.map((r) => `  ${r.id}  ${r.name}`).join("\n")}`);
    if (!check) writeFileSync(PATHS.registry, registryText(reg));   // saved even when the build below fails, for a person to finish
  }
  if (!reg) { console.error("no registry.json: run with --seed scripts/gyms/gyms_master.json first"); process.exit(1); }
  const out = build(reg, shipped);
  if (out.errors.length) { console.error(`build failed (${out.errors.length}):\n  ` + out.errors.join("\n  ")); process.exit(1); }
  const files = [[PATHS.registry, registryText(out.reg)], [PATHS.shipped, shippedText(out.shipped)], [PATHS.data, out.text], [PATHS.copy, out.text]];
  if (check) {
    const stale = files.filter(([p, t]) => !existsSync(p) || readFileSync(p, "utf8") !== t).map(([p]) => p);
    if (stale.length) { console.error("out of date (run node scripts/gyms/build.mjs):\n  " + stale.join("\n  ")); process.exit(1); }
  } else for (const [p, t] of files) writeFileSync(p, t);
  console.log(`${out.stats.rows} gyms shipped (${out.stats.held} held back, ${out.stats.retired} retired), ${out.stats.raw} bytes, ${out.stats.gz} gzipped`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
