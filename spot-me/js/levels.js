/* Spot Me: the rules every part of the app agrees on.

   This file is loaded by the browser (js/board.js) and, as an identical copy, by the
   server (server/functions/_shared/levels.js). `npm test` fails if the two copies drift.
   Plain ES module, no dependencies, no DOM. */

export const LEVELS = [
  { id: "beginner", name: "Beginner", plate: "green", blurb: "Under a year of training, still learning form" },
  { id: "intermediate", name: "Intermediate", plate: "yellow", blurb: "1–3 years of consistent training, solid form" },
  { id: "advanced", name: "Advanced", plate: "blue", blurb: "Strong numbers, follows a structured program" },
  { id: "elite", name: "Elite", plate: "red", blurb: "Competing or close to competitive" },
];

export const FOCUS = ["Push", "Pull", "Legs", "Upper", "Lower", "Full body", "Powerlifting", "Olympic lifts", "Arms & shoulders", "Test day"];
/** A Test Day is a meetup where the host records everyone's best single lift (and mile) and another attendee confirms it. */
export const TEST_DAY = "Test day";

/** Who a session is open to. Women-only and men-only sessions check the joiner's profile. */
export const OPEN_TO = [
  { id: "everyone", name: "Everyone" },
  { id: "women", name: "Women only", sex: "female" },
  { id: "men", name: "Men only", sex: "male" },
];
/** Can someone with this profile sex join? Everyone-sessions: yes. Others need a matching sex on the profile. */
export const canJoinOpenTo = (openTo, sex) => !openTo || openTo === "everyone" || (OPEN_TO.find((o) => o.id === openTo) || {}).sex === sex;

export const LIMITS = { gym: 60, note: 160, name: 40, reason: 280, partnersMin: 1, partnersMax: 4, testDayMax: 12, daysAhead: 60 };

export const levelIndex = (id) => LEVELS.findIndex((l) => l.id === id);
export const levelById = (id) => LEVELS.find((l) => l.id === id) || null;

/** True when two levels are the same or one step apart ("Near my level"). */
export const isNear = (a, b) => {
  const i = levelIndex(a), j = levelIndex(b);
  return i >= 0 && j >= 0 && Math.abs(i - j) <= 1;
};

/**
 * The optional level estimator. Bodyweight and the three best lifts, all in the same unit (kg or lb: it's a ratio).
 * total / bodyweight: under 3 Beginner, 3 up to 4.5 Intermediate, 4.5 up to 6 Advanced, 6 and up Elite.
 * Returns null until every number is a sensible positive value.
 */
export function estimateLevel(bodyweight, squat, bench, deadlift) {
  const n = [bodyweight, squat, bench, deadlift].map(Number);
  if (n.some((v) => !Number.isFinite(v) || v <= 0 || v > 2000)) return null;
  const total = n[1] + n[2] + n[3];
  const ratio = total / n[0];
  const id = ratio < 3 ? "beginner" : ratio < 4.5 ? "intermediate" : ratio < 6 ? "advanced" : "elite";
  return { level: id, ratio: Math.round(ratio * 100) / 100, total };
}

/* ── time ── */

const pad = (n) => String(n).padStart(2, "0");
/** A time zone name this runtime accepts ("America/Los_Angeles"); "", a non-string and made-up names are false. */
export function validTz(tz) {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch (_e) { return false; }
}

/** "6:00 PM" from minutes after midnight. */
export const fmtTime = (min) => `${(Math.floor(min / 60) % 12) || 12}:${pad(min % 60)} ${min >= 720 ? "PM" : "AM"}`;

/* A formatter for a zone. A zone name this device has never heard of (an older phone, a newer name) falls back to
   the device's own zone, so a session posted from there still draws instead of taking the whole board down. */
const fmtIn = (locale, tz, opts) => {
  try { return new Intl.DateTimeFormat(locale, { ...opts, timeZone: tz }); } catch (_e) { return new Intl.DateTimeFormat(locale, opts); }
};

