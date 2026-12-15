// Spot Me: the gym directory (js/gyms-data.js, generated) and its rules (js/gyms.js). GYMS_CONNECT_SPEC section 8, G1-G29.
//   npm test   (or: node scripts/test-gyms.mjs)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import data from "../js/gyms-data.js";
import { fold, makeIndex, searchGyms, checkGymText, placeFrom, keyOf, typedKey, miles, gymLabel, GYM_ID, GYM_TEXT, CLOSED, SAMPLE_LABELS } from "../js/gyms.js";
import { SAMPLE_GYMS } from "../js/demo-seed.js";
import { contactIn } from "../js/levels.js";
import { build, seed, cleanStreet, registryText, shippedText, PATHS, BUDGET, LICENCES } from "./gyms/build.mjs";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok  " + name); };
const ix = makeIndex(data);
const registry = JSON.parse(readFileSync(PATHS.registry, "utf8"));
const shipped = JSON.parse(readFileSync(PATHS.shipped, "utf8"));
const byLabel = (label) => { const g = [...ix.all.values()].find((x) => x.label === label); assert.ok(g, `listed: ${label}`); return g; };
const labels = (r) => r.rows.map((g) => g.label);
const ANAHEIM = { lat: 33.8353, lng: -117.9145 };   // downtown Anaheim

test("G1-build the data files are what registry.json makes, and both copies match", () => {
  const out = build(registry, shipped);
  assert.deepEqual(out.errors, []);
  assert.equal(readFileSync(PATHS.data, "utf8"), out.text, "run node scripts/gyms/build.mjs");
  assert.equal(readFileSync(PATHS.registry, "utf8"), registryText(out.reg), "registry.json is stable (every shipped at is frozen)");
  assert.equal(readFileSync(PATHS.shipped, "utf8"), shippedText(out.shipped), "shipped.json lists this release's labels");
  assert.equal(ix.all.size, 1294, "1,305 places in the registry: 1,294 ship, 11 held back (duplicates and 30 m pairs to check)");
  assert.equal(registry.rows.length, 1305, "every place kept in the registry");
});

test("G1-size budget: under 130 KB raw and 42 KB gzipped", () => {
  const text = readFileSync(PATHS.data);
  assert.ok(text.length <= BUDGET.raw, `${text.length} bytes`);
  assert.ok(gzipSync(text, { level: 9 }).length <= BUDGET.gzip, "gzipped");
});

test("GC-G1 every label is 60 characters or fewer, unique after folding, and passes contactIn", () => {
  const seen = new Set();
  for (const g of ix.all.values()) {
    assert.ok(g.label.length <= 60, g.label);
    assert.ok(!seen.has(fold(g.label)), "repeats: " + g.label); seen.add(fold(g.label));
    assert.equal(contactIn(g.label), "", g.label);
    assert.ok(g.name.length <= 40, g.name);
  }
  assert.equal(byLabel("Snap Fitness · Orange").brand.name, "Snap Fitness", "the chain's name is not a Snapchat handle");
});

test("GC-G2 ids: g + 4, never repeated, every shipped id still here, every shipped at kept, every row has a source and licence", () => {
  const ids = new Set();
  for (const r of data.rows) { assert.match(r[0], GYM_ID); assert.ok(!ids.has(r[0]), r[0]); ids.add(r[0]); }
  for (const [id, s] of Object.entries(shipped)) {
    assert.ok(ids.has(id) || data.retired[id] != null, `${id} shipped once, so it stays (open, closed or retired)`);
    if (ids.has(id)) assert.equal(ix.all.get(id).at, s.at, `${id} keeps its at`);
  }
  for (const r of registry.rows.filter((x) => x.ship)) {
    assert.ok(r.source, r.id); assert.ok(LICENCES.includes(r.licence), r.id);
    assert.equal(r.licence, r.oid ? "CDLA-Permissive-2.0" : "facts", r.id);
  }
  assert.ok(!/"(?:slug|oid|kind|evidence|source|licence|note|county|file|approx)"/.test(readFileSync(PATHS.data, "utf8").split("export default")[1]), "not shipped");
});

