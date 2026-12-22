/* Keeps Your cuts on the phone, so that it opens without a signal: the page, its style, type and scripts. Never an
   answer of the shop, and never the shop's own side. With a signal the newest file always goes first. */
const KEPT = "upscale-cuts-3";
const FILES = ["account.html", "style.css", "look.css", "shop.js", "cut.js", "ring.js", "booking.js", "account.js", "manifest.webmanifest", "icons/icon-192.png",
  "fonts/big-shoulders-display-latin-wght-normal.woff2", "fonts/familjen-grotesk-latin-400-normal.woff2", "fonts/familjen-grotesk-latin-600-normal.woff2",
  "../core/engine.js", "../core/core.js", "../core/kit/move.js"].map(function (file) { return new URL(file, self.location).href; });

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(KEPT).then(function (cache) { return cache.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (name) { return name.indexOf("upscale-cuts-") === 0 && name !== KEPT; }).map(function (name) { return caches.delete(name); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  const address = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== "GET" || FILES.indexOf(address) < 0) return;
  event.respondWith(fetch(event.request).then(function (answer) {
    if (answer.ok) { const copy = answer.clone(); event.waitUntil(caches.open(KEPT).then(function (cache) { return cache.put(address, copy); })); }
    return answer;
  }, function () { return caches.match(address, { ignoreSearch: true }); }));
});
