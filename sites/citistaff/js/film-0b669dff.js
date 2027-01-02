/* You scroll, and the missing piece of the bridge comes down, the light goes through, and the camera goes across and through the gate.
   The walk is a row of pictures drawn on a canvas; until the nearest one is here, the closest one that is here stands in for it.
   Under reduced motion, with data saving on, or when the text is set so large that the words no longer fit, there is no walk: the bridge, then the people. */
(function () {
  "use strict";
  var root = document.getElementById("film"); if (!root) return;
  var stage = root.querySelector(".film__stage"), walk = root.querySelector(".film__a"), reel = root.querySelector(".film__reel"), g = reel.getContext("2d", { alpha: false }), hero = root.querySelector(".film__hero"), foot = root.querySelector(".film__foot"), line = root.querySelector(".film__line"), veil = root.querySelector(".film__veil"), who = root.querySelector(".film__who"), inside = document.getElementById("inside");
  var calm = matchMedia("(prefers-reduced-motion: reduce)"), tall = matchMedia("(max-aspect-ratio: 1/1)"), saves = navigator.connection && navigator.connection.saveData, at = 0, tick = 0, length = 1, big = false, sets = {}, shown = null;
  var clamp = function (v) { return Math.min(1, Math.max(0, v)); }, part = function (a, b) { return clamp((at - a) / (b - a)); };

  function still() { return calm.matches || saves || big; }
  function measure() {
    big = hero.offsetTop + hero.offsetHeight > innerHeight * .62 || foot.offsetHeight > innerHeight * .4;
    root.classList.toggle("has-walk", !still()); length = Math.max(1, root.offsetHeight - stage.offsetHeight * 1.35);
  }
  function wanted() { return clamp(-root.getBoundingClientRect().top / length); }
  function show(el, o, y) { el.style.opacity = o.toFixed(3); el.style.transform = "translate3d(0," + y.toFixed(1) + "px,0)"; el.style.visibility = o > .004 ? "visible" : "hidden"; }

  /* ---- the pictures: first a few from the whole way, then those between them. Four at a time. */
  function set() {
    var name = tall.matches ? "tall" : "wide"; if (sets[name]) return sets[name];
    var list = JSON.parse(root.querySelector("[data-reel=" + name + "]").textContent), s = sets[name] = { list: list, pics: [], n: list.length }, order = [], had = {};
    [16, 8, 4, 2, 1].forEach(function (gap) { for (var i = 0; i < s.n; i += gap) if (!had[i]) { had[i] = 1; order.push(i); } });
    function next() {
      if (!order.length) return; var i = order.shift(), im = new Image();
      im.onload = function () { (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () { s.pics[i] = im; if (!tick && !still()) draw(); next(); }); }; im.onerror = next; im.src = list[i];
    }
    for (var k = 0; k < 4; k++) next(); return s;
  }
  function picture() {
    var s = set(), want = Math.round(clamp(at / .88) * (s.n - 1)), best = null, d = 0;
    for (; d < s.n && !best; d++) best = s.pics[want - d] || s.pics[want + d] || null;
    if (!best || best === shown) return; shown = best;
    if (reel.width !== best.naturalWidth || reel.height !== best.naturalHeight) { reel.width = best.naturalWidth; reel.height = best.naturalHeight; }
    g.drawImage(best, 0, 0); root.classList.add("has-reel");
  }
  function draw() {
    picture();
    var gone = part(.05, .13); show(hero, 1 - gone, -40 * gone); show(foot, 1 - part(.02, .1), 0); walk.style.setProperty("--shade", (1 - .85 * part(.04, .22)).toFixed(3));      // the shade is there for the words
    var on = part(.25, .29), off = part(.39, .46); show(line, on * (1 - off), 26 * (1 - on) - 40 * off);
    var dark = part(.8, .9); veil.style.opacity = dark.toFixed(3); veil.style.visibility = dark > .004 ? "visible" : "hidden"; veil.style.setProperty("--cool", Math.min(1, 2 - 2 * dark).toFixed(3));
    root.classList.toggle("is-near", at > .88); root.classList.toggle("is-there", at > .92); root.classList.toggle("is-end", at > .9);
  }
  /* The camera has some weight: it comes after the scroll, and settles. */
  function step() { var far = wanted() - at; if (Math.abs(far) < .0006) { at += far; tick = 0; draw(); return; } at += far * .14; draw(); tick = requestAnimationFrame(step); }
  function wake() { if (!tick && !still()) tick = requestAnimationFrame(step); }
  function resize() { measure(); if (still()) { root.classList.remove("is-near", "is-there", "is-end", "has-reel"); shown = null; [hero, foot, line, veil, walk].forEach(function (el) { el.removeAttribute("style"); }); return; } at = wanted(); draw(); }
  var w0 = innerWidth; addEventListener("resize", function () { if (innerWidth !== w0 || !tall.matches) { w0 = innerWidth; resize(); } });
  addEventListener("scroll", wake, { passive: true });
  tall.addEventListener("change", resize); calm.addEventListener("change", resize);
  resize(); requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add("is-live"); }); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(hero);          // the font arrives, the lines break differently

  /* ---- inside: choose a job, and someone who does it stands there. Pointing at a name, or passing it with Tab, only shows the
     person, and only until somebody has chosen: a click, a swipe or Enter. From then on both buttons carry the job along. */
  var picks = [].slice.call(inside.querySelectorAll(".pick__b")), strip = inside.querySelector(".pick__list"), two = [].slice.call(inside.querySelectorAll(".pick__two a")), now = -1, timer = 0, lazy = 0, mine = false, awake = false;
  function bring(im) { if (im.dataset.src) { im.src = im.dataset.src; im.removeAttribute("data-src"); } }
  function near() { if (awake) [].forEach.call(who.children, function (im, k) { if (!slides() || Math.abs(k - now) < 2) bring(im); }); }     // on a phone only the neighbors
  function pick(i, chosen) {
    if (chosen) { mine = true; two.forEach(function (a) { a.href = a.href.split(/[?#]/)[0] + "?job=" + picks[i].dataset.id; }); }
    if (i === now) return; now = i;
    picks.forEach(function (x, k) { x.setAttribute("aria-pressed", k === i ? "true" : "false"); });
    [].forEach.call(who.children, function (im, k) { if (k === i) bring(im); im.classList.toggle("is-on", k === i); }); near();
  }
  var slides = function () { return strip.scrollWidth > strip.clientWidth + 2; }, mid = function (i) { var li = picks[i].parentNode; return li.offsetLeft + (li.offsetWidth - strip.clientWidth) / 2; };
  function center(i, how) { strip.scrollTo({ left: mid(i), behavior: calm.matches ? "auto" : how }); }
  function nearest() { var far = picks.map(function (b, i) { return Math.abs(mid(i) - strip.scrollLeft); }); return far.indexOf(Math.min.apply(0, far)); }
  strip.addEventListener("scroll", function () { if (!slides()) return; clearTimeout(lazy); lazy = setTimeout(function () { var i = nearest(); if (i !== now) pick(i, true); }, 40); }, { passive: true });
  picks.forEach(function (b, i) {
    b.addEventListener("click", function () { clearTimeout(timer); pick(i, true); if (slides()) center(i, "smooth"); });
    b.addEventListener("pointerenter", function (e) { if (!mine && e.pointerType === "mouse" && !slides()) { clearTimeout(timer); timer = setTimeout(function () { pick(i); }, 90); } });
    b.addEventListener("focus", function () { if (b.matches(":focus-visible")) { if (!mine) pick(i); if (slides()) center(i, "auto"); } });
  });
  pick(Math.max(0, picks.findIndex(function (b) { return b.getAttribute("aria-pressed") === "true"; }))); if (slides()) center(now, "auto");
  addEventListener("resize", function () { if (slides()) center(now, "auto"); });
  addEventListener("scroll", function () { setTimeout(function () { awake = true; near(); }, 400); }, { passive: true, once: true });
  inside.addEventListener("focusin", function () { if (!still() && at < .97) scrollTo({ top: root.offsetTop + length, behavior: "instant" }); });        // Tab brings you in
})();