test("GC-G2 the build refuses: a changed at, a lost id, a reused label, no licence, a long name, a long or contact label", () => {
  const base = () => structuredClone(registry);
  const errs = (reg, sh = shipped) => build(reg, sh).errors.join("\n");
  const eos = registry.rows.find((r) => r.id === byLabel("EoS Fitness · Anaheim").id);
  let reg = base(); reg.rows.find((r) => r.id === eos.id).at = "Lincoln Ave";
  assert.match(errs(reg), /at changed after shipping/);
  reg = base(); reg.rows = reg.rows.filter((r) => r.id !== eos.id);
  assert.match(errs(reg), /shipped once, now missing/);
  reg = base(); reg.rows.find((r) => r.id === eos.id).retired = "EoS Fitness · Anaheim";
  assert.equal(errs(reg), "", "retiring is the way out");
  reg = base(); const r1 = reg.rows.find((r) => r.id === eos.id); r1.licence = "CC-BY-NC-4.0";
  assert.match(errs(reg), /doesn't allow shipping/);
  r1.licence = ""; assert.match(errs(reg), /no licence/);
  r1.licence = "CDLA-Permissive-2.0"; r1.source = ""; assert.match(errs(reg), /no source/);
  reg = base(); const ind = reg.rows.find((r) => !r.brand && r.ship);
  ind.name = "A Very Long Independent Gym Name That Runs On"; assert.match(errs(reg), /over 40 characters: write a short name/);
  ind.short = "A Very Long Independent Gym Name That Ru"; ind.city = "Rancho Palos Verdes Estates Hills";
  assert.match(errs(reg), /over 60 characters/);
  reg = base(); const s = reg.rows.find((r) => r.id === ind.id); s.name = "Gym 555-0134"; assert.match(errs(reg), /trips the contact rule/);
});

test("GC-G2 the ladder: a new branch gets the longer label; a label shipped once never names another gym", () => {
  const reg = structuredClone(registry), eos = reg.rows.find((r) => r.id === byLabel("EoS Fitness · Anaheim").id);
  reg.rows.push({ ...eos, id: "gzzz1", oid: "x", slug: "eos-new", street: "100 W Katella Ave", lat: 33.80, lng: -117.92, at: null });
  const out = build(reg, shipped);
  assert.deepEqual(out.errors, []);
  assert.equal(out.reg.rows.find((r) => r.id === eos.id).at, "", "the first keeps EoS Fitness · Anaheim");
  assert.equal(out.reg.rows.find((r) => r.id === "gzzz1").at, "W Katella Ave");
  assert.deepEqual(out.shipped.gzzz1, { at: "W Katella Ave", labels: ["EoS Fitness · Anaheim, W Katella Ave"] });
  const reg2 = structuredClone(registry), r = reg2.rows.find((x) => x.id === eos.id);
  r.retired = "EoS Fitness · Anaheim";
  reg2.rows.push({ ...eos, id: "gzzz2", oid: "y", slug: "eos-moved", street: "2300 E Lincoln Ave", at: null });
  const out2 = build(reg2, shipped);
  assert.deepEqual(out2.errors, []);
  assert.equal(out2.reg.rows.find((x) => x.id === "gzzz2").at, "E Lincoln Ave", "the retired label stays the old id's");
});

test("GC-G2 a new source file: rows match their ids by Overture id, brand + street + zip, or brand within 75 m; ids never reused", () => {
  const reg = structuredClone(registry);
  const eos = reg.rows.find((r) => r.id === byLabel("EoS Fitness · Anaheim").id);
  const master = [
    { id: "x1", oid: eos.oid, name: "EoS Fitness Anaheim", brand_id: "eos", brand: "EoS Fitness", street: "1 Moved St", city: "Anaheim", zip: "92806", lat: 33.9, lng: -117.9, county: "OC", kind: "big-box", evidence: "official", source: "s", note: "" },
    { id: "x2", oid: "", name: "EoS Fitness Anaheim", brand_id: "eos", brand: "EoS Fitness", street: "2280 E Lincoln Ave Ste 5", city: "Anaheim", zip: "92806", lat: 33.0, lng: -117.0, county: "OC", kind: "big-box", evidence: "official", source: "s", note: "" },
    { id: "x3", oid: "new-oid", name: "EoS Fitness Anaheim South", brand_id: "eos", brand: "EoS Fitness", street: "9 Other Rd", city: "Anaheim", zip: "92801", lat: eos.lat + 0.0003, lng: eos.lng, county: "OC", kind: "big-box", evidence: "official", source: "s", note: "" },
    { id: "x4", oid: "brand-new", name: "Iron Test Gym", brand_id: null, brand: null, street: "5 Test Way Unit 3", city: "Anaheim", zip: "92801", lat: 33.83, lng: -117.91, county: "OC", kind: "independent", evidence: "dataset", source: "", note: "" },
  ];
  const { reg: out, added } = seed(master, reg);
  assert.equal(added, 1);
  const n = out.rows.at(-1);
  assert.equal(n.id, "g" + (registry.next).toString(36).padStart(4, "0"));
  assert.equal(n.street, "5 Test Way"); assert.equal(n.licence, "CDLA-Permissive-2.0"); assert.equal(n.source, "Overture Maps places 2026-11-18");
  assert.equal(n.at, null, "laddered at the next build");
  assert.equal(cleanStreet("10250 Santa Monica Blvd Ste 3750"), "10250 Santa Monica Blvd");
  assert.equal(cleanStreet("2180 Lincoln Avenue, Bldg. 4"), "2180 Lincoln Avenue");
  assert.equal(cleanStreet("3164 E La Palma Ave A"), "3164 E La Palma Ave");
  // review G1: a direction or a lettered avenue is the street's name, not a unit
  for (const [raw, want] of [["1800 E Avenue J", "1800 E Avenue J"], ["1220 West Avenue K", "1220 West Avenue K"],
    ["604 W Ave L #101", "604 W Ave L"], ["43001 10th St W", "43001 10th St W"], ["40125 10th St W Ste S", "40125 10th St W"],
    ["3101 E Garvey Ave N", "3101 E Garvey Ave N"], ["3400 Cahuenga Blvd W", "3400 Cahuenga Blvd W"],
    ["21770 Del Amo Cir E", "21770 Del Amo Cir E"], ["1724 Palos Verdes Dr N  Ste C", "1724 Palos Verdes Dr N"],
    ["5, 17795 Sky Park Cir B", "17795 Sky Park Cir"], ["10832 Kyle St D", "10832 Kyle St"],
    ["23166 Los Alisos Blvd 140", "23166 Los Alisos Blvd"], ["5241 Lincoln Ave B4/5", "5241 Lincoln Ave"]]) {
    assert.equal(cleanStreet(raw), want, raw);
  }
  const source = new Map(JSON.parse(readFileSync(new URL("./gyms/gyms_master.json", import.meta.url), "utf8")).map((m) => [m.id, m]));
  for (const r of registry.rows) assert.equal(r.street, cleanStreet(source.get(r.slug).street), `${r.id}: registry street is the cleaned source street`);
  assert.equal(ix.all.get("g00ep").label, "Planet Fitness · Lancaster, E Avenue J");
  assert.equal(ix.all.get("g009s").label, "Planet Fitness · Palmdale, 10th St W");
});

test("G1-verified the data says which rows were checked beyond the dataset; dataset-only chain clubs say no", () => {
  assert.equal(byLabel("EoS Fitness · Anaheim").verified, true, "checked on the brand's club page");
  const unchecked = registry.rows.filter((r) => r.ship && r.brand && r.evidence === "dataset");
  assert.ok(unchecked.length > 100, "many chain rows are dataset-only");
  for (const r of unchecked) assert.equal(ix.all.get(r.id).verified, false, r.id);
  assert.equal(ix.all.get("g000b").verified, false, "Planet Fitness Crenshaw & Slauson: not checked on the web");
  assert.equal(ix.all.has("g0059"), false, "LA Fitness Santa Ana - S Plaza Dr (unverified, weak) is held back");
  const shippedVerified = registry.rows.filter((r) => r.ship && !r.retired && r.evidence !== "dataset").map((r) => r.id).sort();
  assert.deepEqual(data.verified, shippedVerified);
  assert.equal([...ix.all.values()].filter((g) => g.verified).length, shippedVerified.length);
  assert.ok(!/Chain clubs checked against/.test(readFileSync(PATHS.data, "utf8")), "no claim that every chain club was checked");
  assert.match(readFileSync(PATHS.data, "utf8"), /Many chain clubs\n\/\/ were checked/);
});

test("GC-G3 every place is inside LA and Orange counties; no two places of different brands within 30 m", () => {
  for (const g of ix.all.values()) {
    assert.ok(g.lat > 33.2 && g.lat < 34.85 && g.lng > -118.95 && g.lng < -117.41, g.label);
    assert.ok(g.county === "LA" || g.county === "OC");
  }
  const rows = [...ix.all.values()];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j];
    if (a.brand === b.brand || (!a.brand && !b.brand) || Math.abs(a.lat - b.lat) > 0.0005) continue;
    assert.ok(miles(a, b) * 1609.344 >= 30, `${a.label} / ${b.label}`);
  }
  const reg = structuredClone(registry), held = reg.rows.find((r) => r.id === "g00c4");
  held.ship = true;
  assert.match(build(reg, shipped).errors.join(), /0 m apart/, "a held row fails the build until a person checks it");
  held.apart = ["g00kg"];
  assert.deepEqual(build(reg, shipped).errors, [], "apart: a person checked both are real");
});

