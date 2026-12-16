/* Spot Me service worker: works on a bad gym connection without ever mixing releases (scan #112, #113).
   - Install fetches every shell file past the browser's HTTP cache (cache: "reload"), so a new release's cache holds the
     new code, never a copy of the old one the browser kept for a few minutes.
   - Opening the app (a navigation): the network, checked with the server (no-cache); if it's down or slower than 2.5 s,
     the saved page. A launch served from the saved page gets its scripts and styles from the same saved release.
   - Every other file of ours: the network (no-cache); the saved copy only when the network fails, never because it's slow,
     so one slow file can't put old code under a new page.
   - Fonts: the saved copy at once, refreshed in the background (fetched once at install too, so they work offline).
   Anything else (the database, sign-in) is never touched or cached.
   Release checklist: bump CACHE, and add any new file under js/ or css/ to SHELL so the app opens offline on day one. */
const CACHE = "spotme-v38";
const SHELL = ["/", "/css/style-kit.css", "/css/spotme.css", "/js/config.js", "/js/halftone.js", "/js/board.js", "/js/api.js",
  "/js/train.js", "/js/online.js", "/js/reviews.js", "/js/helix.js", "/js/app.js", "/js/levels.js", "/js/standards.js", "/js/workouts.js", "/js/demo-seed.js", "/js/gyms.js", "/js/gyms-data.js", "/js/gympick.js", "/js/lockin.js", "/js/inbox.js", "/js/gate.js", "/js/ask.js", "/js/mood.js", "/js/photo-rules.js", "/js/photo-store.js", "/js/portfolio.js",
  "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/icon.svg", "/icons/apple-touch-icon.png"];
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap";
const FONTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const SLOW_MS = 2500;

/* the font stylesheet and the files it names, best effort and never holding up the install (offline after one visit, scan #119) */
async function saveFonts(c) {
  const css = await fetch(FONT_CSS, { mode: "cors" });
  if (!css.ok) return;
  await c.put(FONT_CSS, css.clone());
  const urls = [...(await css.text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
  await Promise.all(urls.map((u) => fetch(u, { mode: "cors" }).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null)));
}
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
    await Promise.race([saveFonts(c).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const fromCache = new Set();   // pages (client ids) that were opened from the saved release: their files come from it too
async function page(e) {
  const c = await caches.open(CACHE), hit = await c.match("/");
  const net = fetch(e.request, { cache: "no-cache" });
  const keep = (r) => { if (r.ok) c.put("/", r.clone()); return r; };   // only a page that was used: a late one never replaces the saved release
  if (!hit) return net.then(keep);
  const slow = new Promise((res) => setTimeout(() => res("slow"), SLOW_MS));
  const r = await Promise.race([net.catch(() => "down"), slow]);
  if (r === "slow" || r === "down") { if (e.resultingClientId) fromCache.add(e.resultingClientId); return hit; }
  return keep(r);
}
async function file(e) {
  const c = await caches.open(CACHE), req = e.request;
  if (fromCache.has(e.clientId)) { const hit = await c.match(req); if (hit) return hit; }
  try {
    const r = await fetch(req, { cache: "no-cache" });
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (err) { const hit = await c.match(req); if (hit) return hit; throw err; }
}
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) { e.respondWith(req.mode === "navigate" ? page(e) : file(e)); return; }
  if (!FONTS.includes(url.hostname)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    const fresh = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || fresh;
  }));
});
