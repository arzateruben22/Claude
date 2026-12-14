/* The shop's opener: the shelf on a slow arc. Sizes follow the frame; it turns one card every few seconds while it is
   on screen, and a drag spins it (a drag is never taken for a tap on a card). Under reduced motion it stands still. */
(function () {
  var box = document.querySelector(".pp-arc"), ring = box && box.querySelector(".pp-arc-ring");
  if (!box || !ring) return;
  var n = ring.children.length, still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var spin = 0, vel = 0, drag = false, moved = 0, lastX = 0, lastT = 0, raf = 0, seen = true, prev = 0, h = 0;
  var tilt = 28 * Math.PI / 180, slot = 360 / n, idle = slot / 3.2;

  function size() {
    var w = box.clientWidth; h = box.clientHeight;
    var cw = Math.round(Math.max(84, Math.min(150, w * 0.115)));
    var r = (cw * 1.18 * n) / (2 * Math.PI);
    var cy = h * 0.07 + cw * 0.67 + r * Math.cos(tilt);
    box.style.setProperty("--cw", cw + "px");
    box.style.setProperty("--r", r.toFixed(1) + "px");
    box.style.setProperty("--cy", cy.toFixed(1) + "px");
  }
  function frame(now) {
    raf = 0;
    var dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
    if (!drag) { spin += (idle + vel) * dt; vel *= Math.pow(0.04, dt); }
    box.style.setProperty("--spin", (-spin).toFixed(3) + "deg");
    if (seen && !document.hidden) raf = requestAnimationFrame(frame); else prev = 0;
  }
  function go() { if (!raf && !still) raf = requestAnimationFrame(frame); }

  size();
  window.addEventListener("resize", size);
  if (still) return;
  box.setAttribute("data-live", "");
  new IntersectionObserver(function (es) { seen = es[0].isIntersecting; if (seen) go(); }).observe(box);
  document.addEventListener("visibilitychange", go);

  box.addEventListener("pointerdown", function (e) {
    if (e.button) return;
    drag = true; moved = 0; lastX = e.clientX; lastT = performance.now(); vel = 0;
  });
  window.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - lastX, now = performance.now();
    moved += Math.abs(dx);
    if (moved > 6 && !box.hasAttribute("data-drag")) box.setAttribute("data-drag", "");
    var d = (-dx / Math.max(320, box.clientWidth)) * 90;   /* a full-width drag turns it about a quarter */
    spin += d; vel = (d / Math.max(8, now - lastT)) * 1000 * 0.6; lastX = e.clientX; lastT = now;
    box.style.setProperty("--spin", (-spin).toFixed(3) + "deg");
  });
  function up() { if (!drag) return; drag = false; box.removeAttribute("data-drag"); go(); }
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  box.addEventListener("click", function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true);
  go();
})();