test("GC-G5 'eos ana' gives EoS Anaheim, then EoS Santa Ana", () => {
  assert.deepEqual(labels(searchGyms(ix, "eos ana")).slice(0, 2), ["EoS Fitness · Anaheim", "EoS Fitness · Santa Ana"]);
});

test("GC-G6 'EōS', 'eos' and 'EOS' find the same gyms", () => {
  const a = labels(searchGyms(ix, "EōS")); assert.equal(a.length, 20);
  assert.deepEqual(labels(searchGyms(ix, "eos")), a); assert.deepEqual(labels(searchGyms(ix, "EOS")), a);
});

test("GC-G7 '24 irv' gives only the 24 Hour Fitness clubs in Irvine", () => {
  const r = searchGyms(ix, "24 irv");
  assert.deepEqual(labels(r).sort(), ["24 Hour Fitness · Irvine, Irvine Center Drive", "24 Hour Fitness · Irvine, Jamboree Rd"]);
});

test("GC-G8 'eos' from downtown Anaheim: nearest first, Anaheim first", () => {
  const r = searchGyms(ix, "eos", { origin: ANAHEIM });
  assert.equal(r.rows[0].label, "EoS Fitness · Anaheim");
  const d = r.rows.map((g) => miles(ANAHEIM, g));
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
});