/** "YYYY-MM-DD" for a Date, in the given IANA time zone (the viewer's own when tz is omitted). */
export function ymdIn(d, tz) {
  const p = Object.fromEntries(fmtIn("en-CA", tz, { year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const zoneMinutes = (d, tz) => {
  const p = Object.fromEntries(fmtIn("en-US", tz, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 6e4;
};

/** The real moment a wall-clock date + minutes happens in a time zone (handles daylight saving). */
export function instantIn(date, min, tz) {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, min);
  const off = zoneMinutes(new Date(guess), tz) - guess / 6e4;
  const t = new Date(guess - off * 6e4);
  const off2 = zoneMinutes(t, tz) - t.getTime() / 6e4;
  return off2 === off ? t : new Date(guess - off2 * 6e4);
}

/** Minutes after midnight on the wall clock of a time zone (the viewer's own when tz is omitted). */
export const minutesIn = (d, tz) => ((zoneMinutes(d, tz) % 1440) + 1440) % 1440;

/** Minutes past midnight on that member's clock (only called with a known zone: see inQuietHours). */
export const localMin = (now, tz) => minutesIn(new Date(typeof now === "number" || typeof now === "string" ? now : now.getTime()), tz);

/** Quiet hours (SPEC 4.7): they wrap past midnight (10:00 PM to 7:00 AM is start 1320, end 420); start === end means never
 *  quiet. An empty or unknown tz means never quiet: holding mail on UTC would run quiet hours backwards for most members. */
export function inQuietHours(now, tz, start = 1320, end = 420) {
  if (start === end || !validTz(tz)) return false;
  const m = localMin(now, tz);
  return start < end ? m >= start && m < end : m >= start || m < end;
}

const offsetAt = (t, tz) => zoneMinutes(t, tz) - Math.floor(t.getTime() / 6e4);

/**
 * The short zone name to print after a session's time ("PST", "GMT+1") for a viewer whose own clock reads
 * differently at that moment; "" when both clocks agree. Session times are always the gym's wall clock.
 */
export function zoneTag(date, min, tz, viewerTz) {
  if (!tz || !viewerTz || tz === viewerTz || !validTz(tz)) return "";
  const at = instantIn(date, min, tz);
  if (offsetAt(at, tz) === offsetAt(at, viewerTz)) return "";
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(at).find((x) => x.type === "timeZoneName");
  return p ? p.value : "";
}

const nextDay = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10); };

/**
 * "Today 6:00 PM", "Tomorrow 7:30 AM", "Sat, Dec 12 · 6:00 PM". The session's own wall-clock time, and
 * "today" is today at the gym (tz). Give the viewer's zone too and the label names the gym's zone when the
 * two clocks differ ("Today 6:00 PM PST"), so nobody reads it as their own time.
 */
export function whenLabel(date, min, now = new Date(), tz, viewerTz) {
  const today = ymdIn(now, tz), zone = zoneTag(date, min, tz, viewerTz);
  const time = fmtTime(min) + (zone ? ` ${zone}` : "");
  if (date === today) return `Today ${time}`;
  if (date === nextDay(today)) return `Tomorrow ${time}`;   // the next calendar day, also on the nights the clocks change
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${day} · ${time}`;
}

/**
 * "Tue, Dec 15 · 6:00 PM PST": the calendar date and the gym's zone, always (emails: read later, maybe in another zone, so
 * never "Today" or "Tomorrow", scan #40, KNOWN #16). The zone is the gym's short name at that moment ("UTC", "GMT+1").
 */
export function whenFull(date, min, tz) {
  const zone = validTz(tz) ? tz : "UTC";
  const [y, m, d] = String(date).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const p = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(instantIn(String(date), min, zone)).find((x) => x.type === "timeZoneName");
  return `${day} · ${fmtTime(min)}${p ? ` ${p.value}` : ""}`;
}

/* ── input checks (the server runs the same ones; it never trusts the page) ── */

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max + 1);

/**
 * Contact details on the public board (after Bite Club's review-solicitation check, which returns the exact
 * phrase so the form can point to it). Phone numbers, emails, links and @handles stay off the board:
 * partners meet at the gym, and nobody's number ends up in a public post.
 *
 * Lifters write numbers all the time, so the phone rule is narrow on purpose: "5x5 @100kg", "@rpe8",
 * "135 185 225 275", "135-185-225-275", "(100 102.5 105)", "2026-12-14" and "1234 Main St" are not contact details.
 * A phone is 10 or more digits in one run written the way phone numbers are (a group of 4+ digits, "(714)", a
 * leading +, a group starting with 0 as in "06 12 34 56 78"), or 7 digits as 555-0134. Any dash, slash or
 * underscore counts as a separator ("714–555–0134", "714/555/0134").
 * The text is normalised first (NFKC, invisible characters out, any script's digits read as 0-9), so
 * zero-width spaces, full-width or Arabic digits, "maya at gmail dot com" and "(@maya" don't slip through.
 */
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g;
const digitOf = (ch) => {   // "٧" → "7": a decimal digit's value is its distance from the run of digits it sits in
  const cp = ch.codePointAt(0);
  let z = cp;
  while (z > cp - 60 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) z--;
  return String((cp - z) % 10);
};
export const plainText = (text) => String(text ?? "").normalize("NFKC").replace(INVISIBLE, "")
  .replace(/\p{Nd}/gu, (ch) => (ch >= "0" && ch <= "9" ? ch : digitOf(ch)));
const TLD = "com|net|org|io|co|me|app|gg|ly|tv|uk|ca|au|de|fr|nl|mx|br|info|biz|xyz|link|site|online|club|fit|fitness|page|dev|ai|bio|ee|cc|ws|store|shop|social|fans|vip|lol|gl|gd|nu|be|us|to|tk|ml";
const WEIGHTISH = /^(?:\d+(?:[.,]\d+)?(?:kg|kgs|k|lb|lbs|x\d+)?|rpe\d.*|rir\d.*|bw|bodyweight|the|gym|home|noon)$/i;
// a handle word then a name: "ig mayalifts", "add me on insta maya.lifts". Ordinary words after it ("snap the hips",
// "ig story was fire", the gym chain "Snap Fitness") are not a name.
const NOT_HANDLE = "the|a|an|and|or|but|so|is|was|it|its|me|my|you|your|his|her|their|them|this|that|to|of|on|in|at|up|down|back|out|off|through|into|with|from|for|too|also|lol|haha|post|posts|story|stories|reel|reels|live|page|account|pic|pics|photo|photos|video|vid|hips|bar|elbows|lockout|city|fitness|gym";
const CONTACT = [
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,                                                                            // email
  /[a-z0-9._-]+@(?:gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|proton(?:mail)?|aol|gmx)\b/i,                 // maya@gmail
  /\b[a-z0-9._-]{2,}\s*(?:[([{]\s*at\s*[)\]}]|\bat\b)\s*[a-z0-9-]+\s*(?:[([{]\s*dot\s*[)\]}]|\bdot\b)\s*[a-z]{2,}\b/i, // maya at gmail dot com
  /\b(?:https?:\/\/|www\.)\S+/i,                                                                           // link
  new RegExp(`\\b(?:[a-z0-9-]+\\.)*[a-z0-9-]*[a-z][a-z0-9-]*\\.(?:${TLD})\\b(?:\\/\\S*)?`, "i"),                                         // bare domain
  /\+\d(?:[\s().-]*\d){7,}/,                                                                                // +44 20 7946 0958
  /(?<!\d)\d{3}[.-]\d{4}(?!\d)/,                                                                             // 555-0134
  /\b(?:instagram|insta|ig|snapchat|snap|sc|whatsapp|telegram|tg|kik|tiktok)\s*[:@-]\s*@?[a-z0-9_.]{3,}/i,     // ig: maya.lifts
  new RegExp(`\\b(?:instagram|insta|ig|snapchat|snap|sc|whatsapp|telegram|tg|kik|tiktok)\\s+@?(?!(?:${NOT_HANDLE})(?![a-z0-9_]|\\.[a-z0-9_]))(?=[a-z0-9_.]*[a-z_])[a-z0-9_.]{3,}`, "i"), // snap mayalifts
];
const LINKS = 5;   // CONTACT[0..4]: emails, links, domains (before the phone rule); then 2 phone rules; then handles
// 10+ digits in one run split by spaces, dots, dashes or brackets. A phone when a group has 4+ digits, it opens with
// "(714)" or "+", or a group starts with 0 ("06 12 34 56 78", "714 555 01 34"; not ".05" after a decimal point).
// "135 185 225 275", "135-185-225-275", "(135 185 225) x5" and "102.5 112.5 122.5" are weights.
const DIGIT_RUN = /[+(]?\d(?:[\s().-]*\d)*/g;
function phoneRun(t) {
  for (const m of t.matchAll(DIGIT_RUN)) {
    const run = m[0];
    if (run.replace(/\D/g, "").length < 10) continue;
    if (run.split(/[\s().-]+/).some((g) => g.length >= 4) || /^\(\d{3}\)/.test(run) || run[0] === "+" || /(?:^|[\s()-])0\d/.test(run)) return m;
  }
  return null;
}
// for the phone rules only: every dash, slash and underscore reads as "-" (one character for one, so a hit maps back)
const DASHES = /[\u2010-\u2015\u2212\ufe58\ufe63\uff0d_/]/g;
const HANDLE = /(?:^|[^a-z0-9_@])@([a-z0-9_.]{3,})/gi;
export function contactIn(text) {
  const t = plainText(text).replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");      // ISO dates are never phone numbers
  for (const re of CONTACT.slice(0, LINKS)) { const m = re.exec(t); if (m) return m[0].trim(); }   // emails, links, domains
  const d = t.replace(DASHES, "-"), at = (m) => t.slice(m.index, m.index + m[0].length).trim();
  const run = phoneRun(d); if (run) return at(run);
  for (const re of CONTACT.slice(LINKS, LINKS + 2)) { const m = re.exec(d); if (m) return at(m); }   // +44 …, 555-0134
  for (const re of CONTACT.slice(LINKS + 2)) { const m = re.exec(t); if (m) return m[0].trim(); }   // handles keep their "_"
  for (const m of t.matchAll(HANDLE)) if (/[a-z]/i.test(m[1]) && !WEIGHTISH.test(m[1].replace(/\.+$/, ""))) return "@" + m[1];
  return "";
}

/** Handle words in a name ("snap maya", "dm me"): a name is shown everywhere, so it can't be a way to reach someone. */
const NAME_WORDS = /\b(?:snapchat|snap|insta|ig|whatsapp|telegram|kik|onlyfans|text me|dm me)\b/i;
/** The name of a member who never gave one. Never part of their email. They can read and post, but not reach anyone. */
export const DEFAULT_NAME = "Member";
export const NAME_FIRST = "Add your name first. Members see your first name and last initial.";
export const needsName = (name) => !String(name ?? "").trim() || String(name).trim() === DEFAULT_NAME;

/**
 * Checks a posted or edited session. Returns { ok: true, value } or { ok: false, reason, field }.
 * value.starts_at is the ISO instant, worked out from date + start_min in the poster's time zone.
 * place: the gym already decided by placeFrom (js/gyms.js: { gym, gym_id, gym_key, lat?, lng? }). Its text isn't checked
 * again here (a listed label can hold a house number), and value carries the id, key and the gym's pin.
 * This file imports nothing from the gym directory (GC-G25): the caller passes the place in.
 */
export function checkSession(input, now = new Date(), place = null) {
  const s = input || {};
  const level = String(s.level ?? "");
  if (levelIndex(level) < 0) return { ok: false, reason: "Pick a level.", field: "level" };
  const gym = place ? String(place.gym) : clean(s.gym, LIMITS.gym);
  if (gym.length < 2) return { ok: false, reason: "Add the gym or place.", field: "gym" };
  if (gym.length > LIMITS.gym) return { ok: false, reason: `Keep the gym under ${LIMITS.gym} characters.`, field: "gym" };
  const date = String(s.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z"))) return { ok: false, reason: "Pick a day.", field: "date" };
  const start = Number(s.start_min);
  if (!Number.isInteger(start) || start < 0 || start > 1439 || start % 5) return { ok: false, reason: "Pick a time.", field: "time" };
  const focus = String(s.focus ?? "");
  if (!FOCUS.includes(focus)) return { ok: false, reason: "Pick a training focus.", field: "focus" };
  const partners = Number(s.partners_wanted);
  const most = focus === TEST_DAY ? LIMITS.testDayMax : LIMITS.partnersMax;
  if (!Number.isInteger(partners) || partners < LIMITS.partnersMin || partners > most) return { ok: false, reason: `Partners wanted is 1 to ${most}.`, field: "partners" };
  const note = clean(s.note, LIMITS.note);
  if (note.length > LIMITS.note) return { ok: false, reason: `Keep the note under ${LIMITS.note} characters.`, field: "note" };
  for (const [field, text] of place ? [["note", note]] : [["gym", gym], ["note", note]]) {
    const hit = contactIn(text);
    if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off the board: meet at the gym.`, field };
  }
  const openTo = s.open_to == null || s.open_to === "" ? "everyone" : String(s.open_to);
  if (!OPEN_TO.some((o) => o.id === openTo)) return { ok: false, reason: "Pick who it's open to.", field: "open_to" };
  const tz = validTz(s.tz) ? String(s.tz) : "UTC";
  const at = instantIn(date, start, tz);
  if (at.getTime() <= now.getTime()) return { ok: false, reason: "That time has already passed.", field: "time" };
  if (at.getTime() > now.getTime() + LIMITS.daysAhead * 864e5) return { ok: false, reason: `Post up to ${LIMITS.daysAhead} days ahead.`, field: "date" };
  const value = { level, gym, date, start_min: start, focus, partners_wanted: partners, note, open_to: openTo, tz, starts_at: at.toISOString() };
  if (place) Object.assign(value, { gym_id: place.gym_id || null, gym_key: place.gym_key || "", lat: place.lat ?? null, lng: place.lng ?? null });
  return { ok: true, value };
}

/** A display name: one line, 1–40 characters. */
export function checkName(v) {
  const name = clean(String(v ?? "").replace(INVISIBLE, ""), LIMITS.name);
  if (!name) return { ok: false, reason: "Add your name." };
  if (name.length > LIMITS.name) return { ok: false, reason: `Keep your name under ${LIMITS.name} characters.` };
  const hit = contactIn(name) || (NAME_WORDS.exec(plainText(name)) || [""])[0];
  if (hit) return { ok: false, reason: `Take out "${hit}". Your name is shown to other members.` };
  return { ok: true, value: name };
}

/* ── How I'm feeling (slice MOOD): one short line under a member's name, for 24 hours ── */
/** Under 30 characters, counted by code points (an emoji is one, never half of one); gone 24 hours after it was set. */
export const MOOD = { max: 29, hours: 24 };
export const MOOD_MAX = MOOD.max;
/** A mood's length as the counter and the database count it (char_length): code points, so a surrogate pair is one. */
export const moodLength = (v) => [...String(v ?? "")].length;
/** The first `max` code points: what a field may hold, never splitting an emoji's surrogate pair. */
export const moodCut = (v, max = MOOD.max) => [...String(v ?? "")].slice(0, max).join("");
/**
 * A mood as typed. { ok: true, value: "Leg day" } to set it, { ok: true, value: null } to clear it (blank, or only
 * spaces and invisible characters), or { ok: false, reason }. One line (line breaks and tabs become one space), trimmed,
 * at most MOOD.max code points (half an emoji, a lone surrogate, is dropped), and no way to reach the member: the contact rule (phone, email, @handle, link,
 * "snap maya") and the name rule's asking words ("dm me", "text me"), since everyone who can see the name can see the mood.
 */
/** The name rule's asking words. Its bare app names ("snap", "ig") stay with contactIn's handle rule, which already
 *  refuses "snap maya" and keeps "Snap Fitness then tacos": a mood names gyms more than a name does. */
const MOOD_WORDS = /\b(?:onlyfans|text me|dm me)\b/i;
export function checkMood(v) {
  if (v != null && typeof v !== "string") return { ok: false, reason: "Write how you're feeling, or leave it blank to clear it." };
  const t = String(v ?? "").replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").replace(/\p{Cs}/gu, "").replace(/\s+/g, " ").trim();
  if (!t.replace(INVISIBLE, "").replace(/[\s\u200d]+/g, "")) return { ok: true, value: null };
  if (moodLength(t) > MOOD.max) return { ok: false, reason: `Keep it under ${MOOD.max + 1} characters.` };
  const hit = contactIn(t) || (MOOD_WORDS.exec(plainText(t)) || [""])[0];
  if (hit) return { ok: false, reason: `Take out "${hit}". Your mood is shown to other members.` };
  return { ok: true, value: t };
}
/** The mood to show: the text while it is under MOOD.hours old, else null (never a mood from the future either). */
export function moodLive(mood, at, now = new Date()) {
  if (!mood || !at) return null;
  const t = Date.parse(at), n = typeof now === "number" ? now : Date.parse(now instanceof Date ? now.toISOString() : now);
  return Number.isFinite(t) && t <= n + 60000 && n - t < MOOD.hours * 3600000 ? String(mood) : null;
}

/** "Maya Lopez" → "Maya L." (what other members see). */
export const shortName = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Member";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
};

/* ── the board ── */

/** Upcoming first; past sessions never show. */
export const upcoming = (sessions, now = new Date()) =>
  sessions.filter((s) => Date.parse(s.starts_at) > now.getTime()).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

