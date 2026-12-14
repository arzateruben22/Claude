/* Spot Me service worker: works on a bad gym connection without ever mixing releases.
   Our pages and files: the network first, so a new release arrives whole (new page + new code together); if the network
   is down or slower than 2.5 s, the saved copy instead. Fonts: the saved copy at once, refreshed in the background.
   Anything else (the database, sign-in) is never touched or cached.
   Release checklist: bump CACHE, and add any new file under js/ or css/ to SHELL so the app opens offline on day one. */
const CACHE = "spotme-v5";
const SHELL = ["/", "/css/style-kit.css", "/css/spotme.css", "/js/config.js", "/js/halftone.js", "/js/board.js", "/js/api.js",
  "/js/train.js", "/js/online.js", "/js/reviews.js", "/js/helix.js", "/js/app.js", "/js/levels.js", "/js/standards.js", "/js/workouts.js", "/js/demo-seed.js",
  "/manifest.webmanifest", "/icons/icon-192.png"];
const FONTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const SLOW_MS = 2500;

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// network first; the saved copy when offline or slow. key: what to store it under ("/" for every page, since routes are #hashes)
function networkFirst(req, key) {
  return caches.open(CACHE).then(async (c) => {
    const hit = await c.match(key);
    const net = fetch(req).then((r) => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!hit) return net;
    const slow = new Promise((res) => setTimeout(() => res(hit), SLOW_MS));
    return Promise.race([net.catch(() => hit), slow]);
  });
}
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) { e.respondWith(networkFirst(req, req.mode === "navigate" ? "/" : req)); return; }
  if (!FONTS.includes(url.hostname)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    const fresh = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || fresh;
  }));
});