test("GC-G9 my home gym, then my recent gyms by recency, even when another match is nearer", () => {
  const home = byLabel("EoS Fitness · Northridge").id, r1 = byLabel("EoS Fitness · Valencia").id, r2 = byLabel("EoS Fitness · Whittier").id;
  const r = searchGyms(ix, "eos", { origin: ANAHEIM, home, recent: [r1, r2] });
  assert.deepEqual(r.rows.slice(0, 4).map((g) => g.id), [home, r1, r2, byLabel("EoS Fitness · Anaheim").id]);
});

test("GC-G10 a zip or a street finds gyms, after name matches", () => {
  const r = searchGyms(ix, "lincoln");
  const tierA = (g) => g.wordsA.some((w) => w.startsWith("lincoln"));
  assert.ok(r.total >= 10);
  const firstB = r.rows.findIndex((g) => !tierA(g));
  assert.ok(firstB > 0 && r.rows.slice(firstB).every((g) => !tierA(g)), "name matches first, then street matches");
  assert.ok(r.rows.slice(firstB).every((g) => /lincoln/i.test(g.street)));
  const z = searchGyms(ix, "eos 92806");
  assert.deepEqual(labels(z), ["EoS Fitness · Anaheim"]);
  const zip = searchGyms(ix, "92806");
  assert.equal(zip.rows[0].zip, "92806");
});

test("GC-G11 'anahiem' gives Anaheim gyms as closest matches; 'zzzz' gives nothing", () => {
  const r = searchGyms(ix, "anahiem");
  assert.equal(r.fuzzy, true); assert.ok(r.total > 10);
  assert.ok(r.rows.every((g) => g.city === "Anaheim" || /anah/i.test(g.name)));
  const z = searchGyms(ix, "zzzz"); assert.equal(z.total, 0); assert.equal(z.fuzzy, false);
  assert.equal(searchGyms(ix, "anaheim").fuzzy, false);
});

