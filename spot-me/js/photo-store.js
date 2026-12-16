/* Spot Me: the demo's gym photos (slice PHOTO). The images stay on this phone, in IndexedDB (a photo is far too big for
   the demo's localStorage store); their rows live in the demo store with everything else (js/api.js). Sample members'
   photos are drawn here (plates and a bar, no people), each marked Sample: the demo never shows a stock photo of a person.
   Nothing here is sent anywhere. */

const DB = "spotme_photos", STORE = "img";
let opening = null;
function open() {
  return opening ||= new Promise((res, rej) => {
    if (!("indexedDB" in window)) { rej(new Error("no IndexedDB")); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch((e) => { opening = null; throw e; });
}
const run = (mode, fn) => open().then((db) => new Promise((res, rej) => {
  const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
  tx.oncomplete = () => res(req ? req.result : undefined);
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error);
}));

/** Keep one image (a Blob) under a photo id. */
export const putImage = (id, blob) => run("readwrite", (s) => s.put(blob, id));
/** The image kept under a photo id, or null. */
export const getImage = (id) => run("readonly", (s) => s.get(id)).then((b) => b || null, () => null);
/** Forget one image, or every image (deleting the demo account). */
export const dropImage = (id) => run("readwrite", (s) => s.delete(id)).catch(() => {});
export const dropAll = () => run("readwrite", (s) => s.clear()).catch(() => {});

/** One object URL per photo id while the page lives (made once, so redraws never leak). */
const urls = new Map();
export async function imageUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const b = await getImage(id);
  if (!b) return "";
  const u = URL.createObjectURL(b);
  urls.set(id, u);
  return u;
}
export const forgetUrl = (id) => { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } };

/** A sample photo: plates on a bar in the app's colours, as an SVG data URL. n picks the arrangement (0-5). */
export function sampleArt(n) {
  const k = ((Number(n) || 0) % 6 + 6) % 6;
  const bg = ["#1c1a17", "#201d19", "#191816", "#1e1b18", "#1a1917", "#22201c"][k];
  const plate = ["#f3573f", "#3d7bd9", "#e8c547", "#4caf6e", "#f3573f", "#3d7bd9"][k];
  const y = 470 + (k % 3) * 30, tilt = [-3, 0, 2, -1, 3, 0][k], floor = y + 112;
  const plates = (x, dir) => [0, 1, 2].map((i) => `<rect x="${x + dir * i * 30 - 14}" y="${y - 120 + i * 18}" width="28" height="${240 - i * 36}" rx="6" fill="${i ? "#2b2824" : plate}" stroke="#0e0d0c" stroke-width="3"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800"><rect width="600" height="800" fill="${bg}"/>
<g fill="#eae5dc" opacity=".05">${Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 97) % 600}" cy="${(i * 53) % 800}" r="${2 + (i % 4)}"/>`).join("")}</g>
<rect x="0" y="${floor}" width="600" height="${800 - floor}" fill="#141311"/><g stroke="#0b0a09" stroke-width="3">${[150, 300, 450].map((x) => `<line x1="${x}" y1="${floor}" x2="${x + (x - 300) * 0.6}" y2="800"/>`).join("")}<line x1="0" y1="${floor + (800 - floor) / 2}" x2="600" y2="${floor + (800 - floor) / 2}"/></g>
<g transform="rotate(${tilt} 300 ${y})"><rect x="40" y="${y - 7}" width="520" height="14" rx="7" fill="#a7a095"/>${plates(120, -1)}${plates(480, 1)}</g></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