/**
 * Filter chips + search box. filter is { levels: [level ids], sex: "" | "women" | "men" }: any picked level matches
 * (none picked = all levels), and sex keeps sessions open only to them. The older single-chip strings
 * ("all" | "near" | a level id | "women" | "men") still work. Search covers gym, focus and host name.
 */
export function matches(s, filter, query, myLevel) {
  const f = filter && typeof filter === "object" ? filter
    : { levels: levelIndex(filter) >= 0 ? [filter] : [], sex: filter === "women" || filter === "men" ? filter : "", near: filter === "near" };
  if (f.near && !isNear(s.level, myLevel)) return false;
  if (f.levels && f.levels.length && !f.levels.includes(s.level)) return false;
  if (f.sex && s.open_to !== f.sex) return false;
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  return [s.gym, s.focus, s.host && s.host.name].some((x) => String(x || "").toLowerCase().includes(q));
}

/** The level ids "near" a level: itself and one step either side. */
export const nearLevels = (lv) => LEVELS.filter((l) => isNear(l.id, lv)).map((l) => l.id);

/** Open sessions per level, for the barbell header. "Open" = not full yet. */
export function openCounts(sessions) {
  const c = Object.fromEntries(LEVELS.map((l) => [l.id, 0]));
  sessions.forEach((s) => { if ((s.partners || []).length < s.partners_wanted && c[s.level] != null) c[s.level]++; });
  return c;
}

/* ── Best matches and my training settings (SPEC 4.5, 4.6; GYMS_CONNECT_SPEC Δ L10, L16) ── */

/** The usual-time chips (first run step 2, You). Ids are what lifters.usual_times stores. */
export const USUAL_TIMES = [
  { id: "mornings", name: "Mornings", hint: "before 11" },
  { id: "midday", name: "Midday", hint: "11 to 4" },
  { id: "evenings", name: "Evenings", hint: "after 4" },
  { id: "weekends", name: "Weekends", hint: "Sat and Sun" },
];
/** Who can ask me to train (You). "connections" is stored; the label says Partners (C26). */
export const ASKS_FROM = [{ id: "everyone", name: "Everyone" }, { id: "connections", name: "Partners" }, { id: "nobody", name: "Nobody" }];

/** Which usual-time chip a session falls under. The date is the gym's wall-clock date, so no time zone is needed. */
export function timeBucket(date, startMin) {
  const day = new Date(`${String(date).slice(0, 10)}T12:00:00Z`).getUTCDay();
  if (day === 0 || day === 6) return "weekends";
  return startMin < 660 ? "mornings" : startMin < 960 ? "midday" : "evenings";
}
/* "Same gym" is an equal key (GC Δ L10): two branches of one chain never match, and a listed gym never equals typed text */
const sameGymKey = (me, s) => !!me.home_gym_key && me.home_gym_key === (s && s.gym_key);
const usualOf = (me, s) => Array.isArray(me.usual_times) && me.usual_times.includes(timeBucket(s.date, s.start_min));

/** 0 to 100. Uses only MY settings and what the board already shows about the session. ctx = { connected: boolean }. */
export function matchScore(me, s, ctx = {}) {
  if (!me || !s) return 0;
  let n = 0;
  if (sameGymKey(me, s)) n += 40;
  if (usualOf(me, s)) n += 25;
  const d = me.level && levelIndex(s.level) >= 0 ? Math.abs(levelIndex(me.level) - levelIndex(s.level)) : 9;
  n += d === 0 ? 20 : d === 1 ? 10 : 0;
  if (ctx.connected) n += 10;
  if (s.host && s.host.shows_up) n += 5;
  return n;
}

/** The one line under a row: up to three parts, strongest first. "" when nothing matches. It never mentions the host's
 *  habits: everything in it comes from my own settings. */
export function matchReason(me, s, ctx = {}) {
  if (!me || !s) return "";
  const parts = [];
  if (sameGymKey(me, s)) parts.push("your gym");
  if (usualOf(me, s)) parts.push("your usual time");
  const d = me.level && levelIndex(s.level) >= 0 ? levelIndex(s.level) - levelIndex(me.level) : 9;
  if (d === 0) parts.push("your level"); else if (d === 1) parts.push("one level up"); else if (d === -1) parts.push("one level down");
  if (ctx.connected) parts.push("you're partners");
  const line = parts.slice(0, 3).join(" · ");
  return line ? line[0].toUpperCase() + line.slice(1) : "";
}

/** A row I can still act on: not mine, a seat left, not closed to me, and no live request or lock of mine on it. */
export const joinable = (s) => !s.mine && s.spots_left > 0 && s.can_again !== false && (s.my == null || s.my === "out");
/* a row I asked for or am locked into stays where its score puts it, so Spot me never sends it to the bottom of the list
   (and out of the page) under the finger: only full rows and rows closed to me sink (LK6) */
const upFront = (s) => joinable(s) || (!s.mine && (s.my === "requested" || s.my === "locked"));
/** Best matches: things I can still act on first, then score, then soonest, then id (stable). */
export const byMatch = (a, b) => (Number(upFront(b)) - Number(upFront(a))) || (((b.match && b.match.score) || 0) - ((a.match && a.match.score) || 0))
  || (Date.parse(a.starts_at) - Date.parse(b.starts_at)) || String(a.id).localeCompare(String(b.id));
/** Soonest first, then id. */
export const bySoonest = (a, b) => (Date.parse(a.starts_at) - Date.parse(b.starts_at)) || String(a.id).localeCompare(String(b.id));

/**
 * My training settings (profile_save). Only the keys present are checked and returned, so a save changes only what it
 * sends. home_gym (typed text; a listed gym goes through placeFrom), usual_times, tz (an unknown zone is dropped, never an
 * error), alerts_on, quiet_start / quiet_end, asks_from, onboarded (true only: the first run is never undone).
 */
export function checkPrefs(input) {
  const p = input && typeof input === "object" ? input : {}, has = (k) => p[k] !== undefined, value = {};
  if (has("home_gym")) {
    const gym = clean(p.home_gym, LIMITS.gym);
    if (gym && gym.length < 2) return { ok: false, reason: "That gym name is too short." };
    if (gym.length > LIMITS.gym) return { ok: false, reason: `Keep the gym under ${LIMITS.gym} characters.` };
    const hit = contactIn(gym);
    if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off the board: meet at the gym.` };
    value.home_gym = gym;
  }
  if (has("usual_times")) {
    const t = p.usual_times;
    if (!Array.isArray(t) || t.length > 8 || t.some((x) => !USUAL_TIMES.some((u) => u.id === x))) return { ok: false, reason: "Pick times from the list." };
    value.usual_times = USUAL_TIMES.map((u) => u.id).filter((id) => t.includes(id));
  }
  if (has("tz") && validTz(p.tz)) value.tz = p.tz;
  if (has("alerts_on")) {
    if (typeof p.alerts_on !== "boolean") return { ok: false, reason: "Turn alerts on or off." };
    value.alerts_on = p.alerts_on;
  }
  for (const k of ["quiet_start", "quiet_end"]) if (has(k)) {
    if (!Number.isInteger(p[k]) || p[k] < 0 || p[k] > 1439) return { ok: false, reason: "Pick a time for quiet hours." };
    value[k] = p[k];
  }
  if (has("asks_from")) {
    if (!ASKS_FROM.some((a) => a.id === p.asks_from)) return { ok: false, reason: "Pick who can ask you to train." };
    value.asks_from = p.asks_from;
  }
  if (has("onboarded")) {
    if (p.onboarded !== true) return { ok: false, reason: "That setting didn't come through. Try again." };
    value.onboarded = true;
  }
  return { ok: true, value };
}

/* ── partner reviews: only people who were in the same session, after it starts ── */
export const REVIEW_OUTCOMES = [
  { id: "great", name: "Great", line: "Would train together again" },
  { id: "good", name: "Good", line: "Solid session" },
  { id: "no_show", name: "Didn't show", line: "Only you and the moderators see this" },
];
export const REVIEW_TAGS = [
  { id: "on_time", name: "On time" },
  { id: "spotter", name: "Solid spotter" },
  { id: "pushed", name: "Pushed me" },
  { id: "form", name: "Knows form" },
  { id: "easy", name: "Easy to train with" },
];
export const REVIEW_LIMITS = { note: 200, windowDays: 14 };

/** Can a session be reviewed now? From its start until REVIEW_LIMITS.windowDays later. */
export function reviewOpen(startsAt, now = new Date()) {
  const t = Date.parse(startsAt), n = now.getTime();
  return Number.isFinite(t) && t <= n && n - t <= REVIEW_LIMITS.windowDays * 864e5;
}

/** Checks a review. Returns { ok: true, value: { outcome, tags, note } } or { ok: false, reason }. */
export function checkReview(input) {
  const r = input || {};
  const outcome = String(r.outcome ?? "");
  if (!REVIEW_OUTCOMES.some((o) => o.id === outcome)) return { ok: false, reason: "Pick how the session went." };
  const raw = Array.isArray(r.tags) ? r.tags.map(String) : [];
  if (raw.some((t) => !REVIEW_TAGS.some((x) => x.id === t))) return { ok: false, reason: "Pick shout-outs from the list." };
  const tags = outcome === "no_show" ? [] : [...new Set(raw)];
  const note = clean(r.note, REVIEW_LIMITS.note);
  if (note.length > REVIEW_LIMITS.note) return { ok: false, reason: `Keep the note under ${REVIEW_LIMITS.note} characters.` };
  const contact = contactIn(note);
  if (contact) return { ok: false, reason: `Leave contact details out of reviews ("${contact}").` };
  return { ok: true, value: { outcome, tags, note } };
}

/* ── lock-in and presence: the numbers (SPEC 4.1). The SQL functions read them through lift_rule(p_rules, key, default);
   every default in schema.sql equals the value here (a unit test keeps the two in step). ── */
/** LOCK: 90 min between two commitments; requests close 60 min before the start; a session under 120 min away (or a Test
 *  Day) locks you in at once; backing out inside 120 min is late, except in the first 5 min after the lock; running late
 *  from 120 min before, 5/10/15 min, 3 times; check-in from 30 min before to 30 after; 6 requests wait on one session, 5
 *  of mine at a time. GC Δ L22/L23: an account under newAccountHours is new (it can't ask, and newMaxPending new accounts
 *  at most wait on one session); a "Not this time" stops that member requesting the host's sessions for notAgainDays. */
export const LOCK = { sessionMin: 90, requestCloseMin: 60, instantLeadMin: 120, lateCancelMin: 120, graceMin: 5,
  lateFromMin: 120, lateMinutes: [5, 10, 15], lateMax: 3, checkinBeforeMin: 30, checkinAfterMin: 30,
  maxPending: 6, maxMyPending: 5, newAccountHours: 24, newMaxPending: 2, notAgainDays: 7 };
/** ASK: at least 2 h ahead, at most 14 days; it lapses 48 h after asking or 1 h before the start; 5 of mine wait at once;
 *  7 days' cooling-off after a no (not after "Another time"); 2 asks from non-partners at most wait for one person. */
export const ASK = { leadMin: 120, daysAhead: 14, ttlHours: 48, closeMin: 60, maxPending: 5, coolDays: 7, strangerMax: 2 };
/** What an ask can be for: every focus but a Test Day (a Test Day is a group thing, posted on the board). */
export const ASK_FOCUS = FOCUS.filter((f) => f !== TEST_DAY);
/** When an ask lapses (ms): an hour before the start, or 48 hours after it was sent, whichever is first (SPEC 2.0). */
export const askExpires = (startsAt, createdAt) => Math.min(msOfAsk(startsAt) - ASK.closeMin * 60000, msOfAsk(createdAt) + ASK.ttlHours * 3600000);
/** A pending ask whose moment has come (the server writes it expired on the next touch or sweep). */
export const askExpired = (ask, now = new Date()) => !!ask && ask.status === "pending" && msOfAsk(now) >= msOfAsk(ask.expires_at);
const msOfAsk = (x) => (x instanceof Date ? x.getTime() : typeof x === "number" ? x : Date.parse(x));
/**
 * An ask to train (SPEC 4.6): { gym, date, start_min, tz, focus } → { ok: true, value: { gym, gym_id, gym_key, date,
 * start_min, tz, starts_at, focus } } or { ok: false, reason, field }. place: what placeFrom decided for the gym (the server
 * always sends one; then the contact rule is placeFrom's). The lead time and the 14 days are friendly early answers: the
 * database decides again on its own clock.
 */
export function checkAsk(input, now = new Date(), place = null) {
  const s = input || {};
  const gym = place ? String(place.gym) : clean(s.gym, LIMITS.gym);
  if (gym.length < 2) return { ok: false, reason: "Pick a gym.", field: "gym" };
  if (gym.length > LIMITS.gym) return { ok: false, reason: `Keep the gym under ${LIMITS.gym} characters.`, field: "gym" };
  if (!place) {
    const hit = contactIn(gym);
    if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off the board: meet at the gym.`, field: "gym" };
  }
  const focus = String(s.focus ?? "");
  if (!ASK_FOCUS.includes(focus)) return { ok: false, reason: "Pick what you're training.", field: "focus" };
  const date = String(s.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z"))) return { ok: false, reason: "Pick a day.", field: "date" };
  const start = Number(s.start_min);
  if (!Number.isInteger(start) || start < 0 || start > 1439 || start % 5) return { ok: false, reason: "Pick a time.", field: "time" };
  const tz = validTz(s.tz) ? String(s.tz) : "UTC";
  const at = instantIn(date, start, tz).getTime(), n = msOfAsk(now);
  if (at < n + ASK.leadMin * 60000) return { ok: false, reason: "Pick a time at least 2 hours from now.", field: "time" };
  if (at > n + ASK.daysAhead * 864e5) return { ok: false, reason: "Pick a time in the next 14 days.", field: "date" };
  const value = { gym, gym_id: place ? place.gym_id || null : null, gym_key: place ? place.gym_key || "" : "", date, start_min: start, tz, starts_at: new Date(at).toISOString(), focus };
  return { ok: true, value };
}
/** Why a locked partner can't make it (optional chips; never free text between strangers). */
export const CANCEL_REASONS = [
  { id: "sick", name: "Not feeling well" }, { id: "work", name: "Work came up" }, { id: "travel", name: "Can't get there" },
  { id: "injury", name: "Tweaked something" }, { id: "plans", name: "Plans changed" }, { id: "other", name: "Something else" } ];