test("GC-G12 'la fit' finds LA Fitness clubs; an earlier name finds the re-branded club", () => {
  const r = searchGyms(ix, "la fit");
  assert.ok(r.rows.slice(0, 20).every((g) => g.brand && g.brand.key === "lafitness"));
  assert.deepEqual(labels(searchGyms(ix, "invictus")), ["Karacter Beyond Fitness · San Juan Capistrano"]);
});

/* a copy of the directory with one gym closed and one retired (the real file has neither yet) */
const eosAna = byLabel("EoS Fitness · Anaheim");
const shut = makeIndex({ ...data, closed: { [eosAna.id]: "2026-11" }, retired: { gzzzz: "Old Iron · Anaheim" } });

test("GC-G13 a closed gym is never offered", () => {
  assert.ok(!labels(searchGyms(shut, "EoS Fitness Anaheim")).includes("EoS Fitness · Anaheim"));
  assert.ok(!searchGyms(shut, "eos", {}, 100).rows.some((g) => g.id === eosAna.id));
  assert.equal(shut.all.get(eosAna.id).label, "EoS Fitness · Anaheim", "it stays in the list, so old sessions still show a label");
});

test("GC-G14 100 searches over the full file average under 5 ms", () => {
  const qs = ["eos ana", "24 irv", "lincoln", "la fit", "crossfit long", "anahiem", "90815", "gold", "y", "equinox"];
  const t = performance.now();
  for (let i = 0; i < 100; i++) searchGyms(ix, qs[i % qs.length], { origin: ANAHEIM });
  const avg = (performance.now() - t) / 100;
  assert.ok(avg < 5, `${avg.toFixed(2)} ms`);
});

test("GC-G15 a listed id: the directory's label, id key and position; the text is ignored", () => {
  const r = placeFrom({ gym_id: eosAna.id, gym: "meet me in the lot, call 714 555 0134" }, ix);
  assert.deepEqual(r, { ok: true, value: { gym: "EoS Fitness · Anaheim", gym_id: eosAna.id, gym_key: "id:" + eosAna.id, lat: eosAna.lat, lng: eosAna.lng } });
});

test("GC-G16 an unknown or malformed id is ignored: the text is kept with a tx: key, no error", () => {
  for (const gym_id of ["gzzzy", "G00IP", "x", 12, null]) {
    assert.deepEqual(placeFrom({ gym_id, gym: "Garage on 5th · Anaheim" }, ix),
      { ok: true, value: { gym: "Garage on 5th · Anaheim", gym_id: null, gym_key: "tx:garage on 5th anaheim" } });
  }
  assert.deepEqual(placeFrom({ gym: "Iron Den", gym_key: "id:" + eosAna.id }, ix).value.gym_key, "tx:iron den", "a sent gym_key is never read");
});

test("GC-G17 a closed or retired gym is refused, unless it is the value already stored", () => {
  assert.deepEqual(placeFrom({ gym_id: eosAna.id, gym: "" }, shut), { ok: false, reason: CLOSED("EoS Fitness · Anaheim") });
  assert.equal(CLOSED("EoS Fitness · Anaheim"), "EoS Fitness · Anaheim is listed as closed. Pick another gym.");
  assert.equal(placeFrom({ gym: "eos fitness · anaheim" }, shut).reason, CLOSED("EoS Fitness · Anaheim"), "typed text naming it too");
  assert.equal(placeFrom({ gym_id: eosAna.id }, shut, eosAna.id).value.gym_id, eosAna.id, "an edit that keeps it");
  assert.equal(placeFrom({ gym_id: "gzzzz" }, shut).reason, CLOSED("Old Iron · Anaheim"));
  assert.deepEqual(placeFrom({ gym_id: "gzzzz" }, shut, "gzzzz").value, { gym: "Old Iron · Anaheim", gym_id: "gzzzz", gym_key: "id:gzzzz" });
});

