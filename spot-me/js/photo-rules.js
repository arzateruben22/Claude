/* Spot Me: the gym photo portfolio's rules (slice PHOTO).

   This file is loaded by the browser (js/portfolio.js, the demo in js/api.js) and, as an identical copy, by the server
   (server/functions/_shared/photo-rules.js). `npm test` fails if the two copies drift. Plain ES module, no DOM, no network.

   A photo is taken in the app, at the gym the member's status shows (within PHOTO.radiusM of its map position, from a fix
   no rougher than PHOTO.roughM), stamped by the server ("Chuze · Fullerton · 12/15/2026 · 6:37 AM", the gym's time zone),
   stripped of its metadata, and screened for nudity before anyone sees it (PHOTO_RULES on the provider's answer). */

export const PHOTO = {
  radiusM: 250,        // the phone must be this close to the gym's map position
  roughM: 250,         // a position less certain than this is refused ("step outside")
  max: 12,             // photos in a portfolio (shown and still being checked)
  perDay: 6,           // uploads in 24 hours, refused ones included
  refusals: 3,         // this many refused in 24 hours pauses uploads...
  pauseHours: 24,      // ...for this long, and puts the member in front of a moderator
  windowHours: 24,
  edge: 1600,          // the longest side the page sends, in pixels
  quality: 0.8,        // the page's JPEG quality (about 300 KB)
  maxBytes: 900000,    // the most the server takes
  hideAfterReports: 3, // open reports from members in good standing that hide a photo until a moderator decides
  tz: "America/Los_Angeles",   // every listed gym is in Southern California
};

export const PHOTO_TEXT = {
  notAtGym: "Set your status to At the gym first. Photos can only be added at the gym you're at.",
  wrongGym: "That's not the gym your status shows. Change your status first.",
  noPlace: "This gym has no map position, so a photo can't be checked here.",
  noFix: "Allow location for Spot Me to add a photo. It's only used to check you're at the gym.",
  rough: "Location too rough, step outside or try again.",
  far: (gym) => `You need to be at ${gym} to add a photo.`,
  full: `Your portfolio holds ${PHOTO.max} photos. Delete one to add another.`,
  day: `That's ${PHOTO.perDay} photos today. Try again tomorrow.`,
  paused: `Photo uploads are paused for ${PHOTO.pauseHours} hours after ${PHOTO.refusals} refused photos.`,
  refused: "This photo can't be posted. Spot Me doesn't allow nudity.",
  bad: "That photo didn't come through. Take it again.",
  pending: "Your photo is being checked. It shows once it passes.",
  sample: "Sample: screening runs on the live site.",
  gone: "That photo is gone.",
};

/** Metres between two { lat, lng } points (haversine on a 6,371 km sphere: well under a metre off at gym distances). */
export function metersBetween(a, b) {
  const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/**
 * Is the phone at the gym? gym: { lat, lng, label }; fix: { lat, lng, accuracy } as the page read it at that moment.
 * { ok: true, meters } or { ok: false, code, reason }. A rough fix (accuracy over PHOTO.roughM) is refused even when it
 * lands on the gym: it could be anywhere in that circle.
 */
export function photoPlace(gym, fix) {
  if (!gym || num(gym.lat) == null || num(gym.lng) == null) return { ok: false, code: "no_place", reason: PHOTO_TEXT.noPlace };
  const f = fix && typeof fix === "object" ? fix : {};
  const lat = num(f.lat), lng = num(f.lng), acc = num(f.accuracy);
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180 || acc == null || acc < 0) return { ok: false, code: "no_fix", reason: PHOTO_TEXT.noFix };
  if (acc > PHOTO.roughM) return { ok: false, code: "rough", reason: PHOTO_TEXT.rough };
  const meters = metersBetween({ lat, lng }, { lat: gym.lat, lng: gym.lng });
  if (meters > PHOTO.radiusM) return { ok: false, code: "far", reason: PHOTO_TEXT.far(gym.label || "the gym"), meters };
  return { ok: true, meters };
}

/** The stamp's place: the brand (or the gym's own name) and the city: "Chuze · Fullerton". g: a directory gym. */
export const stampPlace = (g) => `${g.brand ? g.brand.name : g.name} · ${g.city}`;
/** "12/15/2026" and "6:37 AM" for an instant, in a time zone. */
export function stampParts(at, tz = PHOTO.tz) {
  const d = new Date(at);
  const date = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "2-digit", day: "2-digit", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(d)
    .replace(/[\s ]+/g, " ");
  return { date, time };
}
/** The stamp under a photo, written by the server from its own clock: "Chuze · Fullerton · 12/15/2026 · 6:37 AM". */
export function photoStamp(place, at, tz = PHOTO.tz) {
  const { date, time } = stampParts(at, tz);
  return `${place} · ${date} · ${time}`;
}
/** A photo's alt text: "Photo at Chuze · Fullerton, 12/15/2026". */
export const photoAlt = (place, at, tz = PHOTO.tz) => `Photo at ${place}, ${stampParts(at, tz).date}`;

/**
 * What the image screen refuses, by the moderation provider's label names (AWS Rekognition DetectModerationLabels; both
 * its current taxonomy and the older one). Refused: explicit nudity and sexual activity, at minConfidence or more. Allowed:
 * everything ordinary gym wear sets off (shirtless, sports bras, swimwear and underwear categories, bare backs, short
 * shorts): those names never refuse, even under a refused parent. Anything else the provider says is not a nudity call.
 */
