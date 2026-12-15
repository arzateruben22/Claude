/* Spot Me: the gym directory's rules (search, labels, which gym a typed text names, what the server stores).

   Loaded lazily by the browser with js/gyms-data.js, and, as identical copies, by the server
   (server/functions/_shared/gyms.js and gyms-data.js). `npm test` fails if the copies drift.
   Plain ES module, no DOM, no network. The data is passed in (makeIndex), so this file never imports it. */

import { contactIn, plainText, LIMITS } from "./levels.js";

/** Folded text: lower case, accents off, "&" → "and", punctuation → spaces, a leading "the" dropped ("EōS" → "eos").
    Letters of every script are kept ("코리아타운 헬스장" stays itself), so a name in Hangul or Chinese has a key of its own. */
export const fold = (text) => String(text ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/['’`.]/g, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim().replace(/^the /, "")
  .normalize("NFC");

/** Words a typed gym's key ignores, so "The Barbell Annex" and "barbell annex gym" are one gym. */
const FILLER = new Set(["the", "gym", "fitness", "club", "studio"]);
/** The key of typed text (no prefix): its folded words without filler words; the whole folded text when nothing is left. */
export function typedKey(text) {
  const f = fold(text);
  const kept = f.split(" ").filter((w) => w && !FILLER.has(w)).join(" ");
  return [...(kept || f)].slice(0, 69).join("");   // whole characters: never half of an astral letter
}

export const GYM_ID = /^g[0-9a-z]{4}$/;
export const CLOSED = (label) => `${label} is listed as closed. Pick another gym.`;
export const GYM_TEXT = {
  empty: "Add the gym or place.",
  long: `Keep the gym name under ${LIMITS.gym} characters.`,
  digits: "Type the gym's name. A zip finds gyms near it.",
  street: "Leave the street address out. A name and a city is enough.",
  unknownZip: "We don't know that zip. Try a city.",
  sample: "Sample gyms are only in the demo. Pick your gym from the list.",
  ask: "Pick a gym from the list.",
};
/** The demo's made-up gyms (js/demo-seed.js SAMPLE_GYMS, kept equal by scripts/test-gyms.mjs). Their ids (s + 4) fail
    GYM_ID, and their text is refused here, so a demo-era pick on the phone never reaches the live board as typed text. */
export const SAMPLE_LABELS = ["Sample Barbell Club · Demo City", "Sample Fitness · Demo City", "Sample Rec Center · Demo Town"];
const clean = (v) => plainText(v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
/** A number then a street word: "410 N Oak Ave", "12345 Main St". A typed gym is often a garage; its address is a home. */
const STREET = /\b\d+[a-z]?\s+(?:[a-z0-9.'-]+\s+){0,3}(?:st|street|ave|av|avenue|blvd|boulevard|rd|road|dr|drive|ln|lane|way|pl|place|ct|court|cir|circle|hwy|highway|pkwy|parkway|ter|terrace|trl|trail|sq|square|plz|plaza)\b\.?/i;

/** Miles between two { lat, lng } (or [lat, lng]) points. */
export function miles(a, b) {
  const [la1, lo1] = Array.isArray(a) ? a : [a.lat, a.lng];
  const [la2, lo2] = Array.isArray(b) ? b : [b.lat, b.lng];
  const r = Math.PI / 180, dLa = (la2 - la1) * r, dLo = (lo2 - lo1) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLo / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "EoS Fitness · Anaheim", "24 Hour Fitness · Irvine, Jamboree Rd": what a session stores in its 60-character gym text. */
export const gymLabel = (g) => `${g.brand ? g.brand.name : g.name} · ${g.city}${g.at ? ", " + g.at : ""}`;
/** The picker's first line: "Equinox Newport Beach", "Iron Pile", "Koreatown YMCA" (a name that already says its brand). */
export const gymLine = (g) => (!g.brand || ` ${fold(g.name)} `.includes(` ${fold(g.brand.name)} `) ? g.name || g.brand.name
  : `${g.brand.name}${g.name ? " " + g.name : ""}`);

const words = (...parts) => [...new Set(parts.flatMap((p) => fold(p).split(" ")).filter(Boolean))];

/**
 * The searchable directory, built once from js/gyms-data.js:
 * { v, built, brands, cities, all: Map id → gym, open: [gym], retired: { id: label }, zips, exact: Map folded → gym }.
 */
export function makeIndex(data) {
  const brands = data.brands.map(([key, name, nicks = "", loose = "", open = 0]) => ({
    key, name, nicks: nicks ? nicks.split("|") : [], loose: loose ? loose.split("|") : [], open: !!open }));
  const cities = data.cities.map(([name, county]) => ({ name, county }));
  const closed = data.closed || {}, aka = data.aka || {}, verified = new Set(data.verified || []);
  const all = new Map(), open = [];
  for (const [id, b, name, c, street = "", at = "", zip = "", lat, lng] of data.rows) {
    const brand = b >= 0 ? brands[b] : null, city = cities[c].name;
    const g = { id, brand, name, city, county: cities[c].county, street, at, zip, lat, lng, closed: closed[id] || "", aka: aka[id] || [],
      verified: verified.has(id) };   // checked beyond the dataset: may stand in the picker's short list unasked
    g.label = gymLabel(g); g.line = gymLine(g); g.key = fold(g.label);
    g.wordsA = words(name, brand ? brand.name : "", ...(brand ? brand.nicks : []), city, ...g.aka);
    g.wordsB = words(street, zip);
    all.set(id, g);
    if (!g.closed) open.push(g);
  }
  /* Step 1 of checkGymText: folded texts that name exactly one listed gym. Labels win; another text two gyms share names neither. */
  const exact = new Map(), weak = new Map();
  const addWeak = (k, g) => { if (!k) return; const had = weak.get(k); weak.set(k, had && had !== g ? null : g); };
  for (const g of all.values()) {
    exact.set(g.key, g);
    if (g.brand) addWeak(fold(g.line), g);   // brand + branch name ("Equinox Newport Beach")
    addWeak(fold(g.name + " " + g.city), g);
    for (const n of g.aka) { addWeak(fold(n + " " + g.city), g); addWeak(fold(n), g); }
  }
  for (const b of brands) {
    const byCity = new Map();
    for (const g of open) if (g.brand === b) byCity.set(g.city, [...(byCity.get(g.city) || []), g]);
    for (const [city, gs] of byCity) if (gs.length === 1) for (const n of b.nicks) addWeak(fold(n + " " + city), gs[0]);
  }
  for (const [k, g] of weak) if (g && !exact.has(k)) exact.set(k, g);
  return { v: data.v, built: data.built, brands, cities, all, open, retired: data.retired || {}, zips: data.zips || {}, exact };
}

/* one wrong, missing, extra or swapped letter ("anahiem" → "anaheim") */
function nearWord(x, w) {
  for (const L of [w.length - 1, w.length, w.length + 1]) if (L > 0 && editDistance(x.slice(0, L), w) <= 1) return true;
  return false;
}
function editDistance(a, b) {   // optimal string alignment: a swap of two neighbours counts as one
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/**
 * Search the directory. ctx = { origin: {lat,lng} | null, home: id, recent: [ids, newest first] }.
 * Returns { rows: [gym], total, fuzzy, zip, unknownZip, use }:
 * - a typed 5-digit zip that we know lists every open gym by distance from it (heading "Near 90815"); an unknown one says so;
 * - otherwise every typed word must start a word of the name, brand, nicknames, city or earlier names (tier A) or, failing
 *   that, the street or zip (tier B). Home gym, then recents, then tier A, nearest first when there's an origin, then
 *   names that begin with the query, then A to Z. Nothing found and a word of 4+ letters: one-letter slips allowed (fuzzy).
 * - use: whether the picker may offer "Use what I typed" (2+ characters, not all digits, not a listed label).
 */
export function searchGyms(ix, typed, ctx = {}, limit = 20) {
  const q = fold(typed), ws = q.split(" ").filter(Boolean);
  const out = { rows: [], total: 0, fuzzy: false, zip: "", unknownZip: false, use: false };
  if (!ws.length) return out;
  if (/^\d{5}$/.test(q)) {
    out.zip = q;
    const at = ix.zips[q];
    if (!at) { out.unknownZip = true; return out; }
    const hits = ix.open.map((g) => ({ g, mi: miles(at, g) })).sort((a, b) => a.mi - b.mi || cmp(a.g.label, b.g.label));
    out.total = hits.length; out.rows = hits.slice(0, limit).map((h) => h.g);
    return out;
  }
  out.use = clean(typed).length >= 2 && !/^\d+$/.test(q) && !ix.exact.has(q);
  const recent = ctx.recent || [], origin = ctx.origin || null;
  const run = (fuzzy) => {
    const starts = (xs, w) => xs.some((x) => x.startsWith(w) || (fuzzy && w.length >= 4 && nearWord(x, w)));
    const hits = [];
    for (const g of ix.open) {
      let tier = 1;
      for (const w of ws) {
        if (starts(g.wordsA, w)) continue;
        if (starts(g.wordsB, w)) { tier = 2; continue; }
        tier = 0; break;
      }
      if (!tier) continue;
      const r = recent.indexOf(g.id);
      hits.push({ g, tier, pin: g.id === ctx.home ? 0 : r >= 0 ? 1 + r : 9, mi: origin ? miles(origin, g) : 0,
        begins: fold(g.name + " " + g.city).startsWith(q) || fold(g.line).startsWith(q) });
    }
    return hits;
  };
  let hits = run(false);
  if (!hits.length && ws.some((w) => w.length >= 4)) { hits = run(true); out.fuzzy = hits.length > 0; }
  hits.sort((a, b) => a.pin - b.pin || a.tier - b.tier || a.mi - b.mi || b.begins - a.begins || cmp(a.g.label, b.g.label));
  out.total = hits.length; out.rows = hits.slice(0, limit).map((h) => h.g);
  return out;
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The listed gym this folded text names exactly (label, brand + branch name, name + city, a nickname + its only branch there). */
const listedFor = (ix, text) => ix.exact.get(fold(text)) || null;

/**
 * Which gym a typed text names, the same on the phone and the server, in this order:
 * 1. a listed gym (before any other rule: labels can hold a house number), never a demo sample gym's name; 2. 2–60 characters, not all digits;
 * 3. no contact details; 4. no street address; 5. a chain's name never becomes typed text (pick the club);
 * 6. otherwise kept as typed. Returns { ok: true, value: { gym, gym_id, gym_key } } or { ok: false, reason, brand }.
 */
const SAMPLE_TEXT = new Set(SAMPLE_LABELS.flatMap((l) => [fold(l), fold(l.split(" · ")[0])]));
export function checkGymText(text, ix) {
  const t = clean(text);
  const g = listedFor(ix, t);
  if (g) return { ok: true, value: listed(g) };
  if (SAMPLE_TEXT.has(fold(t))) return { ok: false, reason: GYM_TEXT.sample };
  if (t.length < 2) return { ok: false, reason: GYM_TEXT.empty };
  if (t.length > LIMITS.gym) return { ok: false, reason: GYM_TEXT.long };
  if (/^[\d\s-]+$/.test(t)) return { ok: false, reason: GYM_TEXT.digits };
  if (!typedKey(t)) return { ok: false, reason: GYM_TEXT.empty };   // "!!", "💪💪": no letter or digit to tell gyms apart
  const hit = contactIn(t);
  if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off the board: meet at the gym.` };
  if (STREET.test(plainText(t))) return { ok: false, reason: GYM_TEXT.street };
  const f = fold(t);
  for (const b of ix.brands) {
    if (b.open) continue;
    const terms = [b.name, ...b.nicks.filter((n) => !b.loose.includes(n))].map(fold).filter(Boolean);
    const term = terms.filter((x) => f === x || f.startsWith(x + " ")).sort((x, y) => y.length - x.length)[0];
    if (term == null) continue;
    const rest = f.slice(term.length).trim();
    if (!rest) return { ok: false, reason: `Which ${b.name}? Pick yours from the list.`, brand: b.key };
    const city = ix.cities.find((c) => fold(c.name) === rest);
    if (city && ix.open.filter((x) => x.brand === b && x.city === city.name).length > 1) {
      return { ok: false, reason: `There's more than one ${b.name} in ${city.name}. Pick yours from the list.`, brand: b.key };
    }
    return { ok: false, reason: `Pick your ${b.name} from the list.`, brand: b.key };
  }
  return { ok: true, value: { gym: t, gym_id: null, gym_key: "tx:" + typedKey(t) } };
}
const listed = (g) => ({ gym: g.label, gym_id: g.id, gym_key: "id:" + g.id, lat: g.lat, lng: g.lng });

/**
 * What the server stores for a sent { gym_id, gym }. stored = the gym_id already saved on the row being edited (a session's,
 * my home gym's): a closed gym is kept only when it is that one. A listed open id wins over the text; an unknown or
 * malformed id is ignored (the text decides); a gym_key in the request is never read.
 * allow (an ask, GC 2 / D27): the typed keys this ask may carry (the person asked's open board session, their live gym
 * when I may see it). A listed open gym always passes; typed text only when its key is one of these, else GYM_TEXT.ask, so
 * no typed words reach a stranger's card. null (every other caller): typed text is kept by checkGymText's rules.
 * Returns { ok: true, value: { gym, gym_id, gym_key, lat?, lng? } } or { ok: false, reason }.
 */
export function placeFrom(sent, ix, stored = null, allow = null) {
  const s = sent || {};
  const id = typeof s.gym_id === "string" && GYM_ID.test(s.gym_id) ? s.gym_id : "";
  const known = id && (ix.all.get(id) || (ix.retired[id] != null ? { id, label: ix.retired[id], closed: "retired", retired: true } : null));
  const r = known ? { ok: true, value: known.retired ? { gym: known.label, gym_id: id, gym_key: "id:" + id } : listed(known) } : checkGymText(s.gym, ix);
  if (Array.isArray(allow) && r.ok && !r.value.gym_id && !allow.includes(r.value.gym_key)) return { ok: false, reason: GYM_TEXT.ask };
  if (Array.isArray(allow) && !r.ok && !s.gym_id && String(s.gym ?? "").trim()) {
    // typed text the rules refuse (a brand, a street) is still "pick from the list" for an ask
    return { ok: false, reason: GYM_TEXT.ask };
  }
  if (!r.ok || !r.value.gym_id) return r;
  const g = ix.all.get(r.value.gym_id);
  const shut = g ? !!g.closed : true;
  if (shut && r.value.gym_id !== stored) return { ok: false, reason: CLOSED(r.value.gym) };
  return r;
}

/**
 * The key of text already stored (old free-text rows; the cron and the demo store), skipping the input rules:
 * an exact listed match gets its id, anything else (refused text included) its typed key. "" for no text, or text with
 * no letter or digit ("!!"), which names no gym.
 */
export function keyOf(text, ix) {
  const t = clean(text);
  if (!t) return "";
  const g = listedFor(ix, t);
  if (g) return "id:" + g.id;
  const k = typedKey(t);
  return k ? "tx:" + k : "";
}