test("GC-G18 the label typed with other capitals becomes that gym", () => {
  assert.equal(placeFrom({ gym: "eos FITNESS · anaheim" }, ix).value.gym_id, eosAna.id);
  assert.equal(placeFrom({ gym: "EoS Fitness Anaheim" }, ix).value.gym_id, eosAna.id, "the dot is punctuation");
  assert.equal(placeFrom({ gym: "eos anaheim" }, ix).value.gym_id, eosAna.id, "a nickname + a city with one branch");
});

test("GC-G19 a bare brand, and a brand + a city with several branches, say pick yours", () => {
  assert.deepEqual(checkGymText("24 Hour Fitness", ix), { ok: false, reason: "Which 24 Hour Fitness? Pick yours from the list.", brand: "24hour" });
  assert.deepEqual(checkGymText("24 hour fitness irvine", ix), { ok: false, reason: "There's more than one 24 Hour Fitness in Irvine. Pick yours from the list.", brand: "24hour" });
  assert.equal(checkGymText("la fit", ix).reason, "Which LA Fitness? Pick yours from the list.", "a nickname");
  assert.equal(checkGymText("24 Fitness Garage", ix).ok, true, "'24' alone is too common to mean the chain");
});

test("GC-G20 a street address is refused; a name and a city, or a listed gym, are kept", () => {
  assert.deepEqual(checkGymText("Garage, 410 N Oak Ave", ix), { ok: false, reason: GYM_TEXT.street });
  assert.equal(GYM_TEXT.street, "Leave the street address out. A name and a city is enough.");
  assert.equal(checkGymText("12345 Main St", ix).reason, GYM_TEXT.street);
  assert.deepEqual(checkGymText("Garage on 5th · Anaheim", ix).value, { gym: "Garage on 5th · Anaheim", gym_id: null, gym_key: "tx:garage on 5th anaheim" });
  assert.equal(checkGymText("Fitness 19 · Covina", ix).value.gym_id, byLabel("Fitness 19 · Covina").id);
  assert.equal(checkGymText("x", ix).reason, "Add the gym or place.");
  assert.equal(checkGymText("a".repeat(61), ix).reason, "Keep the gym name under 60 characters.");
});

test("GC-G21 contact details as a gym get today's sentence", () => {
  assert.deepEqual(checkGymText("text me 714 555 0134", ix), { ok: false, reason: 'Take out "714 555 0134". Contact details stay off the board: meet at the gym.' });
});

test("GC-G22 two clubs of one chain never share a key; typed id-like text stays typed", () => {
  const a = byLabel("24 Hour Fitness · Irvine, Jamboree Rd"), b = byLabel("24 Hour Fitness · Irvine, Irvine Center Drive");
  assert.notEqual(keyOf(a.label, ix), keyOf(b.label, ix));
  for (const t of ["#g00ip", "id:g00ip", "g00ip"]) assert.match(checkGymText(t, ix).value.gym_key, /^tx:/, t);
});

test("GC-G23 a listed label with a house number, posted with its id, is accepted (no contact or street refusal)", () => {
  const g = byLabel("Equinox · Los Angeles, 5750 Wilshire Blvd");
  assert.deepEqual(placeFrom({ gym_id: g.id, gym: g.label }, ix).value.gym, g.label);
  assert.equal(checkGymText("Club 9, 5750 Wilshire Blvd", ix).reason, GYM_TEXT.street, "the same street as typed text is refused");
});

test("GC-G24 a third-rung label, or a label the street or contact rule would catch, sent with no id, is its listed gym", () => {
  assert.equal(placeFrom({ gym: "Equinox · Los Angeles, 10960 Wilshire Blvd" }, ix).value.gym_id, byLabel("Equinox · Los Angeles, 10960 Wilshire Blvd").id);
  const mini = makeIndex({ v: 1, built: "2026-12-15", brands: [], cities: [["Tustin", "OC"]],
    rows: [["gt001", -1, "Tustin Fitness", 0, "17602 17th St", "17602 17th St", "92780", 33.74, -117.82],
      ["gt002", -1, "Gym 555-0134", 0, "1 A St", "", "92780", 33.75, -117.82]] });
  assert.equal(placeFrom({ gym: "Tustin Fitness · Tustin, 17602 17th St" }, mini).value.gym_id, "gt001");
  assert.equal(placeFrom({ gym: "gym 555-0134 · tustin" }, mini).value.gym_id, "gt002");
  assert.equal(checkGymText("Gym 555-0134", mini).ok, false, "the same text, unlisted, is refused");
});

