/* The map beside the list. It shows Southern California, and steps back to the whole West when the list gets there.
   A line of light runs from the name you are at to its place. Point at another name, or go to it with the keyboard, and the line goes there. */
(function () {
  "use strict";
  var map = document.querySelector(".map"), find = document.querySelector(".find"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  if (!map) return;
  var all = map.querySelector(".map__all"), near = map.querySelector(".map__near"), west = map.querySelector(".map__west"), hatch = map.querySelector("#hatch"), fineHatch = map.querySelector("#hatch-near"), fine = +near.getAttribute("transform").match(/scale\((.+?)\)/)[1], way = map.querySelector(".map__way"), roads = [].slice.call(way.children);
  var rows = [].slice.call(document.querySelectorAll(".br")), pts = [].slice.call(map.querySelectorAll(".pt")).map(function (el, i) { var p = el.dataset.at.split(","); return { el: el, name: el.lastElementChild, x: +p[0], y: +p[1], far: el.classList.contains("pt--far"), row: rows[i] }; });
  var W = 0, H = 0, wide = true, A, B, fix, t = 0, from = 0, goal = 0, began = 0, tick = 0, now = null, over = null, scale = 1, FAR = 700;

  function box(list) { var x = list.map(function (p) { return p.x; }), y = list.map(function (p) { return p.y; }), a = Math.min.apply(0, x), b = Math.max.apply(0, x), c = Math.min.apply(0, y), d = Math.max.apply(0, y); return { x: (a + b) / 2, y: (c + d) / 2, w: b - a, h: d - c }; }
  /* The two places the map can be seen from, and the point that stays where it is while it goes from one to the other. */
  function size() {
    W = map.clientWidth; H = map.clientHeight; if (!W || !H) return; wide = matchMedia("(min-width:62rem)").matches;
    var room = wide ? { x: W * .47, y: 90, w: Math.min(W * .5, 900), h: H - 150 } : { x: 28, y: 92, w: W - 56, h: H - 92 - 46 };
    var a = box(pts.filter(function (p) { return !p.far; })), b = box(pts), pad = wide ? 105 : 24;
    A = { s: Math.min((room.w - pad * 2) / a.w, room.h / a.h), x: a.x, y: a.y }; B = { s: Math.min((room.w - pad) / b.w, room.h * .94 / b.h), x: b.x, y: b.y };
    var c = { x: room.x + room.w / 2, y: room.y + room.h / 2 }; [A, B].forEach(function (v) { v.dx = c.x - v.x * v.s; v.dy = c.y - v.y * v.s; });
    fix = { x: (B.dx - A.dx) / (A.s - B.s), y: (B.dy - A.dy) / (A.s - B.s) }; draw();
  }
  function draw() {
    var s = scale = Math.exp(Math.log(A.s) + (Math.log(B.s) - Math.log(A.s)) * t), X = A.dx + fix.x * (A.s - s), Y = A.dy + fix.y * (A.s - s);
    all.setAttribute("transform", "matrix(" + [s, 0, 0, s, X, Y].join(" ") + ")"); near.style.opacity = 1 - Math.min(1, Math.max(0, (t - .3) / .3)); west.style.opacity = Math.min(1, Math.max(0, (t - .25) / .35));
    hatch.setAttribute("patternTransform", "scale(" + 1 / s + ")"); fineHatch.setAttribute("patternTransform", "scale(" + 1 / s / fine + ")");
    pts.forEach(function (p) { p.px = X + p.x * s; p.py = Y + p.y * s; p.el.style.transform = "translate(" + p.px.toFixed(2) + "px," + p.py.toFixed(2) + "px)"; });
    line();
  }
  /* From the end of the row straight across, then at 45 degrees to the place. On a phone the list lies under the map, so the line comes up from there. */
  function line() {
    if (!now) return way.style.visibility = "hidden", undefined;
    var m = map.getBoundingClientRect(), r = now.row.getBoundingClientRect(), x = now.px, y = now.py, d;
    if (wide) {
      var x0 = r.right - m.left, y0 = r.bottom - m.top - .5, dy = y - y0, bend = x - Math.min(Math.abs(dy), (x - x0) * .8); d = "M" + x0 + " " + y0 + "H" + bend + "L" + x + " " + y;
      now.el.style.setProperty("--turn", Math.atan2(dy, x - bend || 1) * 180 / Math.PI + "deg");
    } else {
      var left = r.left - m.left + 14, dx = x - left, up = Math.min(Math.abs(dx), (H - y) * .8); d = "M" + left + " " + (H + 2) + "V" + (y + up) + "L" + x + " " + y;
      now.el.style.setProperty("--turn", Math.atan2(-up, dx || 1) * 180 / Math.PI + "deg");
    }
    now.el.classList.toggle("is-tight", x + now.name.offsetWidth + 34 > W); now.el.classList.toggle("is-under", wide && dy > 8);
    way.style.visibility = ""; roads.forEach(function (p) { p.setAttribute("d", d); }); if (!tick) hush();
  }
  function step(time) { var k = Math.min(1, (time - began) / FAR); t = from + (goal - from) * (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2); draw(); tick = k < 1 ? requestAnimationFrame(step) : 0; if (!tick) hush(); }
  /* Names that would lie under the line, or under the name of the place you are at, step aside. */
  function hush() {
    var m = map.getBoundingClientRect(), a = now && now.name.getBoundingClientRect(), road = [], long = now ? roads[0].getTotalLength() : 0;
    if (now && wide) for (var i = 0; i <= 90; i++) { var q = roads[0].getPointAtLength(long * i / 90); road.push([q.x + m.left, q.y + m.top]); }
    pts.forEach(function (p) {
      var b = p.name.getBoundingClientRect(), hit = !!now && p !== now && (b.left < a.right + 6 && b.right > a.left - 24 && b.top < a.bottom + 2 && b.bottom > a.top - 2 || road.some(function (q) { return q[0] > b.left - 6 && q[0] < b.right + 6 && q[1] > b.top - 6 && q[1] < b.bottom + 6; }));
      p.el.classList.toggle("is-quiet", hit);
    });
  }
  function show(p) {
    if (p === now) return line(); if (now) { now.el.classList.remove("is-on"); now.row.classList.remove("is-on"); } now = p;
    if (p) { p.el.classList.add("is-on"); p.row.classList.add("is-on"); var g = p.far ? 1 : 0; map.classList.toggle("is-far", !!g);
      if (g !== goal) { goal = g; from = t; if (calm.matches) { t = g; draw(); } else { began = performance.now(); if (!tick) tick = requestAnimationFrame(step); } }
      way.classList.remove("is-new"); void way.getBoundingClientRect(); way.classList.add("is-new"); }
    line();
  }
  /* The name nearest to the middle of what you can read. */
  function here() {
    if (over) return over; var m = map.getBoundingClientRect(), mid = wide ? innerHeight * .5 : m.bottom + (innerHeight - m.bottom) * .28, best = null, low = 1e9;
    if (rows[0].getBoundingClientRect().top > innerHeight * (wide ? .86 : 1)) return null;
    pts.forEach(function (p) { var r = p.row.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < low) { low = d; best = p; } }); return best;
  }
  var asked = 0; function ask() { if (!asked) asked = requestAnimationFrame(function () { asked = 0; if (A) show(here()); }); }
  addEventListener("scroll", function () { over = null; ask(); }, { passive: true });
  pts.forEach(function (p) {
    p.row.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { over = p; ask(); } }); p.row.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { over = null; ask(); } });
    p.row.addEventListener("focusin", function () { if (p.row.querySelector(":focus-visible")) { over = p; ask(); } });
  });
  /* Where somebody starts from: the closest branch moves to the top, and the line goes there. */
  var near = document.getElementById("near"); if (window.NEAR) {
    near.addEventListener("click", function (e) { if (e.target.closest("button")) NEAR.ask(); });
    NEAR.on(function (p, asked) {
      var to = Object.create(null), run = rows[0].closest(".run"), by = function (a, b) { return a.far - b.far; }; p.all.forEach(function (x) { to["b-" + x.id] = x; });
      near.firstElementChild.textContent = near.dataset.from.replace("#", NEAR.label(p));
      rows.forEach(function (r) { var x = to[r.id]; r.far = x.miles; r.querySelector("[data-far]").textContent = NEAR.far(x.miles); }); rows.sort(by);
      var parts = [].slice.call(run.querySelectorAll(".run__s")); parts.forEach(function (s) { var l = [].slice.call(s.querySelectorAll(".br")).sort(by); s.far = l[0].far; l.forEach(function (r) { r.parentNode.append(r); }); });
      parts.sort(by).forEach(function (s) { run.insertBefore(s, run.querySelector(".run__note")); });
      over = null; if (!asked) return ask();
      var m = map.getBoundingClientRect(), r = rows[0].getBoundingClientRect(), mid = wide ? innerHeight * .5 : m.height + (innerHeight - m.height) * .28; scrollTo({ top: scrollY + (r.top + r.bottom) / 2 - mid, behavior: calm.matches ? "auto" : "smooth" }); ask();
    });
  }
  new ResizeObserver(function () { size(); ask(); }).observe(map); if (document.fonts) document.fonts.ready.then(hush);
})();