/** Presence: online for 150 s after the last heartbeat; At the gym 90 min; Need a spotter 45 min; at most 50 people listed;
 *  30 writes a minute (the brake); polled every 30 s on the Feed, 60 s elsewhere; a home gym shows other people's place
 *  only after it has been held 7 days (GC L10). partnerHours: a session we share starting within this many hours. */
export const PRESENCE = { onlineSec: 150, gymMin: 90, spotMin: 45, listMax: 50, beatMax: 30, pollSec: 30, idleSec: 60,
  homeHoldDays: 7, partnerHours: 12, setMax: 20, setWindowMin: 10 };

/** The numbers handed to every SQL function as p_rules. The keys are the ones lift_rule() reads in schema.sql. */
export const lockRules = () => ({ span: LOCK.sessionMin, close: LOCK.requestCloseMin, instant: LOCK.instantLeadMin,
  late_cancel: LOCK.lateCancelMin, grace: LOCK.graceMin, late_from: LOCK.lateFromMin, late_max: LOCK.lateMax,
  checkin_before: LOCK.checkinBeforeMin, checkin_after: LOCK.checkinAfterMin, max_pending: LOCK.maxPending,
  max_my_pending: LOCK.maxMyPending, ask_lead: ASK.leadMin, ask_days: ASK.daysAhead, ask_ttl_h: ASK.ttlHours,
  ask_close: ASK.closeMin, ask_max: ASK.maxPending, ask_cool_d: ASK.coolDays, online_sec: PRESENCE.onlineSec,
  gym_min: PRESENCE.gymMin, spot_min: PRESENCE.spotMin, list_max: PRESENCE.listMax, beat_max: PRESENCE.beatMax,
  new_h: LOCK.newAccountHours, new_max: LOCK.newMaxPending, not_again_d: LOCK.notAgainDays, ask_strangers: ASK.strangerMax });

/* ── time windows for a request and a lock (SPEC 4.2). The same rules as the SQL functions, for the page; the server
   decides on the database clock. ── */
const MIN = 60000;
const msOf = (x) => (x instanceof Date ? x.getTime() : typeof x === "number" ? x : Date.parse(x));
/** Minutes until the start (negative after it). Not rounded. */
export const minsToStart = (startsAt, now = new Date()) => (msOf(startsAt) - msOf(now)) / MIN;
/** Spot me locks you in at once: a Test Day, or less than LOCK.instantLeadMin from posting to the start (lift_post / lift_edit). */
export const isInstant = (focus, startsAt, postedAt) => focus === TEST_DAY || msOf(startsAt) - msOf(postedAt) < LOCK.instantLeadMin * MIN;
/** When a request closes: an hour before the start (ms). */
export const requestCloses = (startsAt) => msOf(startsAt) - LOCK.requestCloseMin * MIN;
/** May someone still ask to join? An instant session until it starts; otherwise until requests close. */
export const requestOpen = (s, now = new Date()) => msOf(now) < (s && s.instant ? msOf(s.starts_at) : requestCloses(s.starts_at));
/** A request whose hour has come, whether or not the row has been rewritten yet (I10). */
export const requestExpired = (row, s, now = new Date()) =>
  !!row && row.status === "requested" && !(s && s.instant) && msOf(now) >= requestCloses(s.starts_at);
/** The one way to read a partner row: "none" | "requested" | "locked" | "declined" | "out". */
export function partnerState(row, s, now = new Date()) {
  if (!row) return "none";
  if (row.status === "locked") return "locked";
  if (row.status === "requested") return requestExpired(row, s, now) ? "out" : "requested";
  if (row.status === "declined") return "declined";
  return "out";
}
/** Why a row is out: "timeout" for a request whose hour came, else its end_code (null while live). */
export const partnerWhy = (row, s, now = new Date()) => (requestExpired(row, s, now) ? "timeout" : (row && row.end_code) || null);
/** May this person ask to join this session again? Not after a "Not this time", a removal by the host, or a late exit. */
export const canAskAgain = (row) => !row || !(row.status === "declined" || row.ended_by === "host" || row.late_cancel);
/** The host's Lock in button mirrors lift_lock: { ok: true } or { ok: false, reason: "started" | "expired" | "full" }. */
export function canLock(row, s, lockedCount, now = new Date()) {
  if (msOf(now) >= msOf(s.starts_at)) return { ok: false, reason: "started" };
  if (!row || row.status !== "requested" || requestExpired(row, s, now)) return { ok: false, reason: "expired" };
  if (lockedCount >= s.partners_wanted) return { ok: false, reason: "full" };
  return { ok: true };
}
/** Would backing out now be late? Before the start, inside LOCK.lateCancelMin, and past the grace after locking. */
export function isLateCancel(startsAt, lockedAt, now = new Date()) {
  const n = msOf(now), t = msOf(startsAt);
  return n < t && n > t - LOCK.lateCancelMin * MIN && n > msOf(lockedAt) + LOCK.graceMin * MIN;
}
/** May the host change the time or place? Only while nobody is locked in. */
export const canMove = (lockedCount) => lockedCount === 0;
/** Two starts too close to be committed to both (less than LOCK.sessionMin apart). */
export const clashes = (a, b) => Math.abs(msOf(a) - msOf(b)) < LOCK.sessionMin * MIN;
/** "in 2 d 4 h" · "in 3 h 05 min" · "in 12 min" · "now" (within a minute either side) · "started 8 min ago". */
export function countdown(startsAt, now = new Date()) {
  const m = minsToStart(startsAt, now);
  if (Math.abs(m) < 1) return "now";
  if (m < 0) {
    const ago = Math.floor(-m);
    return ago < 60 ? `started ${ago} min ago` : `started ${Math.floor(ago / 60)} h ago`;
  }
  const whole = Math.floor(m), d = Math.floor(whole / 1440), h = Math.floor((whole % 1440) / 60), mm = whole % 60;
  if (d >= 1) return `in ${d} d ${h} h`;
  if (h >= 1) return `in ${h} h ${pad(mm)} min`;
  return `in ${mm} min`;
}

/* ── check-in and running late (SPEC 4.3), and the review gate (4.4): the page mirrors lift_checkin / lift_late ── */
/** The check-in window: { opens, closes } (ms), LOCK.checkinBeforeMin before the start to LOCK.checkinAfterMin after. */
export const checkinWindow = (startsAt) => ({ opens: msOf(startsAt) - LOCK.checkinBeforeMin * MIN, closes: msOf(startsAt) + LOCK.checkinAfterMin * MIN });
/** "early" | "open" | "closed". Both ends are inside the window. */
export function canCheckIn(startsAt, now = new Date()) {
  const { opens, closes } = checkinWindow(startsAt), n = msOf(now);
  return n < opens ? "early" : n > closes ? "closed" : "open";
}
/** May I send "Running late"? "early" (before LOCK.lateFromMin) | "closed" (after check-in closes) | "here" | "enough" | "open". */
export function canRunLate(startsAt, checkedIn, sent, now = new Date()) {
  const n = msOf(now), t = msOf(startsAt);
  if (n < t - LOCK.lateFromMin * MIN) return "early";
  if (n > t + LOCK.checkinAfterMin * MIN) return "closed";
  if (checkedIn) return "here";
  if ((Number(sent) || 0) >= LOCK.lateMax) return "enough";
  return "open";
}
/** The Locked in card is drawn from this alone: "ahead" | "soon" | "checkin" | "here" | "both" | "over" (first match). */
export function lockPhase({ starts_at, me_here, all_here }, now = new Date()) {
  const n = msOf(now), t = msOf(starts_at);
  if (n > t + LOCK.checkinAfterMin * MIN) return "over";
  if (me_here && all_here) return "both";
  if (me_here) return "here";
  if (n >= t - LOCK.checkinBeforeMin * MIN) return "checkin";
  if (n >= t - LOCK.lateFromMin * MIN) return "soon";
  return "ahead";
}
/** A review opens at the start when both checked in, otherwise only once check-in has closed (strictly after T + 30), so
 *  nobody is called a no-show while they can still check in; and never past the review window. */
