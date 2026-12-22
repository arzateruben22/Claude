/* The grease pencil. Photographers ring the frame they want on a contact sheet; here the customer does.

     CutRing.around(host, { seed, padX, padY, corner, width, draw })   a ring around host, which must be positioned
     CutRing.mark(seed)                                         a short stroke, to point at a problem

   The stroke is a filled shape of uneven width, not a line, with specks knocked out of it the way wax skips over
   paper. The seed fixes the shape: the same photo always gets the same ring. */
(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
    let count = 0;

  function svg(tag, set, kids) {
    const node = document.createElementNS(NS, tag);
    Object.keys(set).forEach(function (name) { node.setAttribute(name, set[name]); });
    (kids || []).forEach(function (kid) { node.append(kid); });
    return node;
  }

  function dice(seed) {
    let s = 7;
    String(seed).split("").forEach(function (c) { s = (s * 31 + c.charCodeAt(0)) % 2147483646; });
    s += 1;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }

  const at = function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); };

  /* path(t), t from 0 to 1, is the middle of the stroke. */
  function stroke(path, width, roll, grain, waves, steps) {
    const a = roll() * 6, b = roll() * 6, left = [], right = [], middle = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps, p = path(t), before = path(Math.max(0, t - 0.004)), after = path(Math.min(1, t + 0.004));
      const dx = after[0] - before[0], dy = after[1] - before[1], long = Math.hypot(dx, dy) || 1;
      const ends = (t < 0.03 ? 0.35 + t * 21 : 1) * (t > 0.95 ? Math.max(0.15, (1 - t) * 20) : 1);
      const half = width * (0.84 + 0.24 * Math.sin(t * waves[0] + a) + 0.2 * Math.sin(t * waves[1] + b)) * ends / 2;
      const rough = function () { return (roll() - 0.5) * 0.7; };
      left.push([p[0] - dy / long * half + rough(), p[1] + dx / long * half + rough()]);
      right.unshift([p[0] + dy / long * half + rough(), p[1] - dx / long * half + rough()]);
      middle.push(p);
    }
    let specks = "";
    for (let i = 0; i < grain; i += 1) {
      const p = path(roll()), size = (0.35 + roll() * roll() * 1.55) * Math.max(1, width / 7);
      specks += "M" + at([p[0] + (roll() - 0.5) * width * 1.1, p[1] + (roll() - 0.5) * width * 1.1]) +
        "h" + size.toFixed(1) + "v" + (size * 0.7).toFixed(1) + "h-" + size.toFixed(1) + "z";
    }
    return { shape: "M" + left.concat(right).map(at).join("L") + "Z", middle: "M" + middle.map(at).join("L"), specks: specks };
  }

  function picture(box, drawn, width) {
    const id = "wax" + (count += 1);
    const line = svg("path", { d: drawn.middle, fill: "none", stroke: "#fff", "stroke-width": width * 2.4, pathLength: 1 });
    const mask = svg("mask", { id: id, maskUnits: "userSpaceOnUse", x: -20, y: -20, width: box[0] + 40, height: box[1] + 40 },
      [line, svg("path", { d: drawn.specks, fill: "#000" })]);
    const node = svg("svg", { viewBox: "0 0 " + box[0] + " " + box[1], preserveAspectRatio: "none", "aria-hidden": "true", class: "wax" },
      [mask, svg("path", { d: drawn.shape, fill: "currentColor", mask: "url(#" + id + ")" })]);
    return { node: node, line: line };
  }

  function around(host, options) {
    const o = Object.assign({ seed: "ring", padX: 13, padY: 13, corner: 3.2, width: 7, draw: true }, options), roll = dice(o.seed);
    const w = host.offsetWidth + 2 * o.padX, h = host.offsetHeight + 2 * o.padY, long = 2 * (w + h);
    const start = -1.95 + roll() * 0.3, turn = Math.PI * 2 + 0.62, a = roll() * 6, b = roll() * 6;
    const drawn = stroke(function (t) {
      const angle = start + turn * t, c = Math.cos(angle), s = Math.sin(angle);
      // The end runs a little inside the beginning, as a hand does when it closes a loop.
      const reach = 1 + 0.012 * Math.sin(3 * angle + a) + 0.009 * Math.sin(5 * angle + b) - (t > 0.9 ? (t - 0.9) * 0.75 : 0) + (t < 0.07 ? (0.07 - t) * 0.45 : 0);
      return [w / 2 + Math.sign(c) * Math.pow(Math.abs(c), 2 / o.corner) * (w / 2 - 4) * reach,
        h / 2 + Math.sign(s) * Math.pow(Math.abs(s), 2 / o.corner) * (h / 2 - 4) * reach];
    }, o.width, roll, Math.round(750 * Math.max(1, long / 780)), [9, 23], long > 1200 ? 260 : 150);
    const made = picture([w, h], drawn, o.width);
    made.node.classList.add("wax--ring");
    made.node.style.setProperty("--pad-x", o.padX + "px");
    made.node.style.setProperty("--pad-y", o.padY + "px");
    host.append(made.node);
    if (o.draw && !window.CoreKit.still()) {
      made.line.setAttribute("stroke-dasharray", "1 1");
      made.line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 280, easing: "cubic-bezier(.3, .1, .3, 1)" })
        .finished.then(function () { made.line.removeAttribute("stroke-dasharray"); }, function () {});
    }
    return made.node;
  }

  function mark(seed) {
    const roll = dice(seed || "mark"), lean = roll() * 1.6 - 0.8;
    const drawn = stroke(function (t) { return [2 + 26 * t, 6 + lean * (t - 0.5) * 2 - Math.sin(t * 3) * 1.4]; }, 6, roll, 45, [3, 5], 60);
    const made = picture([30, 12], drawn, 6);
    made.node.classList.add("wax--mark");
    return made.node;
  }

  window.CutRing = { around: around, mark: mark };
})();
