// Spot Me: the gym photo portfolio on the server (slice PHOTO). The rules are in photo-rules.js (shared with the page);
// this file holds what only the server does: storage, the image screen, and what a refusal sets off.
//
//   Storage (schema.sql): two private buckets. An upload lands in `photos-quarantine`; only a photo the screen passed is
//   copied to `photos`. Nobody reads either bucket directly: answers carry signed links that last an hour, made here.
//   The screen: AWS Rekognition DetectModerationLabels, signed with SigV4 from the function secrets AWS_ACCESS_KEY_ID,
//   AWS_SECRET_ACCESS_KEY and AWS_REGION (default us-west-2). No key, a timeout, an error or a garbled answer: the photo
//   stays pending in quarantine (never published unscreened), and the 10-minute cron asks again (spotme-reminders, step 9).
//   A refusal: the image is deleted at once; the row stays (status refused, no image) so the 24-hour counts hold. The
//   third in 24 hours pauses uploads (photoPause) and puts the member in the moderators' queue (an automatic photo report)
//   and their email.

// deno-lint-ignore-file no-explicit-any
import { PHOTO, photoAlt, photoVerdict } from "./photo-rules.js";
import { shortName } from "./levels.js";
import { nowDate, nowIso, nowMs } from "./clock.ts";
import { page, para, sendEmail, site } from "./mail.ts";

export const QUARANTINE = "photos-quarantine";
export const SHOWN = "photos";
export const AUTO_PHOTO_REASON = "Photos refused by the screen";
const LINK_SEC = 3600;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
async function hmac(key: Uint8Array, s: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
/** AWS Signature Version 4 headers for one request (no query string). Exported for its test (AWS's get-vanilla example). */
export async function sigV4(o: { method: string; host: string; path: string; body: string; headers: Record<string, string>; region: string; service: string; id: string; secret: string; at: Date }) {
  const amz = o.at.toISOString().replace(/[:-]|\.\d{3}/g, ""), day = amz.slice(0, 8);
  const h: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...o.headers, host: o.host, "x-amz-date": amz })) h[k.toLowerCase()] = String(v).trim();
  const names = Object.keys(h).sort();
  const canon = [o.method, o.path, "", names.map((n) => `${n}:${h[n]}\n`).join(""), names.join(";"), await sha(o.body)].join("\n");
  const scope = `${day}/${o.region}/${o.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amz, scope, await sha(canon)].join("\n");
  let k = await hmac(enc.encode("AWS4" + o.secret), day);
  k = await hmac(k, o.region); k = await hmac(k, o.service); k = await hmac(k, "aws4_request");
  const sig = hex(await hmac(k, toSign));
  const out: Record<string, string> = { ...o.headers, "x-amz-date": amz };
  out.Authorization = `AWS4-HMAC-SHA256 Credential=${o.id}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`;
  return out;
}
const b64 = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
/** base64 → bytes, or null when it isn't base64. */
export function fromB64(s: string): Uint8Array | null {
  try { const bin = atob(s.replace(/^data:image\/jpeg;base64,/, "")); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  catch (_e) { return null; }
}

/** The provider's answer about one image, or null when it can't answer (no key, down, slow, an error). */
export async function askProvider(bytes: Uint8Array): Promise<any | null> {
  const id = Deno.env.get("AWS_ACCESS_KEY_ID"), secret = Deno.env.get("AWS_SECRET_ACCESS_KEY");
  if (!id || !secret) return null;
  const region = Deno.env.get("AWS_REGION") || "us-west-2", host = `rekognition.${region}.amazonaws.com`;
  const body = JSON.stringify({ Image: { Bytes: b64(bytes) }, MinConfidence: 50 });
  const headers = await sigV4({ method: "POST", host, path: "/", body, region, service: "rekognition", id, secret, at: nowDate(),
    headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": "RekognitionService.DetectModerationLabels" } });
  try {
    const res = await fetch(`https://${host}/`, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
    if (!res.ok) { console.error("screen", res.status); return null; }
    return await res.json();
  } catch (e) { console.error("screen", String(e)); return null; }
}

/** Screen one pending photo: passed → copied to the shown bucket, live; refused → image deleted, refused; no answer →
 *  stays pending (tries + 1). bytes: the image when the caller already has it, else it is read from quarantine. */