export const reviewReady = (startsAt, bothHere, now = new Date()) =>
  reviewOpen(startsAt, new Date(msOf(now))) && (!!bothHere || msOf(now) > msOf(startsAt) + LOCK.checkinAfterMin * MIN);

/* ── reliability (SPEC 2.4, 4.7; slice LK5). Only the boolean `shows_up` ever reaches another member; the counts stay on
   the server (lifters.rely) and reach moderators only, on a reported member's queue item. ── */
/** Shows up: of the last 20 counted commitments in 180 days, at least 5 kept, 90% or better, with 2 or more partners. */
export const RELY = { days: 180, window: 20, minKept: 5, minRate: 0.9, minPartners: 2 };
/** What the badge means, for the one-line explainer on a profile. */
export const SHOWS_UP_WHY = "Shows up: kept 5 or more locked-in sessions.";

/** One commitment, for one person: "kept" | "no_show" | "late" (count) | "excused" | "unknown" (don't) | "pending".
 *  c = { starts_at, ended: null | { by_me, late }, here, other_here, said: ["great" | "good" | "no_show", ...], partner_ids }
 *  `said`: reviews of this person, only no-shows from partners who checked in (commitsOf filters them). */
export function commitOutcome(c, now = new Date()) {
  if (c.ended) return c.ended.by_me && c.ended.late ? "late" : "excused";
  if (msOf(now) <= msOf(c.starts_at) + LOCK.checkinAfterMin * MIN) return "pending";
  const said = c.said || [];
  if (said.includes("no_show")) return c.here ? "unknown" : "no_show";
  if ((c.here && c.other_here) || said.some((o) => o === "great" || o === "good")) return "kept";
  return "unknown";
}

/** The last RELY.window counted commitments in RELY.days: { kept, late, no_show, counted, partners }. */
export function reliability(list, now = new Date()) {
  const since = msOf(now) - RELY.days * 864e5;
  const counted = (list || []).filter((c) => msOf(c.starts_at) >= since).map((c) => ({ c, o: commitOutcome(c, now) }))
    .filter((x) => x.o === "kept" || x.o === "late" || x.o === "no_show")
    .sort((a, b) => msOf(b.c.starts_at) - msOf(a.c.starts_at)).slice(0, RELY.window);
  const n = (o) => counted.filter((x) => x.o === o).length;
  const partners = new Set(counted.filter((x) => x.o === "kept").flatMap((x) => x.c.partner_ids || [])).size;
  return { kept: n("kept"), late: n("late"), no_show: n("no_show"), counted: counted.length, partners };
}

/** The badge. The only thing about reliability another member can ever learn, and it is only ever good news. */
export const showsUp = (r) => !!r && r.counted > 0 && r.kept >= RELY.minKept && r.kept / r.counted >= RELY.minRate && r.partners >= RELY.minPartners;

/**
 * One member's commitments from plain rows, so the server (refreshRely) and the demo count the same way.
 * data = { sessions: [{ id, host_id, starts_at, status, cancel_code }], partners: lift_partners rows,
 *          checkins: [{ session_id, lifter_id }], reviews: [{ session_id, reviewer_id, subject_id, outcome }] }.
 * A commitment is a partner row of theirs that was ever locked, or a session they hosted that ever had someone locked in.
 * A host's own late exit is a late call-off or a late Remove (their partners' rows say ended_by "host" with late_cancel).
 */
export function commitsOf(id, data = {}) {
  const { sessions = [], partners = [], checkins = [], reviews = [] } = data;
  const here = (sid, who) => checkins.some((c) => c.session_id === sid && c.lifter_id === who);
  const out = [];
  for (const s of sessions) {
    const rows = partners.filter((p) => p.session_id === s.id && p.locked_at);
    const mine = rows.find((p) => p.lifter_id === id), host = !!id && s.host_id === id;
    if (!(host ? rows.length : mine)) continue;
    let ended = null;
    if (host) {
      if (rows.some((p) => p.ended_by === "host" && p.late_cancel)) ended = { by_me: true, late: true };
      else if (s.status === "cancelled") ended = { by_me: s.cancel_code === "host", late: false };
      else if (!rows.some((p) => p.status === "locked")) ended = { by_me: false, late: false };
    } else if (mine.status !== "locked") ended = { by_me: mine.ended_by === "partner", late: !!mine.late_cancel };
    const others = [s.host_id, ...rows.filter((p) => p.status === "locked").map((p) => p.lifter_id)].filter((x) => x && x !== id);
    const said = reviews.filter((r) => r.session_id === s.id && r.subject_id === id && others.includes(r.reviewer_id)
      && (r.outcome !== "no_show" || here(s.id, r.reviewer_id))).map((r) => r.outcome);
    out.push({ starts_at: s.starts_at, ended, here: here(s.id, id), other_here: others.some((o) => here(s.id, o)), said, partner_ids: others });
  }
  return out;
}

/** The member's own line on You (SPEC 5.8): positive only, and never a number once 5 are kept (5 alone isn't enough).
 *  me = { shows_up, kept } where kept is already capped at 5 by the server. */
export function relyLine(me) {
  const m = me || {};
  if (m.shows_up) return "You keep your sessions.";
  const kept = Math.max(0, Math.min(RELY.minKept, Number(m.kept) || 0));
  if (kept === 0) return "Lock in and check in to 5 sessions to earn the Shows up badge.";
  if (kept < RELY.minKept) return `${kept} of 5 sessions kept toward your Shows up badge.`;
  return "Keep locking in and checking in, with more than one partner, to earn the badge.";
}
/** The clause every late-exit warning gains once the badge exists (SPEC 5.3, 5.4). */
export const LATE_BADGE = { cancel: "late cancellations count against your Shows up badge", calloff: "Late call-offs count against your Shows up badge." };
/**
 * The now-bar (SPEC 5.1) from an inbox read: an open check-in I haven't done, else the first thing waiting for my answer,
 * else null. Sent with every pulse (the server's inbox and the demo's, identical), so Feed, Partners and You can show it
 * without reading the whole inbox. { type: "checkin", id, focus, with, starts_at } | { type: "answer", id, focus, with, ask? }
 * (ask: an ask to train, id = the ask's id).
 */
export function nowItem(box, now = new Date()) {
  const b = box || {};
  const open = (b.locked || []).find((l) => !l.me_here && canCheckIn(l.session.starts_at, now) === "open");
  if (open) {
    const ppl = open.people || [];
    return { type: "checkin", id: open.session.id, focus: open.session.focus, with: ppl.length ? `${(ppl[0] || {}).name || "Member"}${ppl.length > 1 ? ` +${ppl.length - 1}` : ""}` : "", starts_at: open.session.starts_at };
  }
  const a = (b.answer || []).find((x) => x.type === "request" || x.type === "ask");
  if (a && a.type === "ask") return { type: "answer", id: a.ask.id, focus: a.ask.focus, with: (a.ask.with || {}).name || "Member", ask: true };
  if (a) return { type: "answer", id: a.session.id, focus: a.session.focus, with: (a.from || {}).name || "Member" };
  return null;
}
/** How many things on the inbox need me: answers waiting plus check-ins open that I haven't done (SPEC 3.3 `todo`). */
export const todoOf = (box, now = new Date()) => ((box && box.answer) || []).length
  + ((box && box.locked) || []).filter((l) => !l.me_here && canCheckIn(l.session.starts_at, now) === "open").length;


/** What a presence row means right now: { status: "off" | "hidden" | "spot" | "gym" | "online", gym, until }. */
export function presenceState(row, now = new Date()) {
  const n = msOf(now);
  if (!row) return { status: "off", gym: "", until: null };
  if (row.hidden) return { status: "hidden", gym: "", until: null };
  if (row.spot_until && msOf(row.spot_until) > n) return { status: "spot", gym: row.gym, until: row.spot_until };
  if (row.gym_until && msOf(row.gym_until) > n) return { status: "gym", gym: row.gym, until: row.gym_until };
  if (row.seen_at && msOf(row.seen_at) > n - PRESENCE.onlineSec * 1000) return { status: "online", gym: "", until: null };
  return { status: "off", gym: "", until: null };
}

export const PRESENCE_SETS = ["online", "gym", "spot", "hidden", "away"];
export const PRESENCE_GYM = "Which gym? Pick it from the list or type its name.";
/** Checks a presence call. set: absent (a heartbeat) or one of PRESENCE_SETS. gym: optional (the stored or home gym is
 *  used); when sent for gym / spot it is trimmed, 2 to 60 characters, no contact details. Which gym it names (listed or
 *  typed) is the server's placeFrom. Returns { ok: true, value: { set, gym } } or { ok: false, reason }. */
