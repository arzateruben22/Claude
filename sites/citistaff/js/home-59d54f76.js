/* The rest of the first page: the cards move sideways, the piece comes closer with each step, the quote lights up. */
(function () {
  "use strict";
  var calm = matchMedia("(prefers-reduced-motion: reduce)"), saves = navigator.connection && navigator.connection.saveData;

  /* cards */
  [].forEach.call(document.querySelectorAll("[data-rail]"), function (rail) {
    var go = [].slice.call(rail.parentNode.querySelectorAll("[data-go]"));
    function edge() { go[0].disabled = rail.scrollLeft < 8; go[1].disabled = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 8; }
    go.forEach(function (b) { b.addEventListener("click", function () { var c = rail.querySelector("li"), w = c.offsetWidth + 20; rail.scrollBy({ left: +b.dataset.go * Math.max(w, Math.floor(rail.clientWidth * .7 / w) * w), behavior: calm.matches ? "auto" : "smooth" }); }); });
    rail.addEventListener("scroll", edge, { passive: true }); addEventListener("resize", edge); edge();
  });

  /* the piece and the steps */
  var way = document.getElementById("way"), pic = way.querySelector(".way__pic"), list = way.querySelector(".way__steps"), steps = [].slice.call(list.querySelectorAll("li")), dock = docked(pic), at = -1, tick = 0, was = 0, M = null;
  /* Measured once. The bars of a phone's browser come and go while you scroll, and that is not a new size. */
  function measure() { var small = innerWidth < 768, h = M && M.w === innerWidth && navigator.maxTouchPoints ? M.h : innerHeight, r = list.getBoundingClientRect(); M = { w: innerWidth, h: h, top: r.top + scrollY, tall: r.height, y: h * (small ? .72 : .5), line: h * (small ? .68 : .52), at: steps.map(function (li) { return li.offsetTop; }) }; }
  function wanted() { return Math.min(1, Math.max(0, (M.y + scrollY - M.top) / (M.tall - M.h * .24))); }
  function draw() {
    var y = M.line + scrollY - M.top + M.at[0], now = 0; M.at.forEach(function (t, i) { if (t <= y) now = i; }); if (draw.now !== now) { draw.now = now; steps.forEach(function (li, i) { li.classList.toggle("is-now", i === now); }); }
    dock.to(at);
  }
  /* The piece follows a moment behind, so the clicks of a mouse wheel melt together as well. */
  function step(t) { var far = wanted() - at, dt = Math.min(50, Math.max(4, t - was)); was = t; if (at < 0 || Math.abs(far) < .0003) { at += far; tick = 0; draw(); return; } at += far * (1 - Math.exp(-dt / 95)); draw(); tick = requestAnimationFrame(step); }
  function wake() { if (!tick) { was = performance.now(); tick = requestAnimationFrame(step); } }
  function again() { measure(); wake(); }
  if (!calm.matches) {
    way.classList.add("has-dock"); measure(); at = wanted(); draw(); addEventListener("scroll", wake, { passive: true }); addEventListener("resize", again); addEventListener("load", again); if (window.ResizeObserver) new ResizeObserver(again).observe(document.body);
    /* The still picture has the piece in its place. Where it is going to move, the picture of the start stands there until it does.
       The first pictures come when the page has settled, the ones between when somebody gets near. */
    if (!saves && "IntersectionObserver" in window && dock.can) {
      var still = pic.querySelector("img"), early = function () { dock.load().then(wake, function () { still.src = last; }); }, last = still.src; still.src = still.dataset.far;
      addEventListener("load", function () { setTimeout(early, 1200); });
      new IntersectionObserver(function (l, o) { if (!l[0].isIntersecting) return; o.disconnect(); early(); dock.more().then(wake, function () {}); }, { rootMargin: "200% 0px" }).observe(way);
    }
  }


  /* the quote */
  [].forEach.call(document.querySelectorAll("[data-lit]"), function (q) {
    if (calm.matches) return;
    var words = q.textContent.split(" "), full = document.createElement("span"), look = document.createElement("span");      // read aloud from the hidden copy
    full.className = "sr"; full.textContent = q.textContent; look.className = "lit"; look.setAttribute("aria-hidden", "true"); q.textContent = ""; q.append(full, look);
    var w = words.map(function (x, i) { var s = document.createElement("span"); s.textContent = x; look.appendChild(s); if (i < words.length - 1) look.appendChild(document.createTextNode(" ")); return s; });
    function light() { var r = q.getBoundingClientRect(), k = (innerHeight * .86 - r.top) / (r.height + innerHeight * .3) * w.length; w.forEach(function (s, i) { s.classList.toggle("is-lit", i < k); }); }
    addEventListener("scroll", light, { passive: true }); addEventListener("resize", light); light();
  });
})();