test("GC-G26 a brand's own branch name finds and becomes that club; other branch-like text says pick yours; CrossFit stays typed", () => {
  const nb = byLabel("Equinox · Irvine, Jamboree Road"), mp = byLabel("24 Hour Fitness · Irvine, Jamboree Rd");
  assert.equal(searchGyms(ix, "Equinox Newport Beach").rows[0].id, nb.id);
  assert.equal(checkGymText("Equinox Newport Beach", ix).value.gym_id, nb.id);
  assert.equal(searchGyms(ix, "24 Hour Fitness Irvine Marketplace Super-Sport").rows[0].id, mp.id);
  assert.equal(checkGymText("24 Hour Fitness Irvine Marketplace Super-Sport", ix).value.gym_id, mp.id);
  assert.equal(checkGymText("24 Hour Fitness Irvine Spectrum Super-Sport", ix).reason, "Pick your 24 Hour Fitness from the list.");
  assert.equal(checkGymText("Equinox Pasadena Garage", ix).reason, "Pick your Equinox from the list.");
  assert.deepEqual(checkGymText("CrossFit Garage Anaheim", ix).value, { gym: "CrossFit Garage Anaheim", gym_id: null, gym_key: "tx:crossfit garage anaheim" });
  const open = makeIndex({ ...data, brands: data.brands.map((b) => (b[0] === "eos" ? ["eos", "EoS Fitness", "eos", "", 1] : b)) });
  assert.equal(checkGymText("EoS Garage", open).ok, true, "an open brand's affiliates are independent");
  assert.equal(checkGymText("EoS Garage", ix).reason, "Pick your EoS Fitness from the list.");
});

test("GC-G27 a zip lists every gym by distance from it; through checkGymText it's the all-digits sentence; an unknown zip says so", () => {
  const r = searchGyms(ix, "90815");
  assert.equal(r.zip, "90815"); assert.equal(r.use, false); assert.equal(r.total, ix.open.length);
  const d = r.rows.map((g) => miles(data.zips["90815"], g));
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
  assert.equal(r.rows[0].zip, "90815");
  assert.equal(checkGymText("90815", ix).reason, "Type the gym's name. A zip finds gyms near it.");
  const u = searchGyms(ix, "99999");
  assert.equal(u.unknownZip, true); assert.equal(u.total, 0);
  assert.equal(GYM_TEXT.unknownZip, "We don't know that zip. Try a city.");
  assert.equal(searchGyms(ix, "barbell annex").use, true, "Use row for 2+ characters that aren't a listed label");
  assert.equal(searchGyms(ix, "EoS Fitness · Anaheim").use, false);
});

test("GC-G28 typed keys drop the filler words; keyOf keys refused text without refusing it", () => {
  assert.equal(typedKey("The Barbell Annex"), "barbell annex");
  assert.equal(typedKey("barbell annex gym"), typedKey("Barbell Annex"));
  assert.equal(typedKey("The Gym"), "gym", "nothing left: the whole text");
  assert.equal(keyOf("LA Fitness", ix), "tx:la");
  assert.equal(keyOf("12 Main St garage", ix), "tx:12 main st garage");
  assert.equal(keyOf("eos fitness · anaheim", ix), "id:" + eosAna.id);
  assert.equal(keyOf("  ", ix), "");
  assert.equal(gymLabel({ brand: null, name: "Iron Den", city: "Irvine", at: "" }), "Iron Den · Irvine");
});