export function checkPresence(input) {
  const r = input || {};
  const set = r.set == null || r.set === "" ? null : String(r.set);
  if (set !== null && !PRESENCE_SETS.includes(set)) return { ok: false, reason: "Pick a status." };
  let gym = "";
  if (set === "gym" || set === "spot") {
    gym = clean(r.gym, LIMITS.gym);
    if (gym && gym.length < 2) return { ok: false, reason: PRESENCE_GYM };
    if (gym.length > LIMITS.gym) return { ok: false, reason: `Keep the gym under ${LIMITS.gym} characters.` };
    const hit = gym && contactIn(gym);
    if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off Spot Me: meet at the gym.` };
  }
  return { ok: true, value: { set, gym } };
}

/** May this viewer see where someone is (their gym and until)? Same gym = an equal, non-empty gym key ("id:…" / "tx:…").
 *  viewer = { home_gym_key, home_gym_since, gym_key (my own live status's gym, or "") }; person = { gym, gym_key };
 *  ctx = { connected, partner } (partner: we share a session starting within PRESENCE.partnerHours).
 *  My home gym counts only once I have held it PRESENCE.homeHoldDays (GC L10): otherwise the exact directory would make
 *  "same home gym" a one-tap way to watch one person. My live status counts at once (it is mutual). */
export function placeVisible(viewer, person, ctx = {}, now = new Date()) {
  if (!person || !person.gym || !person.gym_key) return false;
  if (ctx.connected || ctx.partner) return true;
  const v = viewer || {};
  const held = !!v.home_gym_since && msOf(now) - msOf(v.home_gym_since) >= PRESENCE.homeHoldDays * 864e5;
  return [held ? v.home_gym_key : "", v.gym_key].some((k) => !!k && k === person.gym_key);
}

/* ── notices: the in-app line, and its email when email exists (SPEC 3.4, 4.8) ── */

/** Every notice kind, with how its email goes: "now" (quiet hours ignored: it is about a session you're locked into),
 *  "quiet" (held through the member's quiet hours once the cron delivers, LK8), or "never" (in-app only). */
export const NOTICE_KINDS = { request_new: "quiet", joined: "quiet", locked: "quiet", declined: "never", request_closed: "never",
  partner_out: "now", session_off: "now", late: "now", here: "never", ask_new: "quiet", ask_yes: "quiet", ask_no: "never",
  ask_closed: "never", starts_soon: "now", gym_new: "quiet", cleared: "never", msg: "never", keep_new: "never", keep_yes: "never" };
/** Kinds that are never listed in Recently: their own card is the notice. */
export const NOTICE_UNLISTED = ["request_new", "ask_new", "starts_soon", "keep_new"];

const secs = (x) => Math.floor(msOf(x) / 1000);
/** A snapshot of a session for a notice: only what that member could already see. */
const sessionFacts = (s) => (s ? { focus: s.focus ?? "", gym: s.gym ?? "", date: String(s.date ?? "").slice(0, 10), start_min: s.start_min ?? 0, tz: s.tz ?? "UTC" } : {});

/**
 * The rows a function's answer turns into (table 3.4), so the server and the demo can't disagree about who is told what.
 * event: join | lock | decline | cancel | remove | call_off | edit | sweep | release | checkin | late (ctx.others: everyone else committed) | keep (ctx.other; result.now pending | accepted; ctx.shared) | send (ctx.target, first_id, text) | block (ctx.other, asks: the ask rows it closed) | ask (ctx.ask: the new row) | ask_answer (ctx.ask: the row before; ctx.session: the private session on a yes; ctx.code, ctx.back for Another time). result: the function's JSON answer (only
 * an `ok` that isn't `again` tells anyone; release's answer is its list). call_off takes ctx.why: "host" (the default),
 * "account" or "taken_down" (a moderator). ctx = { me (who acted), session (the row), target (lock / decline / remove),
 * requested_at (the target's row, for lock and decline), names: { id: short name }, levels: { id: level }, sessions:
 * { id: row } (for cleared[] and sweep), with (the name of whoever the new lock is with), at (now) }.
 * Returns [{ to, kind, ref, session_id, actor_id, facts }]. facts never hold an email, a contact line or a reliability number.
 */
export function noticesFor(event, result, ctx = {}) {
  const out = [];
  if (!result || (result.code && result.code !== "ok") || result.again) return out;
  const names = ctx.names || {}, at = secs(ctx.at ?? 0), s = ctx.session || null, sid = s ? s.id : null;
  const nameOf = (id) => (id && names[id]) || "Member";
  const add = (to, kind, ref, session, actor, extra = {}) => {
    if (!to) return;
    out.push({ to, kind, ref, session_id: session ? session.id : null, actor_id: actor || null,
      facts: { name: actor ? nameOf(actor) : "", ...sessionFacts(session), ...extra } });
  };
  const closedAll = (session, ids, why) => (ids || []).forEach((id) => add(id, "request_closed", `${session.id}:${id}:${at}:${why}`, session, session.host_id, { why }));
  const cleared = (list) => (list || []).forEach((c) => {
    const x = (ctx.sessions || {})[c.session_id] || (s && s.id === c.session_id ? s : null);
    if (c.kind === "request" && x) add(c.lifter_id, "request_closed", `${x.id}:${c.lifter_id}:${at}:busy`, x, x.host_id, { why: "busy", with: ctx.with || "" });
    if (c.kind === "session" && x) {
      add(c.host_id, "cleared", `${x.id}`, x, null, { with: ctx.with || "" });
      (c.told || []).forEach((id) => add(id, "request_closed", `${x.id}:${id}:${at}:session_off`, x, x.host_id, { why: "session_off" }));
    }
    if (c.kind === "ask") {
      const other = c.busy_id === c.from_id ? c.to_id : c.from_id;
      add(other, "ask_closed", `${c.ask_id}`, null, c.busy_id === c.from_id ? c.from_id : c.to_id, { why: "closed" });
      if (c.busy_id === c.from_id) add(c.from_id, "ask_closed", `${c.ask_id}:busy`, null, null, { why: "busy" });
    }
  });
  if (event === "join" && s) {
    if (result.status === "requested") add(s.host_id, "request_new", `${sid}:${ctx.me}`, s, ctx.me, { level: (ctx.levels || {})[ctx.me] ?? null });
    else add(s.host_id, "joined", `${sid}:${ctx.me}:${at}`, s, ctx.me, { level: (ctx.levels || {})[ctx.me] ?? null, locked: ctx.locked ?? null, wanted: s.partners_wanted ?? null });
    closedAll(s, result.closed, "filled");
    cleared(result.cleared);
  } else if (event === "lock" && s) {
    add(ctx.target, "locked", `${sid}:${ctx.target}:${secs(ctx.requested_at ?? ctx.at ?? 0)}`, s, ctx.me);
    closedAll(s, result.closed, "filled");
    cleared(result.cleared);
  } else if (event === "decline" && s && result.now === "declined") {
    add(ctx.target, "declined", `${sid}:${ctx.target}:${secs(ctx.requested_at ?? ctx.at ?? 0)}`, s, ctx.me);
  } else if (event === "cancel" && s && result.was === "locked") {
    const reason = (CANCEL_REASONS.find((c) => c.id === ctx.reason) || {}).id || null;
    add(result.host_id ?? s.host_id, "partner_out", `${sid}:${ctx.me}:${at}`, s, ctx.me, { reason, private: !!result.private, emptied: !!result.emptied });
  } else if (event === "remove" && s && result.was === "locked") {
    add(ctx.target, "session_off", `${sid}:${ctx.target}`, s, ctx.me, { why: "removed" });
  } else if (event === "call_off" && s) {
    (result.told || []).forEach((t) => (t.was_locked
      ? add(t.lifter_id, "session_off", `${sid}`, s, s.host_id, { why: ctx.why || "host" })
      : add(t.lifter_id, "request_closed", `${sid}:${t.lifter_id}:${at}:session_off`, s, s.host_id, { why: "session_off" })));
  } else if (event === "release") {
    // lift_release (a ban, or an account about to go): ctx.me is that member; their name is snapshotted in each notice now
    (result || []).forEach((c) => {
      const x = (ctx.sessions || {})[c.session_id] || null;
      if (c.kind === "session" && x) (c.told || []).forEach((t) => (t.was_locked
        ? add(t.lifter_id, "session_off", `${x.id}`, x, ctx.me, { why: "account" })
        : add(t.lifter_id, "request_closed", `${x.id}:${t.lifter_id}:${at}:session_off`, x, ctx.me, { why: "session_off" })));
      if (c.kind === "partner" && x && c.was_locked) {
        const priv = x.visibility === "private";
        add(c.host_id, "partner_out", `${x.id}:${ctx.me}:${at}`, x, ctx.me, { reason: null, private: priv, emptied: priv });
      }
      // only the member who sent the ask hears it closed (SPEC A5); an ask the released member sent just goes from its card
      if (c.kind === "ask" && c.other_asked) add(c.other_id, "ask_closed", `${c.ask_id}`, null, ctx.me, { why: "closed" });
    });
  } else if (event === "checkin" && s) {
    // lift_checkin (LK4): everyone else committed to the session (ctx.others) hears it once ("{Name} is here.", in-app only)
    (ctx.others || []).forEach((id) => { if (id !== ctx.me) add(id, "here", `${sid}:${ctx.me}`, s, ctx.me); });
  } else if (event === "late" && s) {
    // lift_late: one notice per note sent (up to three), so an update is heard; the minutes ride in facts
    (ctx.others || []).forEach((id) => { if (id !== ctx.me) add(id, "late", `${sid}:${ctx.me}:${result.sent}`, s, ctx.me, { minutes: result.minutes }); });
  } else if (event === "send") {
    // a chat message (G6): one notice per unread run, keyed by the run's first unread message; in-app only
    const text = String(ctx.text ?? "");
    add(ctx.target, "msg", `${ctx.me}:${ctx.target}:${ctx.first_id}`, null, ctx.me, { text: text.length > 60 ? text.slice(0, 59).trimEnd() + "…" : text });
  } else if (event === "block") {
    // lift_block (G6): what it released is told as an ordinary removal or "can't make it", never late, never a block.
    // No actor: the blocked member's lists drop everything a blocked actor wrote, and these lines must still show; the
    // name rides in facts so the sentence reads the same, and the blocker's id never reaches them.
    const other = ctx.other, name = nameOf(ctx.me);
    (result.released || []).forEach((c) => {
      const x = (ctx.sessions || {})[c.session_id] || null;
      if (!x || !c.was_locked) return;
      const priv = x.visibility === "private";
      if (c.lifter_id === other) add(other, "session_off", `${x.id}:${other}`, x, null, { name, why: "removed" });
      else if (c.host_id === other) add(other, "partner_out", `${x.id}:${ctx.me}:${at}`, x, null, { name, reason: null, private: priv, emptied: priv });
    });
    (ctx.asks || []).forEach((a) => add(other, "ask_closed", `${a.id}`, null, null, { name, why: a.from_id === ctx.me ? "withdrawn" : "closed" }));
  } else if (event === "ask" && ctx.ask) {
    // an ask to train (LK7): the person asked hears it once (its card is the notice; the email is "quiet")
    const a = ctx.ask;
    out.push({ to: a.to_id, kind: "ask_new", ref: `${result.id ?? a.id}`, session_id: null, actor_id: ctx.me || null,
      facts: { name: nameOf(ctx.me), ...sessionFacts(a), level: (ctx.levels || {})[ctx.me] ?? null } });
  } else if (event === "ask_answer" && ctx.ask) {
    // yes: the asker hears it, with the new private session (ctx.session); no: "can't do that one" (in-app only), or for
    // Another time "can't do that time" (and, when the ask back went out, "and asked you back"); withdrawn: the person asked
    const a = ctx.ask;
    if (result.status === "accepted") {
      add(a.from_id, "ask_yes", `${a.id}`, s || null, a.to_id);
      if (!s) out[out.length - 1].facts = { ...out[out.length - 1].facts, ...sessionFacts(a) };
      cleared(result.cleared);
    } else if (result.status === "declined") {
      out.push({ to: a.from_id, kind: "ask_no", ref: `${a.id}`, session_id: null, actor_id: a.to_id,
        facts: { name: nameOf(a.to_id), ...sessionFacts(a), ...(ctx.code === "another_time" ? { why: "another_time", back: !!ctx.back } : {}) } });
    } else if (result.status === "withdrawn") {
      add(a.to_id, "ask_closed", `${a.id}`, null, a.from_id, { why: "withdrawn" });
    }
  } else if (event === "keep") {
    // keep as partner (G7): an offer is a card for the other (keep_new, ctx.shared: the session we trained); a yes tells
    // both "You and {name} are partners now." (keep_yes). In-app only, never emailed (scan #84: no email to replay)
    const other = ctx.other, pair = [ctx.me, other].sort().join(":");
    if (result.now === "pending") add(other, "keep_new", `${pair}:${at}`, null, ctx.me, sessionFacts(ctx.shared));
    else if (result.now === "accepted") { add(other, "keep_yes", `${pair}:${at}`, null, ctx.me); add(ctx.me, "keep_yes", `${pair}:${at}`, null, other); }
  } else if (event === "edit" && s) {
    closedAll(s, result.closed, result.why || "moved");
  } else if (event === "alert" && s) {
    // a new session at my gym (LK8, SPEC 3.5): one a day per gym, on my own calendar day (the session's while my zone is
    // unknown). ctx.to: [{ id, tz }] already through wantsAlert. The host's name and level; never the note
    const day = (tz) => ymdIn(new Date(at * 1000), validTz(tz) ? tz : validTz(s.tz) ? s.tz : "UTC");
    (ctx.to || []).forEach((m) => add(m.id, "gym_new", `${s.gym_key}:${day(m.tz)}`, s, s.host_id, { level: (ctx.levels || {})[s.host_id] ?? null }));
  } else if (event === "soon" && s) {
    // starts_soon (the cron): the host and the people locked in, once per person per start time (a moved session reminds
    // again, scan #35/#74). host: am I hosting; with: the others' short names; waiting: requests still open (the host only)
    const ids = [s.host_id, ...(ctx.locked || [])].filter(Boolean);
    ids.forEach((id) => add(id, "starts_soon", `${sid}:${secs(s.starts_at)}`, s, s.host_id, {
      host: id === s.host_id, with: ids.filter((x) => x !== id).map(nameOf).join(", "), waiting: id === s.host_id ? (ctx.waiting || 0) : 0 }));
  } else if (event === "sweep") {
    (result.requests || []).forEach((r) => { const x = (ctx.sessions || {})[r.session_id]; if (x) add(r.lifter_id, "request_closed", `${x.id}:${r.lifter_id}:${at}:timeout`, x, x.host_id, { why: "timeout" }); });
    (result.asks || []).forEach((a) => add(a.from_id, "ask_closed", `${a.id}`, null, a.to_id, { why: "expired" }));
  }
  return out;
}

const tail = (near) => (near > 0 ? ` ${near} more near your level.` : "");
/** The line in Recently, from a notice's kind and facts (exact text in SPEC 3.4 and 2.1). near: other sessions near my
 *  level on the board (0 drops the "4 more near your level" tail). "" for kinds whose own card is the notice. */
export function noticeLine(n, near = 0, now = new Date()) {
  const f = (n && n.facts) || {};
  return lineOf(n, near, f.date ? whenLabel(f.date, f.start_min ?? 0, now, f.tz || "UTC") : "");
}
function lineOf(n, near, when) {
  const f = (n && n.facts) || {}, name = f.name || "Member";
  const reason = (CANCEL_REASONS.find((c) => c.id === f.reason) || {}).name;
  switch (n && n.kind) {
    case "joined": return `${name} joined your ${f.focus} session.`;
    case "locked": return `${name} locked you in · ${f.focus} · ${when}.`;
    case "declined": return `${name} went with someone else this time.${tail(near)}`;
    case "request_closed":
      if (f.why === "timeout") return `${name} didn't answer in time for ${when}.${tail(near)}`;
      if (f.why === "filled") return `That spot went to someone else.${tail(near)}`;
      if (f.why === "moved") return `${name} moved the session to ${when}. Ask again if that works.`;
      if (f.why === "session_off") return `${name} called off ${when}.`;
      if (f.why === "busy") return f.with ? `Closed: you're locked in with ${f.with} at that time.` : "Closed: you're locked in at that time.";
      return "";
    case "partner_out": return `${name} can't make it${reason ? ` · ${reason}` : ""}. ${f.private || f.emptied ? "That session is off." : "The spot is open again."}`;
    case "session_off":
      if (f.why === "removed") return `You're no longer in ${name}'s session · ${when}.`;
      // the host's account closed or was stopped, or a moderator took the session down: nobody "called it off"
      if (f.why === "account" || f.why === "taken_down") return `${f.focus} with ${name} · ${when} is off.${tail(near)}`;
      return `${name} called off ${f.focus} · ${when}.${tail(near)}`;
    case "late": return `${name} is running ${f.minutes} min late.`;
    case "here": return `${name} is here.`;
    case "ask_yes": return `${name} said yes. You're locked in · ${when}.`;
    case "ask_no": return f.why === "another_time" ? (f.back ? `${name} can't do that time and asked you back.` : `${name} can't do that time.`) : `${name} can't do that one.`;
    case "ask_closed": return f.why === "withdrawn" ? `${name} took back the ask.` : f.why === "busy" ? "Closed: you're locked in at that time." : `Your ask to ${name} closed.`;
    case "gym_new": return `New at ${f.gym}: ${name} · ${f.focus} · ${when}.`;
    case "cleared": return `Your ${when} post came down because you're locked in${f.with ? ` with ${f.with}` : ""} then.`;
    case "msg": return f.text ? `${name}: ${f.text}` : `${name} sent you a message.`;
    case "keep_yes": return `You and ${name} are partners now.`;
    default: return "";   // request_new, ask_new, starts_soon, keep_new: their card is the notice
  }
}

