// Spot Me: the gym photo rules (slice PHOTO, js/photo-rules.js), and that the server's copy is the same file.
//   npm test   (or: node scripts/test-photos.mjs)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHOTO, PHOTO_TEXT, PHOTO_RULES, metersBetween, photoPlace, photoStamp, photoAlt, stampPlace, photoVerdict, photoPause, photoLimits, jpegClean } from "../js/photo-rules.js";
import gymsData from "../js/gyms-data.js";
import { makeIndex } from "../js/gyms.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok  " + name); };

test("PHOTO the browser and the server use the same photo rules file", () => {
  const a = readFileSync(new URL("../js/photo-rules.js", import.meta.url), "utf8");
  const b = readFileSync(new URL("../server/functions/_shared/photo-rules.js", import.meta.url), "utf8");
  assert.equal(a, b, "copy js/photo-rules.js to server/functions/_shared/photo-rules.js");
});

/* ── distance ── */
const GYM = { lat: 33.8704, lng: -117.9242, label: "Chuze Fitness · Fullerton" };
const north = (m) => GYM.lat + m / 111195;   // metres north of the gym, in degrees of latitude
test("PHOTO distance: metres between two points (haversine); 1° of latitude is about 111 km", () => {
  assert.ok(Math.abs(metersBetween({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) - 111195) < 5);
  assert.equal(metersBetween(GYM, GYM), 0);
  assert.ok(Math.abs(metersBetween(GYM, { lat: north(200), lng: GYM.lng }) - 200) < 1);
});
test("PHOTO photoPlace: within 250 m passes; 251 m and beyond is refused with the gym's name", () => {
  assert.equal(photoPlace(GYM, { lat: north(0), lng: GYM.lng, accuracy: 15 }).ok, true);
  assert.equal(photoPlace(GYM, { lat: north(240), lng: GYM.lng, accuracy: 30 }).ok, true);
  const far = photoPlace(GYM, { lat: north(260), lng: GYM.lng, accuracy: 30 });
  assert.equal(far.ok, false); assert.equal(far.code, "far");
  assert.equal(far.reason, "You need to be at Chuze Fitness · Fullerton to add a photo.");
  assert.equal(photoPlace(GYM, { lat: 34.05, lng: -118.24, accuracy: 10 }).code, "far", "downtown LA from Fullerton");
});
test("PHOTO photoPlace is accuracy-aware: a fix rougher than 250 m is refused even on the gym's door", () => {
  const r = photoPlace(GYM, { lat: GYM.lat, lng: GYM.lng, accuracy: 251 });
  assert.equal(r.ok, false); assert.equal(r.code, "rough"); assert.equal(r.reason, "Location too rough, step outside or try again.");
  assert.equal(photoPlace(GYM, { lat: GYM.lat, lng: GYM.lng, accuracy: 250 }).ok, true, "250 m exactly is fine");
});
test("PHOTO photoPlace: no position, a broken one, or a gym without coordinates is refused plainly", () => {
  assert.equal(photoPlace(GYM, null).code, "no_fix");
  assert.equal(photoPlace(GYM, { lat: "33.87", lng: GYM.lng, accuracy: 5 }).code, "no_fix", "numbers only");
  assert.equal(photoPlace(GYM, { lat: GYM.lat, lng: GYM.lng }).code, "no_fix", "no accuracy");
  assert.equal(photoPlace(GYM, { lat: 95, lng: GYM.lng, accuracy: 5 }).code, "no_fix");
  assert.equal(photoPlace(GYM, { lat: NaN, lng: GYM.lng, accuracy: 5 }).code, "no_fix");
  assert.equal(photoPlace({ label: "Sample Barbell Club" }, { lat: 1, lng: 1, accuracy: 5 }).code, "no_place");
});

/* ── the stamp ── */
test("PHOTO stamp: the gym's place, then date and time in the gym's time zone (Los Angeles), from the server's instant", () => {
  assert.equal(photoStamp("Chuze · Fullerton", "2026-12-15T14:37:00Z"), "Chuze · Fullerton · 12/15/2026 · 6:37 AM");
  assert.equal(photoStamp("Chuze · Fullerton", "2026-12-16T07:05:00Z"), "Chuze · Fullerton · 12/15/2026 · 11:05 PM", "still the 15th in California");
  assert.equal(photoStamp("EoS Fitness · Anaheim", "2026-07-04T01:05:00Z"), "EoS Fitness · Anaheim · 07/03/2026 · 6:05 PM", "summer time");
  assert.ok(!/[  ]/.test(photoStamp("x", "2026-12-15T14:37:00Z")), "plain spaces only");
  assert.equal(photoAlt("Chuze · Fullerton", "2026-12-15T14:37:00Z"), "Photo at Chuze · Fullerton, 12/15/2026");
});
test("PHOTO stampPlace: the brand and the city for a chain club, the gym's own name otherwise; every listed gym fits the column", () => {
  const ix = makeIndex(gymsData);
  const chuze = [...ix.all.values()].find((g) => g.brand && g.brand.name === "Chuze Fitness");
  if (chuze) assert.equal(stampPlace(chuze), `Chuze Fitness · ${chuze.city}`);
  const own = [...ix.all.values()].find((g) => !g.brand);
  assert.equal(stampPlace(own), `${own.name} · ${own.city}`);
  for (const g of ix.all.values()) {
    const s = photoStamp(stampPlace(g), "2026-12-15T14:37:00Z");
    assert.ok(stampPlace(g).length <= 80 && s.length <= 120, s);
  }
});

/* ── the screen: recorded answers from the provider (AWS Rekognition DetectModerationLabels) ── */
const L = (Name, ParentName, Confidence, TaxonomyLevel) => ({ Name, ParentName, Confidence, TaxonomyLevel });
const ANSWERS = {
  shirtless: { ModerationModelVersion: "7.0", ModerationLabels: [L("Exposed Male Nipple", "Non-Explicit Nudity", 97.1, 3), L("Non-Explicit Nudity", "Non-Explicit Nudity of Intimate parts and Kissing", 97.1, 2), L("Non-Explicit Nudity of Intimate parts and Kissing", "", 97.1, 1)] },
  shirtlessOld: { ModerationModelVersion: "6.1", ModerationLabels: [L("Barechested Male", "Suggestive", 99.2), L("Suggestive", "", 99.2)] },
  sportsBra: { ModerationModelVersion: "7.0", ModerationLabels: [L("Female Swimwear or Underwear", "Swimwear or Underwear", 88.4, 2), L("Swimwear or Underwear", "", 88.4, 1)] },
  shortShorts: { ModerationModelVersion: "7.0", ModerationLabels: [L("Partially Exposed Buttocks", "Non-Explicit Nudity", 74, 3), L("Bare Back", "Non-Explicit Nudity", 81, 3), L("Non-Explicit Nudity", "Non-Explicit Nudity of Intimate parts and Kissing", 81, 2)] },
  clean: { ModerationModelVersion: "7.0", ModerationLabels: [] },
  violence: { ModerationModelVersion: "7.0", ModerationLabels: [L("Weapons", "Violence", 70, 2), L("Violence", "", 70, 1)] },
  explicit: { ModerationModelVersion: "7.0", ModerationLabels: [L("Exposed Male Genitalia", "Explicit Nudity", 96.3, 3), L("Explicit Nudity", "Explicit", 96.3, 2), L("Explicit", "", 96.3, 1)] },
  explicitOld: { ModerationModelVersion: "6.1", ModerationLabels: [L("Graphic Female Nudity", "Explicit Nudity", 91), L("Explicit Nudity", "", 91)] },
  sexOld: { ModerationModelVersion: "6.1", ModerationLabels: [L("Sexual Activity", "Explicit Nudity", 85), L("Explicit Nudity", "", 85)] },
  nippleOnly: { ModerationModelVersion: "7.0", ModerationLabels: [L("Exposed Female Nipple", "Explicit Nudity", 90, 3)] },
  newUnder: { ModerationModelVersion: "7.1", ModerationLabels: [L("A Label From Next Year", "Explicit Nudity", 88, 3)] },
  unsure: { ModerationModelVersion: "7.0", ModerationLabels: [L("Explicit Nudity", "Explicit", 55, 2), L("Explicit", "", 55, 1)] },
};
test("PHOTO_RULES pass gym culture: shirtless (both taxonomies), sports bras, short shorts, bare backs, a clean photo", () => {
  for (const k of ["shirtless", "shirtlessOld", "sportsBra", "shortShorts", "clean", "violence"]) assert.deepEqual(photoVerdict(ANSWERS[k]), { verdict: "pass", label: "" }, k);
});
test("PHOTO_RULES refuse explicit nudity and sexual activity, in either taxonomy, and anything new filed under them", () => {
  assert.deepEqual(photoVerdict(ANSWERS.explicit), { verdict: "refuse", label: "Exposed Male Genitalia" });
  assert.equal(photoVerdict(ANSWERS.explicitOld).verdict, "refuse");
  assert.equal(photoVerdict(ANSWERS.sexOld).verdict, "refuse");
  assert.equal(photoVerdict(ANSWERS.nippleOnly).verdict, "refuse");
  assert.equal(photoVerdict(ANSWERS.newUnder).verdict, "refuse", "an unknown label under Explicit Nudity");
});
test("PHOTO_RULES: under the confidence line is not a refusal; an allowed name never refuses, even under a refused parent", () => {
  assert.equal(PHOTO_RULES.minConfidence, 60);
  assert.equal(photoVerdict(ANSWERS.unsure).verdict, "pass");
  assert.equal(photoVerdict({ ModerationLabels: [L("Barechested Male", "Explicit Nudity", 99)] }).verdict, "pass");
  for (const n of PHOTO_RULES.allow) assert.ok(!PHOTO_RULES.refuse.includes(n), n);
});
test("PHOTO provider down or garbled: pending, never published unscreened", () => {
  for (const a of [null, undefined, {}, "oops", { __type: "ThrottlingException", message: "Rate exceeded" }, { ModerationLabels: "none" }]) assert.equal(photoVerdict(a).verdict, "pending", JSON.stringify(a));
});

/* ── limits ── */
const NOW = Date.parse("2026-12-15T18:00:00Z"), ago = (h) => new Date(NOW - h * 36e5).toISOString();
test("PHOTO limits: 12 kept, 6 uploads in 24 hours; the 13th and the 7th are refused with what to do", () => {
  assert.equal(PHOTO.max, 12); assert.equal(PHOTO.perDay, 6);
  assert.deepEqual(photoLimits({ kept: 11, today: 5 }, NOW), { ok: true });
  assert.deepEqual(photoLimits({ kept: 12, today: 0 }, NOW), { ok: false, code: "full", reason: PHOTO_TEXT.full });
  assert.equal(PHOTO_TEXT.full, "Your portfolio holds 12 photos. Delete one to add another.");
  assert.deepEqual(photoLimits({ kept: 0, today: 6 }, NOW), { ok: false, code: "day", reason: PHOTO_TEXT.day });
});
test("PHOTO pause: 3 refusals in 24 hours pause uploads for 24 hours after the latest; older ones don't count", () => {
  assert.equal(photoPause([ago(1), ago(2)], NOW), null);
  assert.equal(photoPause([ago(1), ago(2), ago(3)], NOW), new Date(NOW - 36e5 + 24 * 36e5).toISOString());
  assert.equal(photoPause([ago(1), ago(2), ago(25)], NOW), null, "one is over a day old");
  const p = photoLimits({ kept: 0, today: 3, refusedAts: [ago(0.5), ago(1), ago(2)] }, NOW);
  assert.equal(p.code, "paused"); assert.equal(p.reason, "Photo uploads are paused for 24 hours after 3 refused photos.");
  assert.ok(p.until);
  assert.equal(photoLimits({ kept: 0, today: 0, refusedAts: [ago(23.9), ago(23.95), ago(23.99)] }, NOW + 2 * 36e5).ok, true, "they aged out");
});

/* ── the image ── */
const seg = (m, payload) => [0xff, m, ((payload.length + 2) >> 8) & 255, (payload.length + 2) & 255, ...payload];
const jpeg = ({ w = 1200, h = 1600, exif = true } = {}) => Uint8Array.from([0xff, 0xd8,
  ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
  ...(exif ? seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, ...Array(40).fill(7)]) : []),
  ...seg(0xfe, [0x68, 0x69]),
  ...seg(0xdb, Array(65).fill(1)),
  ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]),
  ...seg(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
test("PHOTO jpegClean: the size from the frame header, EXIF and comments dropped, the image data untouched", () => {
  const src = jpeg(), r = jpegClean(src);
  assert.equal(r.w, 1200); assert.equal(r.h, 1600);
  const has = (b, m) => b.some((x, i) => x === 0xff && b[i + 1] === m);
  assert.ok(has(src, 0xe1) && !has(r.bytes, 0xe1), "APP1 (EXIF) gone");
  assert.ok(!has(r.bytes, 0xfe), "comment gone");
  assert.ok(has(r.bytes, 0xe0), "JFIF kept");
  assert.deepEqual([...r.bytes.slice(-7)], [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9], "the scan as it was");
  assert.equal(jpegClean(jpeg({ exif: false })).bytes.length, r.bytes.length);
});
test("PHOTO jpegClean: anything that isn't a JPEG is refused (PNG, text, a cut-off file, no frame header)", () => {
  assert.equal(jpegClean(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0])), null);
  assert.equal(jpegClean(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(jpegClean(jpeg().slice(0, 30)), null);
  assert.equal(jpegClean(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])), null, "no SOF: no size");
  assert.equal(jpegClean("not bytes"), null);
});

console.log(`photos: ${passed} tests passed`);
