/* The old booking app is gone. Phones that installed it fetch this file, which clears what the app had kept,
   takes itself off and shows the page as it is now. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key.indexOf("upscale-v") === 0; }).map(function (key) { return caches.delete(key); }));
  }).then(function () {
    return self.registration.unregister();
  }).then(function () {
    return self.clients.matchAll({ type: "window" });
  }).then(function (pages) {
    return Promise.all(pages.map(function (page) { return page.navigate(page.url).catch(function () {}); }));
  }));
});