/** A notice's email: { subject, line, policy }. policy "never" means in-app only. */
export function noticeEmail(n) {
  const f = (n && n.facts) || {}, name = f.name || "Member", kind = n && n.kind;
  const policy = NOTICE_KINDS[kind] || "never";
  // always the date and the gym's zone: an email is read later, and maybe somewhere else (scan #40, KNOWN #16)
  const when = f.date ? whenFull(f.date, f.start_min ?? 0, f.tz || "UTC") : "";
  const stop = (t) => (t.endsWith(".") ? t : t + ".");   // "Hosted by Hana K." never gets a second full stop
  const waiting = f.waiting > 0 ? ` ${f.waiting} ${f.waiting === 1 ? "person is" : "people are"} waiting for your answer.` : "";
  const lv = f.level ? ` (${(levelById(f.level) || {}).name || f.level})` : "";
  const subjects = {
    request_new: [`${name} wants to join your ${f.focus} session`, `${name}${lv} asked to join ${f.focus} · ${when} · ${f.gym}. Lock them in or pass before requests close, an hour before the start.`],
    joined: [`${name} joined your ${f.focus} session`, `${name}${lv} joined ${f.focus} · ${when} · ${f.gym}.${f.locked != null && f.wanted != null ? ` ${f.locked}/${f.wanted} locked in.` : ""}`],
    locked: [`Locked in: ${f.focus} with ${name}, ${when}`, `${name} locked you in for ${f.focus} · ${when} · ${f.gym}. Check in from 30 minutes before.`],
    partner_out: [`${name} can't make ${f.focus}, ${when}`, lineOf(n, 0, when)],
    session_off: [f.why === "removed" ? `Session off: ${f.focus}, ${when}` : `Session off: ${f.focus} with ${name}`, lineOf(n, 0, when)],
    late: [`${name} is running ${f.minutes} min late`, `${name} says ${f.minutes} minutes late for ${f.focus} · ${when} · ${f.gym}.`],
    ask_new: [`${name} asked you to train`, `${f.focus} · ${when} · ${f.gym}. Say yes and you're both locked in.`],
    ask_yes: [`Locked in: ${f.focus} with ${name}, ${when}`, `${name} said yes to ${f.focus} · ${when} · ${f.gym}. Check in from 30 minutes before.`],
    starts_soon: [`Lifting ${when}: ${f.focus} at ${f.gym}`, `${f.focus} · ${when} · ${f.gym}. ${stop(f.host ? "You're hosting" : `Hosted by ${name}`)}${f.with ? ` ${stop(`Lifting with: ${f.with}`)}` : ""} Check in from 30 minutes before.${waiting}`],
    gym_new: [`New at ${f.gym}: ${f.focus}, ${when}`, `${name}${lv} posted ${f.focus} · ${when}.`],
  };
  const [subject, line] = policy === "never" || !subjects[kind] ? ["", ""] : subjects[kind];
  return { subject, line, policy: subject ? policy : "never" };
}

/**
 * What happens to a notice's email for this member right now (SPEC 3.4): "send", "held" (a quiet kind inside their quiet
 * hours: the cron sends it once they end), or "none" (in-app only: the kind is never emailed, no address, or emails off).
 * m: { email, email_ok, tz, quiet_start, quiet_end }.
 */
export function mailPlan(n, m, now = new Date()) {
  const policy = noticeEmail(n).policy;
  if (policy === "never" || !m || !m.email || m.email_ok === false) return "none";
  const start = Number.isInteger(m.quiet_start) ? m.quiet_start : 1320, end = Number.isInteger(m.quiet_end) ? m.quiet_end : 420;
  return policy === "quiet" && inQuietHours(now, m.tz, start, end) ? "held" : "send";
}

/* ── alerts for new sessions at my gym (SPEC 3.5, GC Δ L9; the cron in spotme-reminders, and the demo's sample post) ── */
/** A post alerts from 10 to 70 minutes after it went up (one taken down at once alerts nobody), from a host whose account
 *  is a day old, to at most 200 members (the oldest first). */
export const ALERT = { fromMin: 10, toMin: 70, hostHours: 24, max: 200 };
/** Does this member hear about this session? Alerts on, same gym (equal, non-empty gym_key: two branches never match),
 *  not banned, not the host, a level within one step (a member with no level yet isn't held back by it), and able to
 *  join its group (sex is read on the server only). Blocks are checked by the caller. */
export const wantsAlert = (m, s) => !!m && !!s && m.alerts_on === true && !m.banned_at && !m.banned && m.id !== s.host_id
  && !!s.gym_key && m.home_gym_key === s.gym_key && (!m.level || isNear(s.level, m.level)) && canJoinOpenTo(s.open_to, m.sex ?? null);