test("GC-G28 a name in any script keeps its letters as its key; text with no letter or digit names no gym", () => {
  assert.equal(checkGymText("코리아타운 헬스장", ix).value.gym_key, "tx:코리아타운 헬스장");
  assert.equal(checkGymText("健身房", ix).value.gym_key, "tx:健身房");
  assert.notEqual(checkGymText("월드 짐", ix).value.gym_key, checkGymText("코리아타운 헬스장", ix).value.gym_key, "two gyms, two keys");
  for (const t of ["💪💪", "!!", "— · —"]) {
    assert.deepEqual(checkGymText(t, ix), { ok: false, reason: GYM_TEXT.empty }, t);
    assert.equal(placeFrom({ gym: t }, ix).ok, false, t);
    assert.equal(searchGyms(ix, t).use, false, t);
  }
  assert.equal(keyOf("!!", ix), "");
  assert.equal(keyOf("💪💪", ix), "");
  assert.equal(searchGyms(ix, "코리아타운 헬스장").use, true, "the picker offers what the server accepts");
  assert.equal(typedKey("𠀀".repeat(80)).length, 138, "69 whole characters, never half of one");
  assert.equal(fold("EōS Fitness"), "eos fitness");
});

test("G2 review: a demo sample gym's text never reaches the live board, by label, name or with a sample id", () => {
  assert.deepEqual(SAMPLE_LABELS, SAMPLE_GYMS.map((g) => g.label), "the server's list is the demo's");
  for (const g of SAMPLE_GYMS) {
    for (const t of [g.label, g.name, g.label.toUpperCase(), `  ${g.name.toLowerCase()} `]) {
      assert.deepEqual(checkGymText(t, ix), { ok: false, reason: GYM_TEXT.sample }, t);
      assert.deepEqual(placeFrom({ gym: t }, ix), { ok: false, reason: GYM_TEXT.sample }, t);
    }
    assert.deepEqual(placeFrom({ gym_id: g.id, gym: g.label }, ix), { ok: false, reason: GYM_TEXT.sample }, "an s id is ignored, then the text refused");
  }
  assert.equal(checkGymText("Sample Barbell Club Garage", ix).ok, true, "only the samples' own names");
  assert.equal(keyOf(SAMPLE_GYMS[0].label, ix).startsWith("tx:"), true, "text already stored is still keyed");
});

test("GC-G2 the shipped file carries the licence text and the attribution, and no affiliation claim", () => {
  const head = readFileSync(PATHS.data, "utf8").split("export default")[0];
  assert.match(head, /Overture Maps Foundation/); assert.match(head, /CDLA-Permissive-2\.0/);
  assert.match(head, /makes available the text of this agreement with the shared Data/);
  assert.match(head, /not affiliated with, or endorsed by, any gym/);
  assert.ok(!/official/i.test(head.replace(/brand's public club pages/, "")), "no 'official' wording");
  const lic = readFileSync(new URL("./gyms/LICENSES.md", import.meta.url), "utf8");
  assert.match(lic, /Community Data License Agreement - Permissive - Version 2\.0/); assert.match(lic, /Overture Maps Foundation/);
});

test("GC-G29 placeFrom for ask: a listed id; the recipient's typed session key; my own typed home gym she doesn't use is refused", () => {
  const garage = checkGymText("Garage on 5th · Anaheim", ix).value.gym_key;
  assert.equal(placeFrom({ gym_id: eosAna.id }, ix, null, []).value.gym_id, eosAna.id, "a listed gym: accepted");
  assert.deepEqual(placeFrom({ gym: "Garage on 5th · Anaheim" }, ix, null, [garage]).value, { gym: "Garage on 5th · Anaheim", gym_id: null, gym_key: garage }, "her session's typed gym: accepted");
  assert.equal(placeFrom({ gym: "Barbell Annex" }, ix, null, [garage]).reason, GYM_TEXT.ask, "my own typed gym she doesn't use");
  assert.equal(placeFrom({ gym: "you looked great today, say yes" }, ix, null, []).reason, "Pick a gym from the list.", "no typed words reach a stranger");
  assert.equal(placeFrom({ gym: "eos fitness · anaheim" }, ix, null, []).value.gym_id, eosAna.id, "text naming a listed gym becomes it");
  assert.equal(placeFrom({ gym: "24 Hour Fitness" }, ix, null, []).reason, GYM_TEXT.ask, "a refused brand is still: pick from the list");
  assert.equal(placeFrom({ gym: "Barbell Annex" }, ix).ok, true, "every other caller keeps typed text");
});

console.log(`gyms: ${passed} tests passed`);