export const PHOTO_RULES = {
  minConfidence: 60,
  refuse: ["Explicit", "Explicit Nudity", "Explicit Sexual Activity", "Sex Toys", "Exposed Male Genitalia", "Exposed Female Genitalia",
    "Exposed Buttocks or Anus", "Exposed Female Nipple", "Nudity", "Graphic Male Nudity", "Graphic Female Nudity", "Sexual Activity",
    "Illustrated Explicit Nudity", "Adult Toys"],
  allow: ["Swimwear or Underwear", "Female Swimwear or Underwear", "Male Swimwear or Underwear", "Female Swimwear Or Underwear",
    "Male Swimwear Or Underwear", "Barechested Male", "Exposed Male Nipple", "Bare Back", "Partially Exposed Buttocks",
    "Partially Exposed Female Breast", "Partial Nudity", "Revealing Clothes", "Suggestive", "Non-Explicit Nudity",
    "Non-Explicit Nudity of Intimate parts and Kissing", "Obstructed Intimate Parts", "Kissing on the Lips"],
};
/**
 * The provider's answer → { verdict: "pass" | "refuse" | "pending", label }. No answer, or one without a label list (the
 * provider was down, or said something else), is "pending": a photo is never published unscreened.
 */
export function photoVerdict(answer, rules = PHOTO_RULES) {
  const labels = answer && typeof answer === "object" && Array.isArray(answer.ModerationLabels) ? answer.ModerationLabels : null;
  if (!labels) return { verdict: "pending", label: "" };
  const refuse = new Set(rules.refuse), allow = new Set(rules.allow);
  for (const l of labels) {
    if (!l || typeof l !== "object") continue;
    const name = String(l.Name ?? ""), parent = String(l.ParentName ?? ""), conf = Number(l.Confidence);
    if (!(conf >= rules.minConfidence) || allow.has(name)) continue;
    if (refuse.has(name) || refuse.has(parent)) return { verdict: "refuse", label: name };
  }
  return { verdict: "pass", label: "" };
}

/** When uploads open again: PHOTO.refusals refused in the last 24 hours pause them for PHOTO.pauseHours after the latest.
 *  refusedAts: the times photos were refused (any order). An ISO time, or null when not paused. */
export function photoPause(refusedAts, now) {
  const n = typeof now === "number" ? now : Date.parse(now instanceof Date ? now.toISOString() : now);
  const recent = (refusedAts || []).map((t) => Date.parse(t)).filter((t) => Number.isFinite(t) && t > n - PHOTO.windowHours * 36e5 && t <= n + 60000);
  if (recent.length < PHOTO.refusals) return null;
  const until = Math.max(...recent) + PHOTO.pauseHours * 36e5;
  return until > n ? new Date(until).toISOString() : null;
}
/**
 * May this member upload one more? kept: photos in the portfolio (shown or being checked); today: uploads in the last 24
 * hours, refused ones included; refusedAts: when photos were refused. { ok: true } or { ok: false, code, reason, until? }.
 */
export function photoLimits({ kept = 0, today = 0, refusedAts = [] } = {}, now) {
  const until = photoPause(refusedAts, now);
  if (until) return { ok: false, code: "paused", reason: PHOTO_TEXT.paused, until };
  if (today >= PHOTO.perDay) return { ok: false, code: "day", reason: PHOTO_TEXT.day };
  if (kept >= PHOTO.max) return { ok: false, code: "full", reason: PHOTO_TEXT.full };
  return { ok: true };
}

/**
 * A JPEG as the server keeps it: { bytes, w, h }, or null when it isn't one. Every APPn segment but APP0 (JFIF), and
 * every comment, is dropped: EXIF (where and when, the phone's make), XMP and maker notes never reach anyone. The page
 * re-encodes on a canvas first, which drops them too; this holds when a client doesn't.
 */
export function jpegClean(input) {
  const b = input instanceof Uint8Array ? input : null;
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const out = [b.subarray(0, 2)];
  let i = 2, w = 0, h = 0;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i] === 0xff && i < b.length) i++;          // fill bytes
    const m = b[i]; i++;
    if (m === undefined) return null;
    if (m === 0xd9) { out.push(Uint8Array.of(0xff, 0xd9)); break; }
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { out.push(Uint8Array.of(0xff, m)); continue; }
    if (i + 2 > b.length) return null;
    const len = (b[i] << 8) | b[i + 1];
    if (len < 2 || i + len > b.length) return null;
    const seg = b.subarray(i - 2, i + len);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(m) && len >= 7) {
      h = (b[i + 3] << 8) | b[i + 4]; w = (b[i + 5] << 8) | b[i + 6];
    }
    const drop = (m >= 0xe1 && m <= 0xef) || m === 0xfe;
    if (!drop) out.push(seg);
    i += len;
    if (m === 0xda) { out.push(b.subarray(i)); i = b.length; break; }   // the scan: the rest is image data
  }
  if (!w || !h) return null;
  const size = out.reduce((n, p) => n + p.length, 0), bytes = new Uint8Array(size);
  let at = 0; for (const p of out) { bytes.set(p, at); at += p.length; }
  return { bytes, w, h };
}