/** The Sessions badge: a number while something needs my answer ("9+" past nine), else a dot for unread news. */
export function inboxBadge(counts) {
  const todo = Math.max(0, Number((counts || {}).todo) || 0), news = Math.max(0, Number((counts || {}).news) || 0);
  if (todo > 0) return { text: todo > 9 ? "9+" : String(todo), dot: false, label: `${todo} ${todo === 1 ? "thing needs" : "things need"} your answer` };
  return { text: "", dot: news > 0, label: news > 0 ? "New in Sessions" : "" };
}

/** The one coral button on Sessions (SPEC 5.3), first match: an open check-in I haven't done → the first thing waiting
 *  for my answer → the first review → "post". Returns { type: "checkin" | "answer" | "review" | "post", id }. */
export function primaryOf(inbox, reviews, now = new Date()) {
  const n = msOf(now), box = inbox || {};
  const open = (box.locked || []).find((l) => {
    const t = msOf(l.session.starts_at);
    return !l.me_here && n >= t - LOCK.checkinBeforeMin * MIN && n <= t + LOCK.checkinAfterMin * MIN;
  });
  if (open) return { type: "checkin", id: open.session.id };
  const first = (box.answer || [])[0];
  if (first) return { type: "answer", id: first.type === "ask" ? first.ask.id : first.type === "request" ? first.session.id : (first.from || {}).id };
  const r = (reviews || [])[0];
  if (r) return { type: "review", id: r.session ? r.session.id : null };
  return { type: "post", id: null };
}

/** Repost (SPEC 5.3, D41): my last board post again, on the first day from today (the gym's clock) to today + 7 on which its
 *  time is at least LOCK.instantLeadMin + 15 = 135 minutes away, so it posts as a normal request session and never by
 *  accident an instant one. Null when there is no last post, or it was a Test Day. The server's post rules decide the rest. */
export const REPOST_LEAD_MIN = LOCK.instantLeadMin + 15;
export function repostOf(last, now = new Date(), tz) {
  if (!last || typeof last !== "object" || last.focus === TEST_DAY || !Number.isInteger(last.start_min)) return null;
  const zone = validTz(tz) ? tz : validTz(last.tz) ? last.tz : "UTC";
  const n = msOf(now), today = ymdIn(new Date(n), zone);
  for (let i = 0; i <= 7; i++) {
    const date = ymdAdd(today, i);
    if (instantIn(date, last.start_min, zone).getTime() - n >= REPOST_LEAD_MIN * MIN) {
      return { gym: last.gym, gym_id: last.gym_id || null, date, start_min: last.start_min, tz: zone, focus: last.focus, level: last.level,
        partners_wanted: last.partners_wanted, note: last.note || "", open_to: last.open_to || "everyone" };
    }
  }
  return null;
}
const ymdAdd = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* ── session chat and blocks (GYMS_CONNECT_SPEC 1 and 6, slice G6) ──
   A chat between a host and one person locked into that host's session opens with the lock and closes 3 hours after the
   start, or at once when the lock ends or either blocks the other. Quick replies first: typing opens once the other person
   has sent something. Partners (an accepted connection) keep today's open thread. */
export const CHAT = { sessionAfterMin: 180, sessionMax: 200, partnerMax: 500, runMax: 3, perChat: 30, readDays: 30 };
/** The six quick replies. The server writes a message's text from its id, so a quick reply is never typed words. */
export const QUICK = { on_way: "On my way.", here_where: "I'm here. Where are you?", front_desk: "Meet at the front desk.",
  squat_racks: "Meet by the squat racks.", see_you: "Sounds good. See you there.", thanks: "Thanks for the session." };
/** A quick reply's sentence, or undefined for anything that isn't one of the six. */
export const quickText = (id) => (typeof id === "string" && Object.prototype.hasOwnProperty.call(QUICK, id) ? QUICK[id] : undefined);
export const CHAT_CLOSED = "This chat is closed.";
export const CHAT_GONE = "That member isn't here.";

/**
 * The session two people share a chat in (pure; the server and the demo feed it the rows they read).
 * sessions: rows ({ id, host_id, status, hidden_at, cancel_code, starts_at }); partners: rows ({ session_id, lifter_id,
 * status, locked_at }). A chat exists between a host and a person who was locked into that host's session (never between
 * two partners of the same host). Returns { session, live } for the live one (the lock still on, the session open and not
 * hidden, before T + 3 h), else the newest one still readable (T + 3 h + 30 days), else null.
 */
export function chatSession(sessions, partners, a, b, now = new Date()) {
  const n = msOf(now), after = CHAT.sessionAfterMin * MIN, keep = CHAT.readDays * 864e5;
  const found = [];
  for (const p of partners || []) {
    if (p.locked_at == null || (p.lifter_id !== a && p.lifter_id !== b)) continue;
    const s = (sessions || []).find((x) => x.id === p.session_id);
    if (!s || s.host_id == null || s.host_id === p.lifter_id || (s.host_id !== a && s.host_id !== b)) continue;
    const T = msOf(s.starts_at);
    const live = p.status === "locked" && s.status === "open" && s.hidden_at == null && s.cancel_code !== "removed" && n < T + after;
    if (live || n < T + after + keep) found.push({ session: s, live, T });
  }
  found.sort((x, y) => Number(y.live) - Number(x.live) || y.T - x.T);
  return found[0] ? { session: found[0].session, live: found[0].live } : null;
}

/**
 * Session chats still open after the Locked in card has left Sessions (T + 30 min to T + 3 h, G6): [{ session, other }],
 * the latest start first, so Sessions keeps a Message line for as long as the chat itself is open. The pairs chatSession()
 * opens (host and a locked partner, the session open, not hidden, not removed); me: my id.
 */
export function chatsAfterCard(sessions, partners, me, now = new Date()) {
  const n = msOf(now), out = [];
  for (const s of sessions || []) {
    if (!s || s.status !== "open" || s.hidden_at != null || s.hidden || s.cancel_code === "removed" || s.host_id == null) continue;
    const T = msOf(s.starts_at);
    if (!(n > T + LOCK.checkinAfterMin * MIN && n < T + CHAT.sessionAfterMin * MIN)) continue;
    for (const p of partners || []) {
      if (p.session_id !== s.id || p.status !== "locked" || p.locked_at == null || p.lifter_id === s.host_id) continue;
      if (s.host_id === me) out.push({ session: s, other: p.lifter_id });
      else if (p.lifter_id === me) out.push({ session: s, other: s.host_id });
    }
  }
  return out.sort((a, b) => msOf(b.session.starts_at) - msOf(a.session.starts_at));
}

/**
 * What a chat allows right now: { mode: "partner" | "session" | "closed", can_type, wait, full, closes_at }.
 * partner: an accepted connection; session: chatSession()'s answer (or null); blocked: either blocked the other;
 * msgs: this chat's messages ({ sender_id } or the demo's { from }); me, other: the two ids.
 * In a session chat I can type once the other has sent me something; 3 of mine in a row without an answer is `wait`,
 * 30 of mine in the chat is `full`. Partners type freely (their limit is per hour, on the server).
 */
export function chatState({ partner = false, session = null, blocked = false, msgs = [], me, other, now = new Date() } = {}) {
  const closed = { mode: "closed", can_type: false, wait: false, full: false, closes_at: null };
  if (blocked) return closed;
  if (partner) return { mode: "partner", can_type: true, wait: false, full: false, closes_at: null };
  if (!session || !session.live) return closed;
  const T = msOf(session.session ? session.session.starts_at : session.starts_at), closes = T + CHAT.sessionAfterMin * MIN;
  if (msOf(now) >= closes) return closed;
  const by = (m) => m.sender_id ?? m.from;
  let run = 0, mine = 0, theirs = 0;
  for (const m of msgs || []) {
    if (by(m) === me) { run++; mine++; } else if (by(m) === other) { run = 0; theirs++; }
  }
  return { mode: "session", can_type: theirs > 0, wait: run >= CHAT.runMax, full: mine >= CHAT.perChat, closes_at: new Date(closes).toISOString() };
}

/* ── keep as partner (GYMS_CONNECT_SPEC 5 and 6, slice G7) ──
   After training together, either can offer to keep the other as a partner; the other answers Keep or Not now. One offer
   per shared session: an answered one (or a partnership that ended) opens again only after they train together again. */
export const KEEP_NOT_TRAINED = "You can keep someone as a partner after you've trained together.";
export const KEEP_ANSWERED = "That's been answered. Train together again to offer again.";
/**
 * The newest session two people both committed to (the host or a locked partner) that has started, is not called off or
 * hidden, with no no_show review between them for it; null when there is none (pure; the server and the demo feed it rows).
 * sessions: { id, host_id, status, hidden_at | hidden, starts_at }; partners: { session_id, lifter_id, status };
 * reviews: { session_id, reviewer_id | from, subject_id | about, outcome }.
 */
export function sharedSession(sessions, partners, reviews, a, b, now = new Date()) {
  if (!a || !b || a === b) return null;
  const n = msOf(now);
  const locked = (sid, id) => (partners || []).some((p) => p.session_id === sid && p.lifter_id === id && p.status === "locked");
  const inIt = (s, id) => (s.host_id != null && s.host_id === id) || locked(s.id, id);
  const noShow = (sid) => (reviews || []).some((r) => r.session_id === sid && r.outcome === "no_show"
    && [r.reviewer_id ?? r.from, r.subject_id ?? r.about].sort().join() === [a, b].sort().join());
  let best = null;
  for (const s of sessions || []) {
    if (!s || s.status === "cancelled" || s.hidden_at != null || s.hidden) continue;
    const T = msOf(s.starts_at);
    if (!(T <= n) || !inIt(s, a) || !inIt(s, b) || noShow(s.id)) continue;
    if (!best || T > msOf(best.starts_at)) best = s;
  }
  return best;
}
/**
 * What `keep` does with the pair's connection row ({ requester_id | from, addressee_id | to, status, session_id }) for me,
 * given sharedSession()'s answer: "again" (already partners, or my offer waits) · "not_trained" · "insert" (no row) ·
 * "accept" (their offer, or their old request, waits) · "reuse" (a closed row, and we trained again since) · "answered".
 */
export function keepNext(row, me, shared) {
  const from = row ? row.requester_id ?? row.from : null;
  if (row && row.status === "accepted") return "again";
  if (row && row.status === "pending" && from === me) return "again";
  if (!shared) return "not_trained";
  if (!row) return "insert";
  if (row.status === "pending") return "accept";
  return row.session_id && row.session_id === shared.id ? "answered" : "reuse";
}
/** may I offer to keep them (the profile's and the review's coral): an offer would go out now */
export const canKeep = (next) => next === "insert" || next === "reuse";