export async function screenPhoto(db: any, row: any, bytes?: Uint8Array): Promise<"live" | "refused" | "pending"> {
  let img = bytes;
  if (!img) {
    const { data, error } = await db.storage.from(QUARANTINE).download(row.path);
    if (error || !data) { console.error("screen read", error); return "pending"; }
    img = new Uint8Array(await data.arrayBuffer());
  }
  const v = photoVerdict(await askProvider(img!));
  if (v.verdict === "pending") {
    await db.from("lift_photos").update({ tries: (Number(row.tries) || 0) + 1 }).eq("id", row.id);
    return "pending";
  }
  if (v.verdict === "refuse") {
    await db.storage.from(QUARANTINE).remove([row.path]);
    await db.from("lift_photos").update({ status: "refused", verdict: v.label.slice(0, 80), screened_at: nowIso() }).eq("id", row.id);
    return "refused";
  }
  const up = await db.storage.from(SHOWN).upload(row.path, img, { contentType: "image/jpeg", upsert: true });
  if (up.error) { console.error("screen copy", up.error); return "pending"; }
  await db.storage.from(QUARANTINE).remove([row.path]);
  await db.from("lift_photos").update({ status: "live", screened_at: nowIso() }).eq("id", row.id);
  return "live";
}

/** After a refusal: the third in 24 hours puts the member in front of a moderator (once per pause) and emails them. */
export async function afterRefusal(db: any, lifterId: string, photoId: string): Promise<boolean> {
  const since = new Date(nowMs() - PHOTO.windowHours * 36e5).toISOString();
  const { data: refused } = await db.from("lift_photos").select("id").eq("lifter_id", lifterId).eq("status", "refused").gte("created_at", since);
  if ((refused ?? []).length !== PHOTO.refusals) return false;
  const details = `${PHOTO.refusals} photos refused by the nudity screen in ${PHOTO.windowHours} hours. Uploads are paused for ${PHOTO.pauseHours} hours. Added automatically.`;
  const { error } = await db.from("lift_reports").insert({ reporter_id: lifterId, subject_type: "photo", subject_id: photoId, reason: AUTO_PHOTO_REASON, details });
  if (error && error.code !== "23505") console.error("photo auto report", error);
  const { data: who } = await db.from("lifters").select("display_name").eq("id", lifterId).maybeSingle();
  const mod = Deno.env.get("MODERATOR_EMAIL");
  if (mod) await sendEmail(mod, "Photos refused: uploads paused", page("Photo uploads paused",
    para(`${shortName(who?.display_name)} had ${PHOTO.refusals} photos refused by the nudity screen in ${PHOTO.windowHours} hours. Their uploads are paused for ${PHOTO.pauseHours} hours.`) +
    para("The refused images were deleted. Decide in the Moderate tab on Spot Me."), site() ? { href: `${site()}/#mod`, label: "Open the queue" } : undefined));
  return true;
}

/** Signed links (an hour) for rows: shown photos from the shown bucket, pending ones (their owner only) from quarantine. */
export async function photoLinks(db: any, rows: any[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const [bucket, list] of [[SHOWN, rows.filter((r) => r.status === "live")], [QUARANTINE, rows.filter((r) => r.status === "pending")]] as [string, any[]][]) {
    if (!list.length) continue;
    const { data, error } = await db.storage.from(bucket).createSignedUrls(list.map((r) => r.path), LINK_SEC);
    if (error) { console.error("photo links", error); continue; }
    for (const x of data ?? []) if (x?.signedUrl && x.path) out.set(x.path, x.signedUrl);
  }
  return out;
}
/** A photo as answers send it. self: the owner also sees pending and hidden ones, marked. */
export function photoView(r: any, url: string, self: boolean) {
  return { id: r.id, url: url || "", stamp: r.stamp, place: r.place, at: r.taken_at, alt: photoAlt(r.place, r.taken_at), w: r.w ?? null, h: r.h ?? null,
    ...(self ? { status: r.status, hidden: !!r.hidden_at } : {}) };
}
/** Remove a photo's image from both buckets (its row is the caller's). */
export async function dropImage(db: any, paths: string[]) {
  if (!paths.length) return;
  await db.storage.from(SHOWN).remove(paths);
  await db.storage.from(QUARANTINE).remove(paths);
}
