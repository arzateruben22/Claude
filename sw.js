/* An earlier version of this site kept a worker here that answered for the whole address, other sites included.
   A phone that still has it gets this one instead: it clears what the old one saved and removes itself. */
self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (names) {
        return Promise.all(names.filter(function (name) { return name.startsWith("lg-"); }).map(function (name) { return caches.delete(name); }));
      })
      .then(function () { return self.registration.unregister(); })
  );
});
