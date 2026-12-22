/* The shop's own cuts, one at a time, full screen. Swipe, press a small one, or watch. The button books the one showing. */
(function () {
  "use strict";
  const reel = document.querySelector("[data-reel]");
  const pics = Array.from(reel.querySelectorAll(".reel-pics img")), picks = Array.from(reel.querySelectorAll("[data-cut]"));
  const name = reel.querySelector("[data-reel-name]"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  let at = 0, timer = 0, near = true, from = null;

  function load(i) { const pic = pics[i]; if (pic.dataset.src) { pic.src = pic.dataset.src; delete pic.dataset.src; } return pic; }
  function show(i) {
    i = (i + pics.length) % pics.length;
    if (i === at) return;
    const next = load(i), was = pics[at];
    at = i;
    const turn = function () {
      if (at !== i) return;
      pics.forEach(function (pic) { pic.classList.toggle("was-on", pic === was); pic.classList.toggle("is-on", pic === next); });
      picks.forEach(function (pick, n) { if (n === i) pick.setAttribute("aria-current", "true"); else pick.removeAttribute("aria-current"); });
      name.textContent = picks[i].getAttribute("aria-label");
      name.classList.remove("turn"); void name.offsetWidth; name.classList.add("turn");
      const strip = picks[i].parentNode;
      strip.scrollTo({ left: picks[i].offsetLeft - strip.clientWidth / 2 + picks[i].offsetWidth / 2, behavior: calm.matches ? "auto" : "smooth" });
      load((i + 1) % pics.length);
    };
    (next.decode ? next.decode() : Promise.resolve()).then(turn, turn);
  }
  function run() {
    clearInterval(timer);
    if (!calm.matches && near && !document.hidden) timer = setInterval(function () { show(at + 1); }, 4200);
  }
  function hold(i) { calm.matches || clearInterval(timer); near = false; show(i); }

  picks.forEach(function (pick, i) { pick.addEventListener("click", function () { hold(i); }); });
  reel.addEventListener("touchstart", function (e) { from = e.target.closest(".reel-strip") ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  reel.addEventListener("touchend", function (e) {
    if (!from) return;
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.4) hold(at + (x < 0 ? 1 : -1));
  }, { passive: true });
  reel.querySelector("[data-reel-go]").addEventListener("click", function () {
    clearInterval(timer);
    near = false;
    const go = document.querySelector(".frame[data-frame='" + picks[at].dataset.cut + "']:not([hidden]) .frame-go") || document.querySelector("[data-feature-options] .opt-go");
    if (go) go.click();
  });
  document.addEventListener("visibilitychange", run);
  addEventListener("load", function () { load(1); run(); });
})();
