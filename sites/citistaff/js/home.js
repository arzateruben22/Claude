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
  var way = document.getElementById("way"), pic = way.querySelector(".way__pic"), video = pic.querySelector("video"), steps = [].slice.call(way.querySelectorAll(".way__steps li")), at = 0, tick = 0, ready = false, N = 64, FPS = 30;
  function wanted() { var r = way.querySelector(".way__steps").getBoundingClientRect(), y = innerHeight * (innerWidth < 768 ? .72 : .5); return Math.min(1, Math.max(0, (y - r.top) / (r.height - innerHeight * .24))); }
  function draw() {
    var y = innerHeight * (innerWidth < 768 ? .68 : .52), now = 0; steps.forEach(function (li, i) { if (li.getBoundingClientRect().top <= y) now = i; }); steps.forEach(function (li, i) { li.classList.toggle("is-now", i === now); });
    if (ready && !video.seeking) { var t = (Math.round(at * (N - 1)) + .5) / FPS; if (Math.abs(video.currentTime - t) > .5 / FPS) video.currentTime = t; }
  }
  function step() { var far = wanted() - at; if (Math.abs(far) < .0008) { at += far; tick = 0; draw(); return; } at += far * .13; draw(); tick = requestAnimationFrame(step); }
  function wake() { if (!tick) tick = requestAnimationFrame(step); }
  if (!calm.matches) {
    way.classList.add("has-dock"); addEventListener("scroll", wake, { passive: true }); addEventListener("resize", wake); video.addEventListener("seeked", draw); draw();
    if (!saves && "IntersectionObserver" in window && video.canPlayType("video/mp4")) new IntersectionObserver(function (l, o) {
      if (!l[0].isIntersecting) return; o.disconnect();
      whole(video.dataset.src).then(function (url) { searched(video, url, function () { return (Math.round(at * (N - 1)) + .5) / FPS + .001; }, function () { ready = true; pic.classList.add("has-film"); draw(); }); }).catch(function () {});
    }, { rootMargin: "120% 0px" }).observe(way);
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
