/* What every page does: the bar follows the page, the menu opens, things arrive once. */
(function () {
  "use strict";
  var doc = document.documentElement, top = document.querySelector(".top"), menu = document.getElementById("menu");
  var calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* The bar takes its tone from the part of the page under it: <section data-tone="light|dark|red"> */
  var zones = [].slice.call(document.querySelectorAll("[data-tone]:not(.top)")), tick = 0;
  function bar() {
    tick = 0; var h = top.offsetHeight * .5, now = null;
    for (var i = 0; i < zones.length; i++) { var r = zones[i].getBoundingClientRect(); if (r.top <= h && r.bottom > h) now = zones[i]; }
    if (!now && zones[0] && zones[0].getBoundingClientRect().top > h) now = zones[0];   // at the very top the notice is under the bar
    if (now) top.dataset.tone = now.dataset.tone;
    top.classList.toggle("is-clear", scrollY < 12);
  }
  function ask() { if (!tick) tick = requestAnimationFrame(bar); }
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); addEventListener("cs:tone", ask); bar();

  /* The menu: Escape, the close button and the phone's Back button all close it, and focus goes back. */
  if (menu && menu.showModal) {
    var opener = document.querySelector(".top__menu"), pushed = false;
    opener.addEventListener("click", function () { menu.firstElementChild.style.paddingTop = Math.max(0, top.getBoundingClientRect().top) + "px"; menu.showModal(); doc.style.overflow = "hidden"; history.pushState({ menu: 1 }, ""); pushed = true; });
    menu.querySelector(".menu__x").addEventListener("click", function () { menu.close(); });
    menu.addEventListener("close", function () { doc.style.overflow = ""; opener.focus({ preventScroll: true }); if (pushed) { pushed = false; history.back(); } });
    addEventListener("popstate", function () { if (menu.open) { pushed = false; menu.close(); } });
    /* A link in the menu takes the menu's place in the history, so one Back brings you back to where you were. */
    menu.addEventListener("click", function (e) {
      var a = e.target.closest("a"); if (!a || !/^(https?|file):/.test(a.protocol) || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); if (a.href === location.href.split("#")[0]) return menu.close();
      pushed = false; menu.close(); location.replace(a.href);
    });
  }

  /* Things that arrive when they come into view, once. */
  var seen = [].slice.call(document.querySelectorAll("[data-open],[data-in]"));
  if ("IntersectionObserver" in window && !calm.matches) {
    var eye = new IntersectionObserver(function (list) { list.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add("is-open"); eye.unobserve(x.target); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: .12 });
    seen.forEach(function (el) { eye.observe(el); });
  } else seen.forEach(function (el) { el.classList.add("is-open"); });

  /* A film comes whole, so it can be searched forwards and backwards. Opened from a folder on somebody's disk, the browser reads it straight. */
  window.whole = function (path) {
    if (location.protocol === "file:") return Promise.resolve(path);
    return fetch(path).then(function (r) { return r.ok ? r.blob() : Promise.reject(r.status); }).then(function (b) { return URL.createObjectURL(b); });
  };
  /* Shows the picture at the time the page wants, then says so. An iPhone draws nothing until a film has run once, so on a touch screen it runs for a moment. */
  window.searched = function (video, url, time, there) {
    video.addEventListener("loadedmetadata", function () {
      video.addEventListener("seeked", there, { once: true }); video.currentTime = time();
      var run = navigator.maxTouchPoints ? video.play() : null; if (run) run.then(function () { video.pause(); video.currentTime = time(); }, function () {});
    }, { once: true });
    video.preload = "auto"; video.src = url; video.load();
  };

  /* A double tap is one tap: the second must not land in a window that has just opened under the finger. */
  var tap = { t: -1e3 };
  document.addEventListener("click", function (e) {
    var room = e.target.closest("dialog");
    if (room !== tap.room && e.detail && e.timeStamp - tap.t < 500 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 20) { e.preventDefault(); e.stopPropagation(); return; }
    tap = { room: room, t: e.timeStamp, x: e.clientX, y: e.clientY };
  }, true);

  /* Changing language keeps your place in what you had open. */
  [].forEach.call(document.querySelectorAll(".top__lang,.menu__foot a[lang]"), function (a) { a.addEventListener("click", function () { a.href = a.href.split(/[?#]/)[0] + location.search + location.hash; }); });
})();
