/* Photos on Supabase Storage (API.md section 7).

     const files = makeFiles(env, { fetch });       // null when no storage is set
     await files.put(path, bytes, type) -> { path }
     await files.url(path) -> an address that shows it, or null when it is not there
     await files.copy(from, to) -> { path }
     await files.remove(path)                       a file that is not there is fine

   env needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. That key opens the whole
   project, so it stays inside this function: it is never on ctx, in an address, in
   an error or in a log.

   Two buckets, made in the go-live steps (README.md):
     core-private   photos in the client book. An address works for five minutes.
     core-public    photos a client agreed to show. Anyone can open them.
   Which one a file is in follows from its path: "gallery/..." is public and
   everything else is private, so a caller can not get it wrong. The operations make
   every path; this file still refuses one that is not plain letters, digits, dashes
   and one folder.

   Plain fetch. The addresses were checked against the source of
   @supabase/storage-js 2.121.0. Failures throw { code: "files", status } with no
   path and nothing of what the storage said. */

const PRIVATE_BUCKET = "core-private";
const PUBLIC_BUCKET = "core-public";
const PUBLIC_FOLDER = "gallery/";
const SIGNED_SECONDS = 300;
const TIMEOUT_MS = 20 * 1000;

const PATH_SHAPE = /^[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$/;
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function failure(message, status) {
  const err = new Error("files: " + message);
  err.code = "files";
  err.status = status || 0;
  return err;
}

function checked(path) {
  if (typeof path !== "string" || !PATH_SHAPE.test(path)) throw failure("that is not a path of a photo", 400);
  return path;
}

const bucketOf = (path) => (path.startsWith(PUBLIC_FOLDER) ? PUBLIC_BUCKET : PRIVATE_BUCKET);

/* Storage says "not found" with a 404, or with a 400 whose body holds the 404. */
function isMissing(answer) {
  return answer.status === 404 || (answer.status === 400 && Boolean(answer.body) && String(answer.body.statusCode) === "404");
}

export function makeFiles(env, options = {}) {
  const settings = env || {};
  const key = settings.SUPABASE_SERVICE_ROLE_KEY;
  if (!settings.SUPABASE_URL || !key) return null;
  const send = options.fetch || ((url, request) => globalThis.fetch(url, request));
  const base = String(settings.SUPABASE_URL).replace(/\/+$/, "") + "/storage/v1";

  async function ask(method, place, body, headers) {
    let response;
    try {
      response = await send(base + place, {
        // Following a redirect would carry the key to another address.
        method, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), body,
        headers: Object.assign({ "Authorization": "Bearer " + key, "apikey": key }, headers)
      });
    } catch (err) {
      throw failure("the storage did not answer");
    }
    let parsed = null;
    try {
      parsed = JSON.parse(await response.text());
    } catch (err) {
      parsed = null;
    }
    return { ok: response.status >= 200 && response.status < 300, status: response.status, body: parsed };
  }

  const askJson = (method, place, value) => ask(method, place, JSON.stringify(value), { "Content-Type": "application/json" });

  /* x-upsert: the same photo sent twice (a dropped connection) lands on itself. The path has
     the id of its row in it, so it can never land on another one. */
  async function put(path, bytes, type) {
    checked(path);
    if (!TYPES[type] || !path.endsWith("." + TYPES[type])) throw failure("the type and the path do not go together", 400);
    if (!(bytes instanceof Uint8Array) || !bytes.length) throw failure("there is nothing in that file", 400);
    const seconds = bucketOf(path) === PUBLIC_BUCKET ? "max-age=3600" : "max-age=0";
    const answer = await ask("POST", "/object/" + bucketOf(path) + "/" + path, bytes, { "Content-Type": type, "x-upsert": "true", "cache-control": seconds });
    if (!answer.ok) throw failure("the storage did not keep the photo", answer.status);
    return { path };
  }

  async function url(path) {
    checked(path);
    const bucket = bucketOf(path);
    if (bucket === PUBLIC_BUCKET) return base + "/object/public/" + bucket + "/" + path;
    const answer = await askJson("POST", "/object/sign/" + bucket + "/" + path, { expiresIn: SIGNED_SECONDS });
    if (isMissing(answer)) return null;
    const signed = answer.body && answer.body.signedURL;
    // It is a path under /storage/v1. Anything else would send the reader somewhere we did not choose.
    if (!answer.ok || typeof signed !== "string" || !signed.startsWith("/object/sign/" + bucket + "/")) throw failure("the storage gave no address", answer.status);
    return base + signed;
  }

  async function copy(from, to) {
    checked(from);
    checked(to);
    const answer = await askJson("POST", "/object/copy", { bucketId: bucketOf(from), sourceKey: from, destinationKey: to, destinationBucket: bucketOf(to) });
    if (!answer.ok) throw failure("the storage did not copy the photo", answer.status);
    return { path: to };
  }

  async function remove(path) {
    checked(path);
    const answer = await askJson("DELETE", "/object/" + bucketOf(path), { prefixes: [path] });
    if (!answer.ok && !isMissing(answer)) throw failure("the storage did not remove the photo", answer.status);
  }

  return { put, url, copy, remove };
}
